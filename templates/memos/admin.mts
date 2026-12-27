import type { Admin } from "../../scripts/templates.mts"
export default async function create({ post, password }: Admin) {
  await post("/api/users", { username: "owner", password })
}
