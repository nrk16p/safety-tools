import { NextRequest } from "next/server"
import { asUser, reportQuery } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const res = await asUser(`/safety/gps-lost${reportQuery(req.nextUrl.searchParams)}`)
  return new Response(res.body, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": "no-store" },
  })
}
