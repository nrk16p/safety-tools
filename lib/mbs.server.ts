// lib/mbs.server.ts — talks to mena-backend-services from the server only.
// The user logs in with their own TMS account; the access and refresh tokens live in httpOnly cookies, so the
// browser's JavaScript never sees them. An expired access token is renewed with the refresh token on the way.
import { cookies } from "next/headers"

const BASE = (process.env.MBS_API_URL || "https://seahorse-app-o3p3o.ondigitalocean.app").replace(/\/$/, "")
const AT = "mbs_at"
const RT = "mbs_rt"
/** Roles the backend lets read /safety/gps-lost (services/tms/lib/roles.ts STAFF_ROLES). */
export const STAFF = ["admin", "manager", "planner", "dispatch", "viewer"]

export interface TokenPair {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: { username: string; roles: string[]; name: string | null }
}

const secure = process.env.NODE_ENV === "production"

export async function saveTokens(t: TokenPair) {
  const jar = await cookies()
  jar.set(AT, t.accessToken, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: Math.max(60, t.expiresIn - 60) })
  jar.set(RT, t.refreshToken, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 30 * 86400 })
}

export async function clearTokens() {
  const jar = await cookies()
  jar.delete(AT)
  jar.delete(RT)
}

export const err = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status })

export async function backend(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${BASE}/api/v1${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(90_000) })
  } catch {
    return err(502, "BACKEND_DOWN", "ต่อระบบหลังบ้านไม่ได้ ลองใหม่อีกครั้ง")
  }
}

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })

/** Swaps the refresh token for a new pair; null when there is none or it is no longer valid (then log in again). */
async function refresh(): Promise<string | null> {
  const rt = (await cookies()).get(RT)?.value
  if (!rt) return null
  const res = await backend("/auth/refresh", json({ refreshToken: rt }))
  if (!res.ok) {
    await clearTokens()
    return null
  }
  const pair = (await res.json()) as TokenPair
  await saveTokens(pair)
  return pair.accessToken
}

/** GET a backend path as the logged-in user. 401 NOT_LOGGED_IN when there is no usable session. */
export async function asUser(path: string): Promise<Response> {
  let at = (await cookies()).get(AT)?.value ?? (await refresh())
  if (!at) return err(401, "NOT_LOGGED_IN", "กรุณาเข้าสู่ระบบก่อน")
  let res = await backend(path, { headers: { authorization: `Bearer ${at}` } })
  if (res.status === 401) {
    at = await refresh()
    if (!at) return err(401, "NOT_LOGGED_IN", "หมดเวลาใช้งาน กรุณาเข้าสู่ระบบใหม่")
    res = await backend(path, { headers: { authorization: `Bearer ${at}` } })
  }
  return res
}

export async function login(username: string, password: string): Promise<Response> {
  const res = await backend("/auth/login", json({ username, password }))
  if (res.status === 401) return err(401, "INVALID_CREDENTIALS", "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง")
  if (res.status === 429) return err(429, "TOO_MANY", "ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่")
  if (!res.ok) return err(res.status >= 500 ? 502 : res.status, "LOGIN_FAILED", "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง")
  const pair = (await res.json()) as TokenPair
  if (!pair.user.roles.some((r) => STAFF.includes(r))) {
    // don't keep a session the report would refuse anyway
    await backend("/auth/logout", json({ refreshToken: pair.refreshToken }))
    return err(403, "NOT_ALLOWED", "บัญชีนี้ไม่มีสิทธิ์ดูรายงาน GPS หาย ติดต่อผู้ดูแลระบบ")
  }
  await saveTokens(pair)
  return Response.json({ user: { username: pair.user.username, name: pair.user.name, roles: pair.user.roles } })
}

export async function logout(): Promise<void> {
  const rt = (await cookies()).get(RT)?.value
  if (rt) await backend("/auth/logout", json({ refreshToken: rt }))
  await clearTokens()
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
