import type { Admin } from "../../scripts/templates.mts"

export default async function create({ email, password, post }: Admin) {
  await post("/api/beszel/create-user", { email, password })
}
