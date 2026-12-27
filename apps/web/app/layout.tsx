import type { ReactNode } from "react"

const title = "Innkeep — Self-host your apps on Boxd"
const description =
  "Run n8n, Uptime Kuma and Memos on private Boxd machines. Innkeep handles setup, monitoring and upgrade checks."
const image = {
  url: "https://innkeep.tech/innkeep-social.png",
  width: 1200,
  height: 630,
  alt: "Innkeep — Self-host your apps on private Boxd machines",
}

export const metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    url: "https://innkeep.tech/",
    siteName: "Innkeep",
    title,
    description,
    images: [image],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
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
