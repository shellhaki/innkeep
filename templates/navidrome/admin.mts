import type { Admin } from "../../scripts/templates.mts"

export default async function create({ password, post }: Admin) {
  await post("/auth/createAdmin", { username: "owner", password })
}
