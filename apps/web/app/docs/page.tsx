import { describe, link, Page, Table } from "./shell"

export const metadata = describe("", "Start here", "What Innkeep does and how to install your first app.")

export default function Doc() {
  return (
    <Page slug="" title="Start here" lead="Innkeep installs and runs self-hosted apps and AI agents on machines you control. You pick an app. Innkeep handles Docker, HTTPS, addresses and monitoring.">
      <h2 id="first-app">Install your first app</h2>
      <ol>
        <li>Open the <a href="https://innkeep.tech/machines">dashboard</a> and sign in with a code sent to your email. There is no password.</li>
        <li>Add a machine. Connect your <a href={link("boxd")}>Boxd account</a> and let Innkeep create one, or connect <a href={link("your-server")}>your own server</a>.</li>
        <li>Open the machine, choose <strong>Add service</strong> and pick an app.</li>
        <li>When it is running, choose <strong>Open app</strong> and finish its setup. For some apps Innkeep creates the admin account, and the service page shows its password.</li>
      </ol>
      <h2 id="words">Words we use</h2>
      <Table
        head={["Word", "Meaning"]}
        rows={[
          ["Machine", "The computer that runs your apps. It is a Boxd virtual machine or your own server."],
          ["Service", "One installed app, with its own containers, storage and web address."],
          ["Agent", "An AI program, such as Codex or Hermes, that you use in a terminal."],
          ["Tested", "We installed it, signed in and checked that a stranger cannot claim its admin account."],
          ["Untested", "It comes from its makers' official image, but we have not used it yet. Only you can open it."],
        ]}
      />
      <h2 id="cost">What it costs</h2>
      <p>Innkeep is free and open source. You pay the company that runs your machine. Boxd bills your Boxd account directly at <a href="https://boxd.sh/pricing">its own rates</a>.</p>
      <h2 id="more">Read next</h2>
      <div className="cards">
        <a href={link("infrastructure")}><strong>Infrastructure</strong><span>What runs where, and what happens on a click</span></a>
        <a href={link("security")}><strong>Security</strong><span>What we store, how, and what we cannot promise</span></a>
        <a href={link("apps")}><strong>Apps and addresses</strong><span>Domains, private access and upgrades</span></a>
        <a href="https://github.com/shellhaki/innkeep"><strong>Source code</strong><span>MIT licensed on GitHub</span></a>
      </div>
      <h2 id="help">Get help</h2>
      <p>Ask in <a href="https://github.com/shellhaki/innkeep/discussions">Discussions</a> or <a href="https://github.com/shellhaki/innkeep/issues/new/choose">report a bug</a>. Never post keys or passwords there. Report security problems <a href="https://github.com/shellhaki/innkeep/security/advisories/new">privately</a>.</p>
    </Page>
  )
}
