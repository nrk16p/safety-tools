"use client"

/*
 * Terminus login box, opened by a task that needs Terminus (สร้างรายงาน GPS หาย). The backend checks the account
 * at Terminus and takes Mena accounts only; the password is not kept anywhere.
 */
import { useEffect, useRef, useState } from "react"
import { Eye, EyeOff, KeyRound, X } from "lucide-react"
import type { User } from "@/components/session"

const LAST_USER = "gl_last_username"

export default function TerminusLoginDialog({ notice, onDone, onClose }: { notice?: string | null; onDone: (u: User) => void; onClose: () => void }) {
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pwRef = useRef<HTMLInputElement>(null)
  const userRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const last = localStorage.getItem(LAST_USER) ?? ""
    setUsername(last)
    ;(last ? pwRef : userRef).current?.focus()
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", esc)
    return () => window.removeEventListener("keydown", esc)
  }, [onClose])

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
      localStorage.setItem(LAST_USER, username.trim())
      setPassword("")
      onDone(body.user as User)
    } catch (err) {
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ")
      setPassword("")
      pwRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const message = error ?? notice
  const field = "h-9 w-full rounded border border-zinc-300 bg-white px-3 text-sm outline-none transition focus:border-[#2f5bd3] focus:ring-2 focus:ring-[#2f5bd3]/15 disabled:bg-zinc-50"

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 px-4 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="tl-title" className="w-full max-w-sm rounded-md border border-zinc-200 bg-white shadow-xl">
        <div className="flex items-center gap-2 border-b border-zinc-200 px-4 py-3">
          <KeyRound className="h-4 w-4 text-zinc-500" strokeWidth={1.5} />
          <h2 id="tl-title" className="mr-auto text-sm font-semibold">
            เข้าสู่ระบบ Terminus
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="ปิด" className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-4">
          {message && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">
              {message}
            </div>
          )}
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">ชื่อผู้ใช้ Terminus</span>
            <input ref={userRef} className={field} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required disabled={busy} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">รหัสผ่าน</span>
            <span className="relative block">
              <input
                ref={pwRef}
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
          <p className="text-[11px] leading-relaxed text-zinc-400">รหัสผ่านส่งไปตรวจที่ Terminus ระบบนี้ไม่ได้เก็บไว้ · ใช้ต่อได้ 12 ชั่วโมง</p>
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3">
          <button type="button" onClick={onClose} disabled={busy} className="h-8 rounded border border-zinc-300 bg-white px-3 text-[13px] hover:bg-zinc-50">
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={busy || !username || !password}
            className="inline-flex h-8 items-center gap-1.5 rounded bg-[#2f5bd3] px-3 text-[13px] font-medium text-white hover:bg-[#264bb0] disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {busy ? "กำลังตรวจ…" : "เข้าสู่ระบบและสร้างรายงาน"}
          </button>
        </div>
      </form>
    </div>
  )
}
