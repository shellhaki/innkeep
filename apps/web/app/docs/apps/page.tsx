import { describe, Page, Table } from "../shell"

export const metadata = describe("apps", "Apps and addresses", "Addresses, custom domains, private access, passwords and upgrades for Innkeep apps.")

export default function Doc() {
  return (
    <Page slug="apps" title="Apps and addresses" lead="Each app gets its own containers, storage and HTTPS address. A new app stays private until its admin account is safe.">
      <h2 id="address">Your address</h2>
      <p>Every app gets a free address such as <code>memos-42fc8e.innkeep.tech</code>. HTTPS works at once.</p>
      <p>To use your own domain, open the service, choose <strong>Domains</strong> and add a name such as <code>notes.example.com</code>. Create the CNAME record it shows, then choose <strong>Check now</strong>. Innkeep verifies the record and gets a certificate. The free address keeps working.</p>
      <h2 id="private">Who can open an app</h2>
      <Table
        head={["App", "Who can open it"]}
        rows={[
          ["Tested, still in setup", "Only you, through your Innkeep sign-in."],
          ["Tested, setup finished", "Anyone with the address. The app's own sign-in then protects it."],
          ["Untested", "Only you, always. Access from Innkeep lasts 30 minutes at a time."],
        ]}
      />
      <p>Setup is checked on the machine itself. The page opens to others only after Innkeep proves that an admin account exists.</p>
      <h2 id="passwords">First sign-in</h2>
      <p>Some apps let you create the admin account. For others the machine creates a random password. Choose <strong>Show password</strong> on the service page. It is read from your machine at that moment, never stored by Innkeep, and hidden again after a minute.</p>
      <h2 id="together">Apps that work together</h2>
      <p>Apps on one machine can reach each other by name, for example <code>http://notes:5230</code>. Copy the private address from <strong>Domains</strong>. Databases stay on their app's own network. Treat all apps on one machine as trusting each other, and use separate machines when they should not.</p>
      <h2 id="upgrades">Safe upgrades</h2>
      <p>n8n, Uptime Kuma and Memos on Boxd support tested upgrades today:</p>
      <ol>
        <li>Innkeep copies the machine while your app keeps running.</li>
        <li>The copy gets the new version with its internet access blocked, so it cannot send real messages.</li>
        <li>You approve the upgrade within 24 hours, or nothing changes.</li>
        <li>Innkeep saves a checkpoint and upgrades the real app. If the health check fails, it restores the checkpoint.</li>
      </ol>
      <p>Other apps stay on the version they were installed with. Tested upgrades for them are planned.</p>
      <h2 id="platforms">Dokploy and Coolify</h2>
      <p>These two install other apps and control all of Docker, so each needs an empty Boxd machine of its own. The sites you deploy with them get addresses such as <code>blog--coolify-abc234.innkeep.tech</code>. Removing Dokploy or Coolify deletes everything you deployed with it.</p>
      <h2 id="remove">Remove an app</h2>
      <p>Removing a service deletes its containers and its data for good. Innkeep does not keep a backup, so export what you need first.</p>
    </Page>
  )
}
