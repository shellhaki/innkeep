import { AuthenticationError, RateLimitError } from "@boxd-sh/sdk/web"
import { expect, it } from "vitest"
import { classify, terminal } from "./errors"

it("reduces every upstream error to a fixed reason", () => {
  expect(classify(new AuthenticationError("bxd_secret refused"))).toBe("key")
  expect(classify(new RateLimitError("host full"))).toBe("busy")
  expect(classify(new Error("Service machine missing"))).toBe("gone")
  expect(classify(new Error("bxd_secret"))).toBe("unknown")
  expect(classify("text")).toBe("unknown")
  expect(terminal("key")).toBe(true)
  expect(terminal("health")).toBe(false)
})
