import { NextRequest } from "next/server"
import { mbsGet } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const res = await mbsGet("gps-lost/xlsx", req.nextUrl.searchParams)
  const headers = new Headers({ "cache-control": "no-store" })
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h)
    if (v) headers.set(h, v)
  }
  return new Response(res.body, { status: res.status, headers })
}
