"use client"

/*
 * รายงาน GPS หาย — which Terminus GPS boxes are silent right now, and who to call.
 * Data: mena-backend-services GET /api/v1/safety/gps-lost via /api/gps-lost, with the user's Terminus session.
 * สร้างรายงาน asks for the Terminus username/password when there is no session yet (TerminusLoginDialog),
 * then builds the report; the session is kept 12 h, เปลี่ยนบัญชี logs out and asks again.
 * Was a Jenkins job that only produced an Excel file; Jenkins was shut down 22/11/2026.
 * ERP layout: page header (breadcrumb, title, actions) → selection criteria → summary strip (each cell filters)
 * → dense paged grid, no sideways scroll → status bar with data freshness.
 * Deviation from the house dashboard style: squarer 4 px corners and a denser grid, to read as an ERP screen.
 */
import { useCallback, useMemo, useState } from "react"
import { AlertTriangle, ArrowDownUp, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download, Phone, Play, Search } from "lucide-react"
import Link from "next/link"
import { type User, useSession } from "@/components/session"
import TerminusLoginDialog from "@/components/terminus-login"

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
type Sort = "default" | "lost_desc" | "lost_asc" | "plate" | "fleet"

const PAGE = 50
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
const fmtTime = (iso: string | null) => {
  if (!iso) return "—"
  const d = new Date(Date.parse(iso) + 7 * 3_600_000).toISOString()
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`
}
const fmtDay = (day: string | null) => (day ? `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}` : "—")
/** Short gap for the grid; the full text stays in the tooltip and the Excel file. */
const shortLost = (m: number | null) => {
  if (m === null) return "ไม่มีเวลา"
  if (m >= 1440) return `${Math.floor(m / 1440)} วัน`
  if (m >= 60) return `${Math.floor(m / 60)} ชม. ${m % 60} น.`
  return `${m} น.`
}
/** "063-5867399 / 0810706359" → "0635867399" (dial the first number). */
const firstPhone = (raw: string) => (raw.split(/[/,]/)[0] ?? raw).replace(/[^\d+]/g, "")

/** Warmer the longer it has been silent; quiet for everything that isn't lost. */
function lostTone(r: Row) {
  if (r.level !== "lost") return "text-zinc-500"
  const m = r.lost_minutes ?? 0
  if (m >= 3 * 1440) return "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200"
  if (m >= 1440) return "bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200"
  return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200"
}

const LEVEL_LABEL: Record<Level, string> = { lost: "GPS หาย", ok: "ปกติ", no_time: "ไม่มีเวลา", cancelled: "ยกเลิก/ระงับ", moved: "ย้าย Besttech" }

const field = "h-8 w-full rounded border border-zinc-300 bg-white px-2 text-[13px] outline-none focus:border-[#2f5bd3] focus:ring-2 focus:ring-[#2f5bd3]/15 disabled:bg-zinc-50"
const btn = "inline-flex h-8 items-center gap-1.5 rounded px-3 text-[13px] font-medium transition disabled:cursor-not-allowed"

export default function GpsLostReportPage() {
  const { expired, user, signedIn, signOut } = useSession()
  const [ask, setAsk] = useState<{ notice: string | null } | null>(null)
  const [date, setDate] = useState(todayBkk)
  const [minHours, setMinHours] = useState("2")
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>("lost")
  const [q, setQ] = useState("")
  const [fleet, setFleet] = useState("")
  const [sort, setSort] = useState<Sort>("default")
  const [page, setPage] = useState(0)

  const query = useMemo(() => new URLSearchParams({ date, min_hours: minHours }).toString(), [date, minHours])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/gps-lost?${query}`, { cache: "no-store" })
      const body = await res.json().catch(() => null)
      if (res.status === 401) {
        expired()
        setAsk({ notice: body?.error?.code === "NOT_LOGGED_IN" && user ? "หมดเวลาใช้งาน กรุณาเข้าสู่ระบบ Terminus ใหม่" : null })
        return
      }
      if (!res.ok) throw new Error(body?.error?.message ?? body?.message ?? `HTTP ${res.status}`)
      setReport(body as Report)
      setPage(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ")
    } finally {
      setLoading(false)
    }
  }, [query, expired, user])

  /** สร้างรายงาน: ask for Terminus first when we know there is no session. */
  const create = () => (user === null ? setAsk({ notice: null }) : load())
  const switchAccount = async () => {
    await signOut()
    setAsk({ notice: null })
  }
  const loggedIn = (u: User) => {
    signedIn(u)
    setAsk(null)
    load()
  }

  const fleets = useMemo(() => [...new Set((report?.rows ?? []).map((r) => r.fleet).filter((f): f is string => !!f))].sort(), [report])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = (report?.rows ?? []).filter((r) => {
      if (view === "lost" && r.level !== "lost") return false
      if (view === "lost_working" && !(r.level === "lost" && r.atms_status?.working)) return false
      if (view === "no_time" && r.level !== "no_time") return false
      if (view === "cancelled" && r.level !== "cancelled") return false
      if (view === "moved" && r.level !== "moved") return false
      if (fleet && r.fleet !== fleet) return false
      if (!needle) return true
      return [r.plate, r.truck_code, r.driver?.name, r.driver?.code, r.plant, r.device_code].some((v) => v?.toLowerCase().includes(needle))
    })
    const mins = (r: Row) => r.lost_minutes ?? -1
    if (sort === "lost_desc") out.sort((a, b) => mins(b) - mins(a))
    if (sort === "lost_asc") out.sort((a, b) => mins(a) - mins(b))
    if (sort === "plate") out.sort((a, b) => a.plate.localeCompare(b.plate, "th"))
    if (sort === "fleet") out.sort((a, b) => (a.fleet ?? "~").localeCompare(b.fleet ?? "~", "th") || a.plate.localeCompare(b.plate, "th"))
    return out
  }, [report, view, q, fleet, sort])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const c = report?.counts
  const go = (p: number) => setPage(Math.min(pages - 1, Math.max(0, p)))

  const cells: { key: View; label: string; value: number | undefined; tone: string; sub?: string }[] = [
    { key: "lost", label: `GPS หาย ≥${report?.min_hours ?? minHours} ชม.`, value: c?.lost, tone: "text-red-700", sub: c ? `แจ้งซ่อมแล้ว ${c.lost_with_ticket}` : undefined },
    { key: "lost_working", label: "หายขณะลงวิ่งงาน", value: c?.lost_working, tone: "text-orange-700", sub: "ATMS ลงวิ่งงาน" },
    { key: "no_time", label: "ไม่มีเวลาสัญญาณ", value: c?.no_time, tone: "text-zinc-900" },
    { key: "moved", label: "ย้ายไป Besttech", value: c?.moved, tone: "text-zinc-900" },
    { key: "cancelled", label: "แจ้งยกเลิก/ระงับ", value: c?.cancelled, tone: "text-zinc-500" },
    { key: "all", label: "กล่องทั้งหมด", value: c?.devices, tone: "text-zinc-900" },
  ]

  const sortHead = (label: string, a: Sort, b?: Sort) => {
    const on = sort === a || sort === b
    return (
      <button
        onClick={() => {
          setSort(sort === a && b ? b : on ? "default" : a)
          setPage(0)
        }}
        className={`inline-flex items-center gap-1 hover:text-zinc-900 ${on ? "text-zinc-900" : ""}`}
        title="เรียง"
      >
        {label}
        <ArrowDownUp className={`h-3 w-3 ${on ? "opacity-100" : "opacity-40"}`} />
      </button>
    )
  }

  const pager = (items: { icon: typeof ChevronLeft; to: number; off: boolean; label: string }[]) =>
    items.map((b) => (
      <button key={b.label} onClick={() => go(b.to)} disabled={b.off} aria-label={b.label} className="rounded border border-zinc-200 p-1 hover:bg-zinc-50 disabled:opacity-40">
        <b.icon className="h-3.5 w-3.5" />
      </button>
    ))

  return (
    <div className="flex min-h-[calc(100vh-2.75rem)] flex-col">
      {/* Page header */}
      <div className="border-b border-zinc-200 bg-white px-5 pb-3 pt-3">
        <nav className="text-xs text-zinc-500">
          <Link href="/" className="hover:text-zinc-800 hover:underline">
            หน้าหลัก
          </Link>
          <span className="px-1 text-zinc-300">/</span> ความปลอดภัย <span className="px-1 text-zinc-300">/</span> <span className="text-zinc-700">รายงาน GPS หาย</span>
        </nav>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-lg font-semibold">รายงาน GPS หาย</h1>
          {user && (
            <span className="flex items-center gap-1 text-xs text-zinc-500">
              <span className="max-w-40 truncate" title={user.username}>
                Terminus: {user.name || user.username}
              </span>
              <button onClick={switchAccount} disabled={loading} className="rounded px-1.5 py-0.5 text-[#2f5bd3] hover:bg-[#eef2fd]">
                เปลี่ยนบัญชี
              </button>
            </span>
          )}
          <button onClick={create} disabled={loading} className={`${btn} bg-[#2f5bd3] text-white hover:bg-[#264bb0] disabled:bg-zinc-300`}>
            {loading ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Play className="h-3.5 w-3.5" fill="currentColor" />}
            {loading ? "กำลังสร้าง…" : "สร้างรายงาน"}
          </button>
          {report && user ? (
            <a href={`/api/gps-lost/xlsx?${query}`} className={`${btn} border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50`}>
              <Download className="h-3.5 w-3.5" />
              ส่งออก Excel
            </a>
          ) : (
            <button disabled className={`${btn} border border-zinc-200 bg-white text-zinc-400`} title="สร้างรายงานก่อน">
              <Download className="h-3.5 w-3.5" />
              ส่งออก Excel
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-3 p-4 md:p-5">
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="mr-auto">สร้างรายงานไม่ได้: {error}</span>
            <button onClick={create} className="rounded border border-red-200 bg-white px-2 py-0.5 text-xs hover:bg-red-50">
              ลองใหม่
            </button>
          </div>
        )}

        {/* Selection criteria */}
        <section className="rounded border border-zinc-200 bg-white">
          <div className="border-b border-zinc-100 px-4 py-2 text-[13px] font-medium text-zinc-700">เงื่อนไข</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">สถานะ ATMS ของวันที่</span>
              <input type="date" value={date} max={todayBkk()} onChange={(e) => setDate(e.target.value)} disabled={loading} className={field} />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">นับว่าหายเมื่อเงียบนานกว่า</span>
              <select value={minHours} onChange={(e) => setMinHours(e.target.value)} disabled={loading} className={field}>
                {["1", "2", "4", "8", "24", "72"].map((h) => (
                  <option key={h} value={h}>
                    {h} ชั่วโมง
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">ฟลีท</span>
              <select
                value={fleet}
                onChange={(e) => {
                  setFleet(e.target.value)
                  setPage(0)
                }}
                disabled={!report}
                className={field}
              >
                <option value="">ทั้งหมด</option>
                {fleets.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">ค้นหา</span>
              <span className="relative block">
                <Search className="pointer-events-none absolute left-2 top-2 h-4 w-4 text-zinc-400" />
                <input
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value)
                    setPage(0)
                  }}
                  placeholder="ทะเบียน เบอร์รถ ชื่อ พจส."
                  disabled={!report}
                  className={`${field} pl-8`}
                />
              </span>
            </label>
          </div>
        </section>

        {/* Summary strip: each cell is a filter */}
        <section className="grid grid-cols-2 overflow-hidden rounded border border-zinc-200 bg-white sm:grid-cols-3 xl:grid-cols-6">
          {cells.map((t) => {
            const on = view === t.key
            return (
              <button
                key={t.key}
                onClick={() => {
                  setView(t.key)
                  setPage(0)
                }}
                className={`-ml-px -mt-px border-l border-t border-zinc-200 px-4 py-3 text-left transition ${on ? "bg-[#eef2fd] shadow-[inset_0_0_0_1px_#c9d6f7]" : "hover:bg-zinc-50"}`}
              >
                <div className="truncate text-xs text-zinc-500">{t.label}</div>
                <div className={`mt-0.5 text-2xl font-semibold tabular-nums ${t.value ? t.tone : "text-zinc-400"}`}>{t.value ?? (loading ? "…" : "—")}</div>
                <div className="h-4 truncate text-[11px] text-zinc-400">{report ? t.sub : ""}</div>
              </button>
            )
          })}
        </section>

        {/* Grid */}
        <section className="rounded border border-zinc-200 bg-white">
          <div className="flex items-center gap-2 border-b border-zinc-200 px-4 py-2">
            <span className="text-[13px] font-medium">{cells.find((x) => x.key === view)?.label}</span>
            <span className="rounded bg-zinc-100 px-1.5 text-xs tabular-nums text-zinc-600">{rows.length}</span>
            {(fleet || q) && <span className="text-xs text-zinc-400">กรองอยู่</span>}
          </div>

          <table className="w-full table-fixed text-[13px]">
            <thead className="sticky top-11 z-10 bg-zinc-50 text-left text-xs text-zinc-500">
              <tr className="border-b border-zinc-200">
                <th className="w-[4%] px-3 py-2 text-right font-medium">#</th>
                <th className="w-[13%] px-3 py-2 font-medium">{sortHead("รถ", "plate")}</th>
                <th className="w-[14%] px-3 py-2 font-medium hidden md:table-cell">{sortHead("ฟลีท · แพลนท์", "fleet")}</th>
                <th className="w-[12%] px-3 py-2 font-medium hidden md:table-cell">สถานะ ATMS</th>
                <th className="w-[18%] px-3 py-2 font-medium">พนักงานขับรถ</th>
                <th className="w-[11%] px-3 py-2 font-medium hidden md:table-cell">GPS ล่าสุด</th>
                <th className="w-[10%] px-3 py-2 text-right font-medium">{sortHead("ขาดหาย", "lost_desc", "lost_asc")}</th>
                <th className="w-[18%] px-3 py-2 font-medium hidden md:table-cell">งานซ่อมกล่อง</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                !report &&
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="border-b border-zinc-100">
                    <td colSpan={8} className="px-3 py-3">
                      <div className="h-3 animate-pulse rounded bg-zinc-100" style={{ width: `${60 + ((i * 13) % 35)}%` }} />
                    </td>
                  </tr>
                ))}
              {shown.map((r, i) => (
                <tr key={`${r.plate_key}-${r.device_code}`} className="border-b border-zinc-100 align-top even:bg-zinc-50/60 hover:bg-[#f3f6fe]">
                  <td className="px-3 py-2 text-right text-xs tabular-nums text-zinc-400">{page * PAGE + i + 1}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.plate}</div>
                    <div className="truncate text-xs text-zinc-500">
                      {r.truck_code ?? "—"}
                      {view === "all" && <span className="text-zinc-400"> · {LEVEL_LABEL[r.level]}</span>}
                    </div>
                    <div className="truncate text-xs text-zinc-400 md:hidden">{r.fleet ?? "ไม่พบใน ATMS"}</div>
                    {r.note && (
                      <div className="truncate text-xs text-zinc-400" title={r.note}>
                        {r.note}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    <div className="truncate">{r.fleet ?? <span className="text-zinc-400">ไม่พบใน ATMS</span>}</div>
                    <div className="truncate text-xs text-zinc-500">{r.plant ?? ""}</div>
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    {r.atms_status ? (
                      <span
                        title={r.atms_status.label ?? undefined}
                        className={`inline-block max-w-full truncate rounded px-1.5 py-0.5 text-xs ${r.atms_status.working ? "bg-[#e8eefc] text-[#1f3f9a]" : "bg-zinc-100 text-zinc-600"}`}
                      >
                        {r.atms_status.code}
                        {r.atms_status.label ? ` ${r.atms_status.label}` : ""}
                      </span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {r.driver?.name || r.driver?.phone ? (
                      <>
                        <div className="truncate">
                          {r.driver.name ?? "—"} {r.driver.code && <span className="text-xs text-zinc-400">{r.driver.code}</span>}
                        </div>
                        {r.driver.phone && (
                          <a href={`tel:${firstPhone(r.driver.phone)}`} title={r.driver.phone} className="flex items-center gap-1 whitespace-nowrap text-xs text-[#2f5bd3] hover:underline">
                            <Phone className="h-3 w-3 shrink-0" />
                            <span className="truncate">{r.driver.phone}</span>
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums hidden md:table-cell">
                    <div>{fmtTime(r.gps_active_at)}</div>
                    {r.besttech && (
                      <div className="text-xs text-zinc-500" title={`Besttech ${r.besttech.vehicle_no}`}>
                        BT {fmtTime(r.besttech.gps_at)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span title={r.lost_text ?? undefined} className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs tabular-nums ${lostTone(r)}`}>
                      {shortLost(r.lost_minutes)}
                    </span>
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    {r.ticket ? (
                      <div title={[r.ticket.problem, r.ticket.comment, r.ticket.received && `รับเรื่อง ${r.ticket.received}`].filter(Boolean).join("\n")}>
                        <div className="truncate">{r.ticket.status}</div>
                        <div className="truncate text-xs text-zinc-500">{r.ticket.problem ?? ""}</div>
                      </div>
                    ) : r.level === "lost" ? (
                      <span className="text-xs font-medium text-red-700">ยังไม่แจ้งซ่อม</span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {!shown.length && !loading && (
                <tr>
                  <td colSpan={8} className="px-3 py-14 text-center text-[13px] text-zinc-500">
                    {report ? "ไม่มีรถในกลุ่มนี้" : "ตั้งเงื่อนไข แล้วกด สร้างรายงาน (ใช้บัญชี Terminus)"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="flex items-center gap-2 px-4 py-2 text-xs text-zinc-500">
            <span className="mr-auto tabular-nums">
              {rows.length ? `แสดง ${page * PAGE + 1}–${Math.min(rows.length, page * PAGE + PAGE)} จาก ${rows.length}` : "0 รายการ"}
            </span>
            {pager([
              { icon: ChevronsLeft, to: 0, off: page === 0, label: "หน้าแรก" },
              { icon: ChevronLeft, to: page - 1, off: page === 0, label: "ก่อนหน้า" },
            ])}
            <span className="tabular-nums">
              หน้า {page + 1} / {pages}
            </span>
            {pager([
              { icon: ChevronRight, to: page + 1, off: page >= pages - 1, label: "ถัดไป" },
              { icon: ChevronsRight, to: pages - 1, off: page >= pages - 1, label: "หน้าสุดท้าย" },
            ])}
          </div>
        </section>
      </div>

      {/* Status bar */}
      <footer className="sticky bottom-0 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-zinc-200 bg-white px-5 py-1.5 text-[11px] text-zinc-500">
        {report ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
              Terminus {fmtTime(report.generated_at)}
            </span>
            <span className={report.atms.fallback || !report.atms.rows ? "text-amber-700" : ""} title={report.atms.fallback ? "ATMS ของวันที่เลือกยังไม่เข้า เลยใช้ของวันก่อน" : undefined}>
              ATMS {report.atms.rows ? `${fmtDay(report.atms.date)} · ${report.atms.rows} แถว${report.atms.fallback ? " (วันก่อน)" : ""}` : "ไม่มีข้อมูล"}
            </span>
            <span
              className={report.besttech?.checked ? "" : "text-amber-700"}
              title={report.besttech?.checked ? undefined : "รอบนี้ไม่ได้เช็ก Besttech (ช่วง 09:00–10:00 หรือ Besttech ไม่ตอบ) รถที่ย้ายไป Besttech จะยังนับเป็นหาย"}
            >
              Besttech {report.besttech?.checked ? `${fmtTime(report.besttech?.at)} · ${report.besttech?.vehicles} คัน` : "ไม่ได้เช็ก"}
            </span>
            {c && c.no_atms > 0 && <span title="กล่องที่ไม่พบทะเบียนใน ATMS วันนั้น">ไม่พบใน ATMS {c.no_atms}</span>}
          </>
        ) : (
          <span>ยังไม่ได้สร้างรายงาน</span>
        )}
        {user && <span className="ml-auto">Terminus: {user.username}</span>}
      </footer>

      {ask && <TerminusLoginDialog notice={ask.notice} onDone={loggedIn} onClose={() => setAsk(null)} />}
    </div>
  )
}
