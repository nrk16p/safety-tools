import { NextRequest } from "next/server"
import { asUser, reportQuery } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const res = await asUser(`/safety/gps-lost/xlsx${reportQuery(req.nextUrl.searchParams)}`)
  const headers = new Headers({ "cache-control": "no-store" })
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h)
    if (v) headers.set(h, v)
  }
  return new Response(res.body, { status: res.status, headers })
}
