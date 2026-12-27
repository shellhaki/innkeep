// Measured catalog values in MiB. Keep 512 MiB of headroom for Linux and Docker.
export const memory = { n8n: 798, "uptime-kuma": 151, memos: 17 }
export function projected(services: { phase: string; kind: keyof typeof memory }[], used?: number) {
  return 512 + (used ?? services.reduce((sum, s) => sum + (s.phase === "Stopped" ? 0 : memory[s.kind]), 0))
}
