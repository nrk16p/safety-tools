import { asUser } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"

/** Who is logged in: { user: { id, username, name } } or 401 NOT_LOGGED_IN. */
export async function GET() {
  const res = await asUser("/safety/gps-lost/me")
  if (!res.ok) return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } })
  const { user } = (await res.json()) as { user: { id: string; username: string; name: string | null } }
  return Response.json({ user }, { headers: { "cache-control": "no-store" } })
}
