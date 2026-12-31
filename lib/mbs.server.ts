// lib/mbs.server.ts — talks to mena-backend-services from the server only.
// The user logs in with their Mena Terminus account: the backend checks it at Terminus and returns a session that
// opens the GPS-lost report only. The session sits in an httpOnly cookie, so the browser's JavaScript never sees it.
import { cookies } from "next/headers"

const BASE = (process.env.MBS_API_URL || "https://seahorse-app-o3p3o.ondigitalocean.app").replace(/\/$/, "")
const COOKIE = "gl_session"
const HEADER = "x-gps-lost-session"

export interface SessionUser {
  id: string
  username: string
  name: string | null
}

export const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status })

async function backend(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${BASE}/api/v1${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(90_000) })
  } catch {
    return err(502, "BACKEND_DOWN", "ต่อระบบหลังบ้านไม่ได้ ลองใหม่อีกครั้ง")
  }
}

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "ชื่อผู้ใช้หรือรหัสผ่าน Terminus ไม่ถูกต้อง",
  NOT_MENA: "บัญชี Terminus นี้ไม่ใช่ของมีนาทรานสปอร์ต",
  TERMINUS_DOWN: "ต่อ Terminus ไม่ได้ ลองใหม่อีกครั้ง",
}

interface LoginOk {
  session: string
  expires_at: string
  user: SessionUser
}

export async function login(username: string, password: string): Promise<Response> {
  const res = await backend("/safety/gps-lost/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  })
  const body = (await res.json().catch(() => null)) as (Partial<LoginOk> & { code?: string; error?: { code?: string } }) | null
  if (res.status === 429) return err(429, "TOO_MANY", "ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่")
  if (!res.ok || !body?.session || !body.user) {
    const code = body?.code ?? body?.error?.code ?? "LOGIN_FAILED"
    const status = res.status === 401 || res.status === 403 ? res.status : 502
    return err(status, code, MESSAGES[code] ?? "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง")
  }
  const left = Math.floor((Date.parse(body.expires_at ?? "") - Date.now()) / 1000)
  const maxAge = Number.isFinite(left) && left > 60 ? left : 12 * 3600
  ;(await cookies()).set(COOKIE, body.session, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge })
  return Response.json({ user: body.user })
}

export async function logout(): Promise<void> {
  ;(await cookies()).delete(COOKIE)
}

/** GET a backend path with the user's session. 401 NOT_LOGGED_IN when there is none or it has run out. */
export async function asUser(path: string): Promise<Response> {
  const session = (await cookies()).get(COOKIE)?.value
  if (!session) return err(401, "NOT_LOGGED_IN", "กรุณาเข้าสู่ระบบก่อน")
  const res = await backend(path, { headers: { [HEADER]: session } })
  if (res.status === 401) {
    await logout()
    return err(401, "NOT_LOGGED_IN", "หมดเวลาใช้งาน กรุณาเข้าสู่ระบบใหม่")
  }
  return res
}

/** Report query passed through: only date and min_hours. */
export function reportQuery(q: URLSearchParams): string {
  const out = new URLSearchParams()
  for (const k of ["date", "min_hours"]) {
    const v = q.get(k)
    if (v) out.set(k, v)
  }
  return out.size ? `?${out}` : ""
}
