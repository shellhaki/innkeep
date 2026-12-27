import type { AgentKind } from "./agents"

export type Agent = {
  kind: AgentKind
  phase: "Starting" | "Running" | "Stopped"
  version: string
  configured: boolean
}
export type Endpoint = { dns: string; port: number; fingerprint: string }
export type Access = { keys: { line: string; fingerprint: string }[]; endpoint?: Endpoint }
export type {AgentKind}
