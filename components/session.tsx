"use client"

/*
 * Session gate for the whole app: asks /api/auth/me once. Not signed in → the full-screen Terminus login;
 * signed in → the ERP shell (top bar + module menu) around the page. Pages call useSession().expired()
 * when an API answers 401, which drops back to the login with a note.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react"
import AppShell from "@/components/app-shell"
import LoginScreen from "@/components/login-screen"

export interface User {
  id: string
  username: string
  name: string | null
}

interface Session {
  user: User
  signOut: () => Promise<void>
  expired: (why?: string) => void
}

const Ctx = createContext<Session | null>(null)

export function useSession(): Session {
  const s = useContext(Ctx)
  if (!s) throw new Error("useSession outside SessionGate")
  return s
}

export default function SessionGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as { user: User }).user : null))
      .catch(() => null)
      .then(setUser)
  }, [])

  const expired = useCallback((why?: string) => {
    setNotice(why ?? null)
    setUser(null)
  }, [])

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null)
    setNotice(null)
    setUser(null)
  }, [])

  if (user === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f5f7] text-sm text-zinc-500">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-[#2f5bd3]" />
          กำลังโหลด…
        </span>
      </div>
    )
  }
  if (!user)
    return (
      <LoginScreen
        notice={notice}
        onDone={(u) => {
          setNotice(null)
          setUser(u)
        }}
      />
    )
  return (
    <Ctx.Provider value={{ user, signOut, expired }}>
      <AppShell user={user} onSignOut={signOut}>
        {children}
      </AppShell>
    </Ctx.Provider>
  )
}
