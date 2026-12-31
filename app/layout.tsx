import "./globals.css"
import type { Metadata } from "next"
import { IBM_Plex_Sans_Thai } from "next/font/google"
import SessionGate from "@/components/session"

const plex = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600"], display: "swap" })

export const metadata: Metadata = { title: "Mena Safety" }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className={`${plex.className} antialiased`}>
        <SessionGate>{children}</SessionGate>
      </body>
    </html>
  )
}
