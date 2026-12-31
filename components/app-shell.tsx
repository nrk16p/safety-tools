"use client"

/*
 * ERP shell: dark top bar (system name · user) and a module menu on the left, page content on a light grey canvas.
 * The menu folds away under md; the top bar's menu button opens it as an overlay.
 */
import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Home, LayoutGrid, LogOut, Menu, ShieldCheck, X } from "lucide-react"
import { MODULES } from "@/lib/modules"
import { useSession } from "@/components/session"

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const { user, signOut } = useSession()
  const [open, setOpen] = useState(false)
  const display = user ? user.name || user.username : null

  const nav = (
    <nav className="flex h-full flex-col gap-4 px-2 py-3 text-[13px]">
      <Link
        href="/"
        onClick={() => setOpen(false)}
        className={`flex items-center gap-2 rounded px-2 py-1.5 ${path === "/" ? "bg-[#e8eefc] font-medium text-[#1f3f9a]" : "text-zinc-700 hover:bg-zinc-100"}`}
      >
        <Home className="h-4 w-4" strokeWidth={1.5} />
        หน้าหลัก
      </Link>
      {MODULES.map((m) => (
        <div key={m.key}>
          <div className="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-medium tracking-wide text-zinc-400">
            <m.icon className="h-3.5 w-3.5" strokeWidth={1.5} />
            {m.title}
          </div>
          {m.tasks.map((it) => {
            const active = path?.startsWith(it.href)
            return (
              <Link
                key={it.href}
                href={it.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2 rounded px-2 py-1.5 ${active ? "bg-[#e8eefc] font-medium text-[#1f3f9a]" : "text-zinc-700 hover:bg-zinc-100"}`}
              >
                <it.icon className="h-4 w-4" strokeWidth={1.5} />
                {it.label}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f5f7] text-zinc-900">
      <header className="sticky top-0 z-30 flex h-11 items-center gap-3 bg-[#14233b] px-3 text-white">
        <button className="rounded p-1 hover:bg-white/10 md:hidden" onClick={() => setOpen(true)} aria-label="เมนู">
          <Menu className="h-4 w-4" />
        </button>
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-[#2f5bd3]">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          Mena Safety
        </Link>
        <span className="hidden items-center gap-1 text-xs text-white/50 sm:flex">
          <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.5} />
          มีนาทรานสปอร์ต
        </span>
        <div className="ml-auto flex items-center gap-2">
          {display && user && (
            <>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-[11px] font-medium" aria-hidden>
                {display.trim().charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-48 truncate text-xs sm:block" title={`Terminus: ${user.username}`}>
                {display}
              </span>
              <button onClick={signOut} className="ml-1 flex items-center gap-1 rounded px-2 py-1 text-xs text-white/80 hover:bg-white/10 hover:text-white">
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ออกจาก Terminus</span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-11 hidden h-[calc(100vh-2.75rem)] w-52 shrink-0 border-r border-zinc-200 bg-white md:block">{nav}</aside>
        {open && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-60 bg-white shadow-xl">
              <div className="flex h-11 items-center justify-between border-b px-3 text-sm font-semibold">
                Mena Safety
                <button onClick={() => setOpen(false)} aria-label="ปิดเมนู" className="rounded p-1 hover:bg-zinc-100">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {nav}
            </aside>
          </div>
        )}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  )
}
