import type { Admin } from "../../scripts/templates.mts"

export default async function create({ password, post }: Admin) {
  await post("/account/bootstrap", { password })
}
