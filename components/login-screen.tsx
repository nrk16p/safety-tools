"use client"

/*
 * Full-screen ERP login with a Mena Terminus account. Left: system panel (navy); right: the form.
 * Under md the panel shrinks to a band above the form.
 */
import { useState } from "react"
import { Eye, EyeOff, ShieldCheck } from "lucide-react"
import type { User } from "@/components/session"

export default function LoginScreen({ notice, onDone }: { notice: string | null; onDone: (u: User) => void }) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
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

  const message = error ?? notice
  const field = "h-10 w-full rounded border border-zinc-300 bg-white px-3 text-sm outline-none transition focus:border-[#2f5bd3] focus:ring-2 focus:ring-[#2f5bd3]/15 disabled:bg-zinc-50"

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f5f7] md:flex-row">
      <section className="flex flex-col justify-between bg-[#14233b] px-8 py-6 text-white md:w-[42%] md:px-12 md:py-10">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded bg-[#2f5bd3]">
            <ShieldCheck className="h-4 w-4" strokeWidth={2} />
          </span>
          Mena Safety
        </div>
        <div className="hidden md:block">
          <div className="text-3xl font-semibold leading-snug">
            ระบบงาน
            <br />
            ความปลอดภัย
          </div>
        </div>
        <div className="hidden text-xs text-white/40 md:block">มีนาทรานสปอร์ต</div>
      </section>

      <section className="flex flex-1 items-center justify-center px-6 py-10">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <h1 className="text-xl font-semibold text-zinc-900">เข้าสู่ระบบ</h1>
            <p className="mt-1 text-sm text-zinc-500">ใช้ชื่อผู้ใช้และรหัสผ่าน Terminus</p>
          </div>

          {message && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {message}
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-zinc-700">ชื่อผู้ใช้ Terminus</span>
            <input className={field} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required disabled={busy} />
          </label>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-zinc-700">รหัสผ่าน</span>
            <span className="relative block">
              <input
                className={`${field} pr-10`}
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                disabled={busy}
              />
              <button
                type="button"
                onClick={() => setShow(!show)}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-400 hover:text-zinc-700"
                aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>

          <button
            type="submit"
            disabled={busy || !username || !password}
            className="flex h-10 w-full items-center justify-center gap-2 rounded bg-[#2f5bd3] text-sm font-medium text-white transition hover:bg-[#264bb0] disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {busy ? "กำลังตรวจกับ Terminus…" : "เข้าสู่ระบบ"}
          </button>

          <p className="text-xs leading-relaxed text-zinc-400">รหัสผ่านส่งไปตรวจที่ Terminus เท่านั้น ระบบนี้ไม่ได้เก็บไว้ · ใช้ได้ 12 ชั่วโมงต่อการเข้าสู่ระบบ</p>
        </form>
      </section>
    </div>
  )
}
