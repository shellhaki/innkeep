import type { Admin } from "../../scripts/templates.mts"
export default async function create({ origin, email, password }: Admin) {
  const body = new URLSearchParams({
    db_type: "sqlite3",
    db_path: "/data/gitea/gitea.db",
    app_name: "Git",
    app_data_path: "/data/gitea",
    run_user: "git",
    http_port: "3000",
    app_url: origin + "/",
    disable_registration: "on",
    admin_name: "owner",
    admin_email: email,
    admin_passwd: password,
    admin_confirm_passwd: password,
  })
  const r = await fetch(origin + "/", { method: "POST", body, redirect: "manual" })
  if (r.status >= 400) throw Error("Installer returned " + r.status)
}
