import { describe, Page } from "../shell"

export const metadata = describe("self-hosting", "Run your own copy", "Deploy Innkeep to your own Cloudflare account, or run the dashboard locally.")

export default function Doc() {
  return (
    <Page slug="self-hosting" title="Run your own copy" lead="All of Innkeep is open source under the MIT License. You can read it, change it and run it yourself.">
      <h2 id="look">Try it on your computer</h2>
      <p>You need Bun 1.5, Node.js 24 or newer, and Postgres on localhost for the tests.</p>
      <pre><code>{`git clone https://github.com/shellhaki/innkeep.git
      cd innkeep
      make setup
      bun run dev:web`}</code></pre>
      <p>Open <code>http://localhost:3000/machines</code>. It uses sample data and needs no account.</p>
      <h2 id="deploy">Deploy it</h2>
      <p>You need:</p>
      <ul>
        <li>A Cloudflare account that manages your domain</li>
        <li>A Postgres database, such as Neon</li>
        <li>A Resend account with a verified sender, for sign-in codes</li>
      </ul>
      <p>The <a href="https://github.com/shellhaki/innkeep/blob/main/docs/deploy.md">deployment guide</a> covers secrets, DNS and the deploy command. Today the code still names innkeep.tech in several places, so a copy on another domain needs small changes. Help with making that a setting is welcome.</p>
      <h2 id="contribute">Contribute</h2>
      <ul>
        <li><a href="https://github.com/shellhaki/innkeep/blob/main/CONTRIBUTING.md">Contributing guide</a></li>
        <li><a href="https://github.com/shellhaki/innkeep/blob/main/docs/templates.md">Add an app</a></li>
        <li><a href="https://github.com/shellhaki/innkeep/blob/main/docs/agents.md">Add an agent</a></li>
      </ul>
      <p>App and agent names and logos belong to their owners. Each app has its own license.</p>
    </Page>
  )
}
