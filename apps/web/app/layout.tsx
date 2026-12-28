import type { ReactNode } from "react"

const title = "Innkeep — Self-host apps and AI agents"
const description =
  "Pick from over 100 apps and 15 AI agents, from n8n to Codex, and run them on your own private machines. Innkeep handles setup, web addresses and monitoring."
const image = {
  url: "https://innkeep.tech/innkeep-social.png?v=2",
  width: 1200,
  height: 630,
  alt: "Self-host apps and AI agents with Innkeep. Three stacked metal machines with an orange glow.",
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
