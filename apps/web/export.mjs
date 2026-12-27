import { readFile, writeFile } from "node:fs/promises"

const path = "out/index.html"
const html = await readFile(path, "utf8")
const landing = html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
  .replace(/<link\b[^>]*as="script"[^>]*>/g, "")

if (/<script|modulepreload|\.js"/.test(landing)) throw new Error("Unexpected landing page JavaScript")
await writeFile(path, landing)
