import { connect } from "@innkeep/db"
import { resealAll } from "./src/reseal"

const { DATABASE_URL, QUANTUM_KEYRING } = process.env
try {
  const db = await connect(DATABASE_URL!)
  const { found, moved } = await resealAll(db, QUANTUM_KEYRING!).finally(db.close)
  console.log(`Moved ${moved} of ${found} saved keys`)
} catch {
  console.error("Reseal failed. Check DATABASE_URL and QUANTUM_KEYRING, then run it again.")
  process.exitCode = 1
}
