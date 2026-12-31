import { NextRequest } from "next/server"
import { err, login } from "@/lib/mbs.server"

export const dynamic = "force-dynamic"

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null
  const username = typeof body?.username === "string" ? body.username.trim() : ""
  const password = typeof body?.password === "string" ? body.password : ""
  if (!username || !password) return err(400, "MISSING", "กรอกชื่อผู้ใช้และรหัสผ่าน")
  return login(username, password)
}
