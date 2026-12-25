import { NextRequest } from "next/server"
import { mbsGet } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const res = await mbsGet("gps-lost", req.nextUrl.searchParams)
  return new Response(res.body, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" },
  })
}
