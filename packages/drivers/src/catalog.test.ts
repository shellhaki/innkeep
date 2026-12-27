import { readFile } from "node:fs/promises"
import { expect, it } from "vitest"
import { catalog } from "./catalog"

it.each(Object.values(catalog))("pins matching $name release, port and health settings", async app => {
  const folder = "templates/" + app.name + "/"
  const compose = await readFile(folder + "compose.yaml", "utf8")
  const metadata = await readFile(folder + "template.yaml", "utf8")
  if (app.previousImage) expect(app.previousImage).toMatch(/:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/)
  expect(app.targetImage).toMatch(/:v?\d+\.\d+(?:\.\d+)?(?:-slim)?@sha256:[0-9a-f]{64}$/)
  expect(app.previousImage).not.toBe(app.targetImage)
  expect(compose).toContain("image: " + app.targetImage)
  expect(compose).toContain(`"${app.port}:${app.port}"`)
  expect(app.targetImage).toContain(":" + app.version + "@")
  expect(metadata).toContain("health_path: " + app.path)
  expect(metadata).toContain("keep_awake: " + app.keepAwake)
})
