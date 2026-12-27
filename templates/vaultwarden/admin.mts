import type { Admin } from "../../scripts/templates.mts"

export default async function create({ origin, email, password }: Admin) {
  // Both unauthenticated web-vault calls must tolerate the setup proxy header.
  const register = async (path: string, data: object) => {
    const response = await fetch(origin + "/identity/accounts/register/" + path, {
      method: "POST", redirect: "error",
      headers: { Authorization: "Bearer test-gate", Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(data),
    })
    if (!response.ok) throw Error("Registration returned " + response.status)
    return response.json()
  }
  const emailVerificationToken = await register("send-verification-email", { email })
  await register("finish", {
    email, emailVerificationToken, masterPasswordHash: password,
    userSymmetricKey: "fixture", userAsymmetricKeys: { publicKey: "fixture", encryptedPrivateKey: "fixture" },
    kdf: 0, kdfIterations: 600000,
  })
}
