import { URL } from "node:url"
import { readdir, readFile } from "node:fs/promises"
import { Client } from "pg"

const directory = new URL("../migrations/", import.meta.url)

async function migrate() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL required")
  const db = new Client({ connectionString })
  await db.connect()
  try {
    await db.query("BEGIN")
    await db.query("SELECT pg_advisory_xact_lock(481992)")
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
    const files = (await readdir(directory)).filter(name => name.endsWith(".sql")).sort()
    for (const file of files) {
      const applied = await db.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file])
      if (applied.rowCount) continue
      await db.query(await readFile(new URL(file, directory), "utf8"))
      await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file])
    }
    await db.query("COMMIT")
  } catch (error) {
    await db.query("ROLLBACK")
    throw error
  } finally {
    await db.end()
  }
}

migrate().catch(() => {
  console.error("Migration failed. Check DATABASE_URL and database access.")
  process.exitCode = 1
})
