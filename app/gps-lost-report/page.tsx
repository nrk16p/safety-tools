"use client"

/*
 * GPS Lost Report — which Terminus GPS boxes are silent right now, and who to call.
 * Data: mena-backend-services GET /api/v1/safety/gps-lost (via /api/gps-lost). The user logs in with their own
 * TMS account first (admin/manager/planner/dispatch/viewer); tokens sit in httpOnly cookies on this site.
 * Was a Jenkins job that only produced an Excel file; Jenkins was shut down 22/11/2026.
 * Layout: login card until signed in → toolbar → tiles (each also a filter) → one paged table, no sideways scroll; Excel beside the toolbar.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import { Download, Lock, LogOut, RefreshCw, Search, Phone } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Level = "lost" | "ok" | "no_time" | "cancelled" | "moved"
interface Row {
  plate_key: string
  plate: string
  note: string | null
  truck_code: string | null
  vehicle_type: string | null
  device_code: string | null
  fleet: string | null
  plant: string | null
  atms_status: { code: string; label: string | null; working: boolean } | null
  driver: { code: string | null; name: string | null; phone: string | null } | null
  gps_active_at: string | null
  lost_minutes: number | null
  lost_text: string | null
  level: Level
  besttech: { vehicle_no: string; gps_at: string | null; lost_minutes: number | null } | null
  ticket: { status: string; problem: string | null; comment: string | null; received: string | null; appointment: string | null } | null
}
interface Report {
  date: string
  generated_at: string
  min_hours: number
  atms: { date: string | null; rows: number; fallback: boolean }
  besttech?: { checked: boolean; at: string | null; vehicles: number }
  counts: { devices: number; lost: number; lost_working: number; no_time: number; ok: number; cancelled: number; moved: number; no_atms: number; lost_with_ticket: number }
  rows: Row[]
}
type View = "lost" | "lost_working" | "no_time" | "moved" | "cancelled" | "all"

const PAGE = 50
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
const fmtTime = (iso: string | null) => {
  if (!iso) return "—"
  const d = new Date(Date.parse(iso) + 7 * 3_600_000).toISOString()
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`
}
/** Short gap for the table; full text stays in the tooltip and the Excel file. */
const shortLost = (m: number | null) => {
  if (m === null) return "ไม่มีเวลา"
  if (m >= 1440) return `${Math.floor(m / 1440)} วัน`
  if (m >= 60) return `${Math.floor(m / 60)} ชม. ${m % 60} น.`
  return `${m} น.`
}
/** "063-5867399 / 0810706359" → "0635867399" (dial the first number). */
const firstPhone = (raw: string) => (raw.split(/[/,]/)[0] ?? raw).replace(/[^\d+]/g, "")
const fmtDay = (day: string | null) => (day ? `${day.slice(8, 10)}/${day.slice(5, 7)}` : "—")

/** Warmer the longer it has been silent. */
function lostTone(r: Row) {
  if (r.level === "no_time" || r.level === "cancelled" || r.level === "moved") return "bg-zinc-100 text-zinc-500"
  if (r.level === "ok") return "text-muted-foreground"
  const m = r.lost_minutes ?? 0
  if (m >= 3 * 1440) return "bg-red-100 text-red-800"
  if (m >= 1440) return "bg-orange-100 text-orange-800"
  return "bg-amber-100 text-amber-800"
}

interface User { username: string; name: string | null; roles: string[] }

function ReportView({ user, onSignedOut }: { user: User; onSignedOut: (why?: string) => void }) {
  const [date, setDate] = useState(todayBkk)
  const [minHours, setMinHours] = useState("2")
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>("lost")
  const [q, setQ] = useState("")
  const [fleet, setFleet] = useState("")
  const [page, setPage] = useState(0)

  const query = useMemo(() => new URLSearchParams({ date, min_hours: minHours }).toString(), [date, minHours])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/gps-lost?${query}`, { cache: "no-store" })
      const body = await res.json().catch(() => null)
      if (res.status === 401) return onSignedOut(body?.error?.message)
      if (!res.ok) throw new Error(body?.error?.message ?? body?.message ?? `HTTP ${res.status}`)
      setReport(body as Report)
      setPage(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [query, onSignedOut])

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null)
    onSignedOut()
  }

  const fleets = useMemo(() => [...new Set((report?.rows ?? []).map((r) => r.fleet).filter((f): f is string => !!f))].sort(), [report])

  const rows = useMemo(() => {
    const all = report?.rows ?? []
    const needle = q.trim().toLowerCase()
    return all.filter((r) => {
      if (view === "lost" && r.level !== "lost") return false
      if (view === "lost_working" && !(r.level === "lost" && r.atms_status?.working)) return false
      if (view === "no_time" && r.level !== "no_time") return false
      if (view === "cancelled" && r.level !== "cancelled") return false
      if (view === "moved" && r.level !== "moved") return false
      if (fleet && r.fleet !== fleet) return false
      if (!needle) return true
      return [r.plate, r.truck_code, r.driver?.name, r.driver?.code, r.plant, r.device_code].some((v) => v?.toLowerCase().includes(needle))
    })
  }, [report, view, q, fleet])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const c = report?.counts

  const tiles: { key: View; label: string; value: number | undefined; tone: string }[] = [
    { key: "lost", label: `GPS หาย ≥${report?.min_hours ?? minHours} ชม.`, value: c?.lost, tone: "text-red-700" },
    { key: "lost_working", label: "หายขณะลงวิ่งงาน", value: c?.lost_working, tone: "text-orange-700" },
    { key: "no_time", label: "ไม่มีเวลาสัญญาณ", value: c?.no_time, tone: "text-zinc-700" },
    { key: "moved", label: "ย้ายไป Besttech", value: c?.moved, tone: "text-blue-700" },
    { key: "cancelled", label: "แจ้งยกเลิก/ระงับ", value: c?.cancelled, tone: "text-zinc-500" },
    { key: "all", label: "กล่องทั้งหมด", value: c?.devices, tone: "text-foreground" },
  ]

  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="mr-auto text-xl font-semibold">GPS Lost Report</h1>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span>สถานะ ATMS วันที่</span>
          <Input type="date" value={date} max={todayBkk()} onChange={(e) => setDate(e.target.value)} disabled={loading} className="h-9 w-40 bg-background" />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          <span>หายนานกว่า</span>
          <select value={minHours} onChange={(e) => setMinHours(e.target.value)} disabled={loading} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground">
            {["1", "2", "4", "8", "24", "72"].map((h) => (
              <option key={h} value={h}>
                {h} ชม.
              </option>
            ))}
          </select>
        </label>
        <Button onClick={load} disabled={loading} className="h-9">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "กำลังโหลด…" : "สร้างรายงาน"}
        </Button>
        <Button asChild variant="outline" className="h-9 bg-background" disabled={!report}>
          <a href={`/api/gps-lost/xlsx?${query}`}>
            <Download className="h-4 w-4" />
            Excel
          </a>
        </Button>
        <div className="flex h-9 items-center gap-2 border-l pl-3 text-sm">
          <span className="max-w-40 truncate text-muted-foreground" title={user.username}>
            {user.name || user.username}
          </span>
          <Button size="sm" variant="ghost" onClick={signOut} title="ออกจากระบบ">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Freshness */}
      {report && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
            Terminus {fmtTime(report.generated_at)}
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 ${report.atms.fallback || !report.atms.rows ? "border-amber-300 bg-amber-50 text-amber-800" : "bg-background"}`}
            title={report.atms.fallback ? "ATMS ของวันที่เลือกยังไม่เข้า เลยใช้ของวันก่อน" : undefined}
          >
            ATMS {report.atms.rows ? `${fmtDay(report.atms.date)} · ${report.atms.rows} แถว` : "ไม่มีข้อมูล"}
          </span>
          <span
            className={`rounded-full border px-2.5 py-1 ${report.besttech?.checked ? "bg-background" : "border-amber-300 bg-amber-50 text-amber-800"}`}
            title={report.besttech?.checked ? undefined : "รอบนี้ไม่ได้เช็ก Besttech (ช่วง 09:00–10:00 หรือ Besttech ไม่ตอบ) รถที่ย้ายไป Besttech จะยังนับเป็นหาย"}
          >
            Besttech {report.besttech?.checked ? `${fmtTime(report.besttech?.at)} · ${report.besttech?.vehicles} คัน` : "ไม่ได้เช็ก"}
          </span>
          {c && c.no_atms > 0 && (
            <span className="rounded-full border bg-background px-2.5 py-1 text-muted-foreground" title="กล่องที่ไม่พบทะเบียนใน ATMS วันนั้น">
              ไม่พบใน ATMS {c.no_atms}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>โหลดรายงานไม่ได้: {error}</span>
          <Button size="sm" variant="outline" onClick={load}>
            ลองใหม่
          </Button>
        </div>
      )}

      {/* Tiles = filters */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setView(t.key)
              setPage(0)
            }}
            className={`rounded-xl border bg-background p-4 text-left transition ${view === t.key ? "border-blue-300 bg-blue-50/60 ring-1 ring-blue-200" : "hover:border-zinc-300"}`}
          >
            <div className="text-xs text-muted-foreground">{t.label}</div>
            <div className={`mt-1 text-3xl font-semibold tabular-nums ${t.tone}`}>{t.value ?? (loading ? "…" : "—")}</div>
            {t.key === "lost" && c && (
              <div className="mt-1 text-xs text-muted-foreground" title="มีใบแจ้งซ่อมกล่องเปิดอยู่ใน Terminus แล้ว">
                แจ้งซ่อมแล้ว {c.lost_with_ticket}
              </div>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-xl border bg-background">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
              placeholder="ทะเบียน เบอร์รถ ชื่อ พจส."
              className="h-9 w-64 pl-8"
            />
          </div>
          <select
            value={fleet}
            onChange={(e) => {
              setFleet(e.target.value)
              setPage(0)
            }}
            className="h-9 rounded-md border bg-background px-2 text-sm"
          >
            <option value="">ทุกฟลีท</option>
            {fleets.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <span className="ml-auto text-xs tabular-nums text-muted-foreground">{rows.length} คัน</span>
        </div>

        <table className="w-full table-fixed text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-[13%] px-3 py-2 font-medium">รถ</th>
              <th className="w-[15%] px-3 py-2 font-medium">ฟลีท · แพลนท์</th>
              <th className="w-[13%] px-3 py-2 font-medium">ATMS</th>
              <th className="w-[19%] px-3 py-2 font-medium">พจส.</th>
              <th className="w-[10%] px-3 py-2 font-medium">GPS ล่าสุด</th>
              <th className="w-[12%] px-3 py-2 font-medium">ขาดหาย</th>
              <th className="w-[18%] px-3 py-2 font-medium">งานซ่อมกล่อง</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.plate_key}-${r.device_code}`} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{r.plate}</div>
                  <div className="text-xs text-muted-foreground">{r.truck_code ?? "—"}</div>
                  {r.note && <div className="truncate text-xs text-zinc-500" title={r.note}>{r.note}</div>}
                </td>
                <td className="px-3 py-2">
                  <div className="truncate">{r.fleet ?? <span className="text-muted-foreground">ไม่พบใน ATMS</span>}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.plant ?? ""}</div>
                </td>
                <td className="px-3 py-2">
                  {r.atms_status ? (
                    <span
                      title={r.atms_status.label ?? undefined}
                      className={`inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs ${r.atms_status.working ? "bg-blue-100 text-blue-800" : "bg-zinc-100 text-zinc-700"}`}
                    >
                      {r.atms_status.code}
                      {r.atms_status.label ? ` ${r.atms_status.label}` : ""}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {r.driver ? (
                    <>
                      <div className="truncate">{r.driver.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.driver.code}</div>
                      {r.driver.phone && (
                        <a
                          href={`tel:${firstPhone(r.driver.phone)}`}
                          title={r.driver.phone}
                          className="flex items-center gap-1 whitespace-nowrap text-xs text-blue-700 hover:underline"
                        >
                          <Phone className="h-3 w-3 shrink-0" />
                          <span className="truncate">{r.driver.phone}</span>
                        </a>
                      )}
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  <div>{fmtTime(r.gps_active_at)}</div>
                  {r.besttech && (
                    <div className={`text-xs ${r.level === "moved" ? "text-blue-700" : "text-muted-foreground"}`} title={r.besttech.vehicle_no}>
                      BT {fmtTime(r.besttech.gps_at)}
                    </div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span title={r.lost_text ?? undefined} className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs tabular-nums ${lostTone(r)}`}>{shortLost(r.lost_minutes)}</span>
                </td>
                <td className="px-3 py-2">
                  {r.ticket ? (
                    <div title={[r.ticket.problem, r.ticket.comment, r.ticket.received && `รับเรื่อง ${r.ticket.received}`].filter(Boolean).join("\n")}>
                      <div className="truncate">{r.ticket.status}</div>
                      <div className="truncate text-xs text-muted-foreground">{r.ticket.problem ?? ""}</div>
                    </div>
                  ) : r.level === "lost" ? (
                    <span className="text-xs text-red-700">ยังไม่แจ้งซ่อม</span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">
                  {loading ? "กำลังโหลด…" : report ? "ไม่มีรถในกลุ่มนี้" : "เลือกวันที่ แล้วกด สร้างรายงาน"}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t p-3 text-sm">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
              ก่อนหน้า
            </Button>
            <span className="tabular-nums text-muted-foreground">
              {page + 1} / {pages}
            </span>
            <Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
              ถัดไป
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Signed in → the report; not signed in → the login card. Checked once on open via /api/auth/me. */
export default function GpsLostReportPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as { user: User }).user : null))
      .catch(() => null)
      .then(setUser)
  }, [])

  const onSignedOut = useCallback((why?: string) => {
    setNotice(why ?? null)
    setUser(null)
  }, [])

  if (user === undefined) return <div className="py-24 text-center text-sm text-muted-foreground">กำลังโหลด…</div>
  if (!user) return <LoginCard notice={notice} onDone={(u) => { setNotice(null); setUser(u) }} />
  return <ReportView user={user} onSignedOut={onSignedOut} />
}

function LoginCard({ notice, onDone }: { notice: string | null; onDone: (u: User) => void }) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) throw new Error(body?.error?.message ?? "เข้าสู่ระบบไม่สำเร็จ")
      setPassword("")
      onDone(body.user as User)
    } catch (err) {
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-sm">
      <form onSubmit={submit} className="space-y-4 rounded-xl border bg-background p-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100">
            <Lock className="h-4 w-4 text-zinc-600" />
          </span>
          <div>
            <h1 className="text-lg font-semibold leading-tight">GPS Lost Report</h1>
            <p className="text-xs text-muted-foreground">เข้าสู่ระบบด้วยบัญชี Mena TMS</p>
          </div>
        </div>
        {(error || notice) && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error ?? notice}</div>
        )}
        <label className="block space-y-1 text-sm">
          <span className="text-muted-foreground">ชื่อผู้ใช้</span>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required disabled={busy} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted-foreground">รหัสผ่าน</span>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required disabled={busy} />
        </label>
        <Button type="submit" className="w-full" disabled={busy || !username || !password}>
          {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </Button>
      </form>
    </div>
  )
}
