import {
  APIConnectionError,
  AuthenticationError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from "@boxd-sh/sdk/web"

export const failures = {
  server: "Check the server connection and Docker, then retry.",
  quota: "Your Boxd plan doesn’t allow this size.",
  memory: "This size has too little memory. Stop a service or choose a larger size.",
  recovery: "The size changed, but a service didn’t recover. Check its logs and retry.",
  key: "Boxd rejected the saved key. Replace it in Settings.",
  permission: "Boxd doesn’t allow this account to do that.",
  limit: "Your Boxd account is at its machine limit.",
  busy: "Boxd is at capacity or limiting requests. Try again in a few minutes.",
  offline: "Boxd couldn’t be reached.",
  gone: "This machine no longer exists on Boxd.",
  health: "The service didn’t become healthy in time.",
  sample: "The machine started but never reported metrics.",
  domain:"The domain provider could not confirm the change. Check DNS and retry.",
  interrupted: "The job stopped before it could finish.",
  unknown: "Boxd couldn’t complete the last step.",
} as const
export type Failure = keyof typeof failures

/** Upstream messages can contain account details, so only a fixed reason leaves the driver. */
export function classify(error: unknown): Failure {
  if (error instanceof AuthenticationError) return "key"
  if (error instanceof PermissionDeniedError) return "permission"
  if (error instanceof RateLimitError) return "busy"
  if (error instanceof APIConnectionError) return "offline"
  if (error instanceof NotFoundError) return "gone"
  const message = error instanceof Error ? error.message : ""
  if (message === "Resize quota") return "quota"
  if (message === "Insufficient memory") return "memory"
  if (message === "Machine limit reached") return "limit"
  if (message === "Service machine missing") return "gone"
  if (message === "Not ready") return "health"
  return "unknown"
}

/** Failures that the same request cannot recover from by waiting. */
export const terminal = (failure: Failure) => ["key", "permission", "limit", "quota", "memory"].includes(failure)
