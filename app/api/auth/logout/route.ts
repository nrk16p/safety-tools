import { logout } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"

export async function POST() {
  await logout()
  return new Response(null, { status: 204 })
}
