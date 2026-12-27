export const catalog = {
  n8n: {
    name: "n8n",
    port: 5678,
    path: "/healthz/readiness",
    keepAwake: true,
    previousImage: "n8nio/n8n:2.50.19@sha256:c13f3d1f5ee1bc65d38d4f6c9b55119e2a2f358af75d80fa4133281cc418ae45",
    targetImage: "n8nio/n8n:2.50.20@sha256:3c9a1d50887db9e6b4ba90cc68528c92ec0bf13527be0ad9ef3220434e456899",
    ready: (body: string) => JSON.parse(body).status === "ok",
  },
  "uptime-kuma": {
    name: "uptime-kuma",
    port: 3001,
    path: "/api/entry-page",
    keepAwake: true,
    previousImage: "louislam/uptime-kuma:2.5.12@sha256:8e4b6bef96417ec98a35dc103c99cc64fc229a01e584e56d95d9004d2003c02a",
    targetImage: "louislam/uptime-kuma:2.5.13@sha256:d4cc60d8f4f2b103425ae4206ddbb2f2cc8f01b3280c7b9f9b4f1a5dc9eb279e",
    ready: (body: string) => JSON.parse(body).type === "entryPage",
  },
  memos: {
    name: "memos",
    port: 5230,
    path: "/healthz",
    keepAwake: false,
    previousImage: "neosmemo/memos:26.11.2@sha256:3c7bd779510403350465ecabb7e6fbc0887206f9d55b8decf51a205613fa5616",
    targetImage: "neosmemo/memos:26.11.3@sha256:544d36b5f2a0747addb16e320bd601fddf626e29d71ddcbd371c3443c2636274",
    ready: (body: string) => body.trim() === "Service ready.",
  },
} as const

export type ServiceKind = keyof typeof catalog
