import type { Admin } from "../../scripts/templates.mts"
export default async function create({ post, password, email }: Admin) {
  await post("/rest/owner/setup", { email, password, firstName: "Test", lastName: "Owner" })
}
