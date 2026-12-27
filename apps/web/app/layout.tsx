import type { ReactNode } from "react"
import "./styles.css"

export const metadata = {
  title: "Innkeep — Self-host your apps on Boxd",
  description:
    "Run n8n, Uptime Kuma and Memos on private Boxd machines. Innkeep handles setup, monitoring and upgrade checks.",
  icons: { icon: "/favicon.svg" },
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/geist.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  )
}
