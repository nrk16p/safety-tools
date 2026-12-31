"use client"

/*
 * หน้าหลัก: the module launcher. Each module lists its tasks as tiles; the list lives in lib/modules.ts.
 * Shown after login (components/session.tsx gates the whole site).
 */
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { useSession } from "@/components/session"
import { MODULES } from "@/lib/modules"

export default function Home() {
  const { user } = useSession()
  return (
    <div>
      <div className="border-b border-zinc-200 bg-white px-5 py-4">
        <div className="text-xs text-zinc-500">หน้าหลัก</div>
        <h1 className="mt-1 text-lg font-semibold">สวัสดี {user.name || user.username}</h1>
      </div>
      <div className="space-y-6 p-4 md:p-5">
        {MODULES.map((m) => (
          <section key={m.key}>
            <h2 className="mb-2 flex items-center gap-2 text-[13px] font-medium text-zinc-700">
              <m.icon className="h-4 w-4 text-zinc-500" strokeWidth={1.5} />
              {m.title}
              <span className="text-xs font-normal text-zinc-400">{m.tasks.length} งาน</span>
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {m.tasks.map((t) => (
                <Link
                  key={t.href}
                  href={t.href}
                  className="group flex items-start gap-3 rounded border border-zinc-200 bg-white p-4 transition hover:border-[#c9d6f7] hover:bg-[#f7f9fe]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-zinc-100 text-zinc-600 group-hover:bg-[#e8eefc] group-hover:text-[#1f3f9a]">
                    <t.icon className="h-4 w-4" strokeWidth={1.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-zinc-900">{t.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500">{t.hint}</span>
                  </span>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-zinc-300 group-hover:text-zinc-500" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
