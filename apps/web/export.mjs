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

// The docs need no scripts. The gateway serves them at the root of docs.innkeep.tech.
for (const file of ["out/docs.html", ...(await readdir("out/docs")).filter((name) => name.endsWith(".html")).map((name) => "out/docs/" + name)]) {
  const page = (await readFile(file, "utf8"))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/<link\b[^>]*as="script"[^>]*>/g, "")
    .replaceAll('href="/docs/', 'href="/')
    .replaceAll('href="/docs"', 'href="/"')
  await writeFile(file, page)
}

const dashboardPath = "out/machines.html"
const dashboard = (await readFile(dashboardPath, "utf8"))
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
  .replace(/<link\b[^>]*as="script"[^>]*>/g, "")
  .replace("</body>", '<script type="module" src="/workspace.js"></script></body>')
const entry = await readFile("out/workspace.js", "utf8")
const shared = [...entry.matchAll(/(?:from|import) ?"\.\/(part-[a-z0-9]+\.js)"/g)].map((match) => match[1])
let size = gzipSync(entry).length
for (const file of new Set(shared)) size += gzipSync(await readFile("out/" + file)).length
if (size > 100_000 || !dashboard.includes('id="workspace"')) throw new Error("Check dashboard bundle")
const adminPath = "out/admin.html"
const admin = (await readFile(adminPath, "utf8"))
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
  .replace(/<link\b[^>]*as="script"[^>]*>/g, "")
  .replace("</body>", '<script type="module" src="/admin.js"></script></body>')
const adminSize = gzipSync(await readFile("out/admin.js")).length
if (adminSize > 100_000 || !admin.includes('id="admin"')) throw new Error("Check admin bundle")
await writeFile(adminPath, admin)
console.log(`Admin JavaScript: ${adminSize} bytes gzip`)
const terminal = gzipSync(await readFile("out/terminal.js")).length
if (terminal > 200_000 || !(await readFile("out/terminal.css")).length) throw new Error("Check terminal bundle")
console.log(`Terminal JavaScript, loaded on demand: ${terminal} bytes gzip`)
console.log(`Dashboard JavaScript: ${size} bytes gzip`)
await writeFile(dashboardPath, dashboard)
