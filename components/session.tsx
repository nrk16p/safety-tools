"use client"

/*
 * Terminus session for the whole app, without gating it: pages open freely, and a task that needs Terminus
 * (สร้างรายงาน GPS หาย) asks for the login itself with <TerminusLoginDialog>. The session cookie is httpOnly;
 * here we only keep who is logged in, read once from /api/auth/me.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react"

export interface User {
  id: string
  username: string
  name: string | null
}

interface Session {
  /** undefined = still checking, null = not logged in to Terminus. */
  user: User | null | undefined
  signedIn: (u: User) => void
  signOut: () => Promise<void>
  /** An API answered 401: forget the user so the next action asks again. */
  expired: () => void
}

const Ctx = createContext<Session | null>(null)

export function useSession(): Session {
  const s = useContext(Ctx)
  if (!s) throw new Error("useSession outside SessionProvider")
  return s
}

export default function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => (res.ok ? ((await res.json()) as { user: User }).user : null))
      .catch(() => null)
      .then(setUser)
  }, [])

  const signedIn = useCallback((u: User) => setUser(u), [])
  const expired = useCallback(() => setUser(null), [])
  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null)
    setUser(null)
  }, [])

  return <Ctx.Provider value={{ user, signedIn, signOut, expired }}>{children}</Ctx.Provider>
}
