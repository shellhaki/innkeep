import { beforeEach, expect, it, vi } from "vitest"
import { proveLifecycle } from "@innkeep/drivers/proof"
import worker from "./worker"

vi.mock("@innkeep/drivers/proof", () => ({ proveLifecycle: vi.fn() }))

const env = { PROOF_TOKEN: "a".repeat(32), BOXD_TEST_KEY: "fake-key" }
const confirm = { destroy: ["innkeep-proof", "innkeep-copy"] }

function request(token = env.PROOF_TOKEN, body: unknown = confirm, host = "127.0.0.1") {
  return new Request(`http://${host}/proof`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
}

beforeEach(() => { vi.resetAllMocks() })

it("refuses other callers, nonlocal hosts and missing configuration", async () => {
  expect((await worker.fetch(request("another-user"), env)).status).toBe(404)
  expect((await worker.fetch(request(undefined, confirm, "example.com"), env)).status).toBe(404)
  expect((await worker.fetch(request(), {})).status).toBe(404)
  expect((await worker.fetch(new Request("http://127.0.0.1/proof"), env)).status).toBe(404)
  expect(proveLifecycle).not.toHaveBeenCalled()
})

it("requires both exact machine names before starting", async () => {
  const response = await worker.fetch(request(undefined, { destroy: ["innkeep-proof"] }), env)
  expect(response.status).toBe(400)
  expect(proveLifecycle).not.toHaveBeenCalled()
})

it("returns success only after verified cleanup", async () => {
  vi.mocked(proveLifecycle).mockResolvedValueOnce({ stage: "complete", cleanup: "unverified" })
    .mockResolvedValueOnce({ stage: "complete", cleanup: "verified" })
  expect((await worker.fetch(request(), env)).status).toBe(502)
  const response = await worker.fetch(request(), env)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ stage: "complete", cleanup: "verified" })
})

it("never echoes SDK exceptions", async () => {
  vi.mocked(proveLifecycle).mockRejectedValueOnce(new Error(env.BOXD_TEST_KEY))
  const response = await worker.fetch(request(), env)
  expect(response.status).toBe(502)
  expect(await response.text()).toBe("")
})
