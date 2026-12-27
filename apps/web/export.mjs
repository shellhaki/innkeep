import { readFile, readdir, writeFile } from "node:fs/promises"
import { gzipSync } from "node:zlib"

const path = "out/index.html"
const html = await readFile(path, "utf8")
const landing = html
  .replace(/<script\b(?![^>]*src="\/art\/load.js")[^>]*>[\s\S]*?<\/script>/g, "")
  .replace(/<link\b[^>]*as="script"[^>]*>/g, "")

const files = await readdir("out/art")
let bytes = 0
for (const file of files) bytes += gzipSync(await readFile(`out/art/${file}`)).length
if (bytes > 100_000 || !landing.includes('src="/art/load.js"')) throw new Error("Check landing scripts")
await writeFile(path, landing)
