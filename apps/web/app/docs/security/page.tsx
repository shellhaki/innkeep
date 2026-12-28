import { describe, link, Page, Table } from "../shell"

export const metadata = describe("security", "Security", "What Innkeep stores, how keys are encrypted, and the limits you should know.")

export default function Doc() {
  return (
    <Page slug="security" title="Security" lead="Innkeep can control your machines, so you should know exactly how it protects that power and where the limits are.">
      <h2 id="stored">What we store</h2>
      <Table
        head={["Data", "How"]}
        rows={[
          ["Email address", "Plain text in Postgres. It is your account."],
          ["Sign-in codes and sessions", "Only a hash. Codes last ten minutes and allow five tries. Sessions last seven days."],
          ["Boxd API key", "Encrypted twice, as described below."],
          ["Key for your own server", "Made on that server and encrypted the same way as the Boxd key. Your root password and SSH keys are never asked for."],
          ["App passwords", "Not stored. They are made on your machine and stay there."],
          ["App data and agent sign-ins", "Not stored. They live on your machine."],
          ["Terminal text", "Passed through. Never logged or stored."],
        ]}
      />
      <h2 id="encryption">How keys are encrypted</h2>
      <ol>
        <li><strong>AES-256-GCM</strong> with a new random value each time, tied to your account ID so one user's record cannot be used for another.</li>
        <li><strong>X25519 with ML-KEM-768</strong> around that, using <a href="https://www.npmjs.com/package/@envilabs/crypto">@envilabs/crypto</a> and a separate key. This is a hybrid of classical and post-quantum encryption.</li>
      </ol>
      <p>Either layer alone keeps the key secret. The second library is new and has no independent audit, which is why the AES layer always stays. The master keys are Cloudflare Worker secrets. They are not in the database or the source code, so a stolen database alone does not reveal your keys.</p>
      <h2 id="accounts">Keeping users apart</h2>
      <ul>
        <li>Every query for user data includes the user's ID. Routes have tests that a different user is refused.</li>
        <li>Changes are accepted only from our own site's address, with a cookie that other sites and page scripts cannot read.</li>
        <li>Machine commands are fixed in the code. Text you type is never built into a command.</li>
        <li>Removing an app or deleting a machine needs its exact name.</li>
      </ul>
      <h2 id="setup">No open setup pages</h2>
      <p>Many self-hosted apps give admin rights to their first visitor. Innkeep keeps a new app closed until it proves, on the machine, that an admin account exists. Untested apps never open to the public at all.</p>
      <h2 id="live">Terminals and live charts</h2>
      <p>Each connection needs a ticket that works once, for 30 seconds, for one user and one target. Your Boxd key never reaches the browser after you save it. SSH accepts keys only, opens only your agents, and refuses port forwarding and file transfer.</p>
      <h2 id="supply">What we install</h2>
      <p>Every app image is pinned to an exact digest and every downloaded tool is checked against a known checksum. This stops silent changes. It does not prove that the app itself has no flaws.</p>
      <h2 id="limits">What we cannot promise</h2>
      <div className="note">
        <p>Innkeep is young and has had no independent security audit. Do not make it the only place you keep important data.</p>
      </div>
      <ul>
        <li>The hosted service can decrypt your saved keys, because it needs them to work for you. You trust the people who run it, and Cloudflare. If you do not want that, <a href={link("self-hosting")}>run your own copy</a>.</li>
        <li>App traffic is decrypted at Cloudflare and passes through our Worker before it reaches your machine.</li>
        <li>Apps on the same machine share it. A badly broken app could harm the others, so separate what matters.</li>
        <li>There are no automatic backups yet.</li>
      </ul>
      <h2 id="report">Report a problem</h2>
      <p>Use a <a href="https://github.com/shellhaki/innkeep/security/advisories/new">private report on GitHub</a>. Please do not open a public issue. See the <a href="https://github.com/shellhaki/innkeep/blob/main/SECURITY.md">security policy</a>.</p>
    </Page>
  )
}
