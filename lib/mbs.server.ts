// lib/mbs.server.ts — calls mena-backend-services from the server only, so the API key never reaches the browser.
import "server-only"

const BASE = (process.env.MBS_API_URL || "https://seahorse-app-o3p3o.ondigitalocean.app").replace(/\/$/, "")

/** GET /api/v1/safety/<path> with the gps-lost:read key; query passed through as given. */
export async function mbsGet(path: string, query: URLSearchParams): Promise<Response> {
  const key = process.env.MBS_GPS_LOST_API_KEY
  if (!key) {
    return Response.json({ error: { code: "NO_API_KEY", message: "ยังไม่ได้ตั้ง MBS_GPS_LOST_API_KEY" } }, { status: 500 })
  }
  const qs = new URLSearchParams()
  for (const k of ["date", "min_hours"]) {
    const v = query.get(k)
    if (v) qs.set(k, v)
  }
  try {
    return await fetch(`${BASE}/api/v1/safety/${path}${qs.size ? `?${qs}` : ""}`, {
      headers: { "x-api-key": key },
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    })
  } catch {
    return Response.json({ error: { code: "BACKEND_DOWN", message: "ต่อระบบหลังบ้านไม่ได้ ลองใหม่อีกครั้ง" } }, { status: 502 })
  }
}
