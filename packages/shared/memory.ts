// Measured catalog values in MiB. Keep 512 MiB of headroom for Linux and Docker.
import { catalog } from "./catalog"
export function projected(services: { phase: string; kind: keyof typeof catalog }[], used?: number) {
  return (
    512 +
    (used ??
      services.reduce(
        (sum, s) => sum + (s.phase === "Stopped" ? 0 : (catalog[s.kind].memory ?? catalog[s.kind].minimum)),
        0,
      ))
  )
}
