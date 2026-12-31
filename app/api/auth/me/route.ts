import { asUser } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"

/** Who is logged in: { username, name, roles } or 401 NOT_LOGGED_IN. */
export async function GET() {
  const res = await asUser("/me")
  if (!res.ok) return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } })
  const u = (await res.json()) as { username: string; name: string | null; roles: string[] }
  return Response.json({ user: { username: u.username, name: u.name, roles: u.roles } }, { headers: { "cache-control": "no-store" } })
}
