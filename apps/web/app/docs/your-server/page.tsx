import { describe, Flow, link, Page, Table } from "../shell"

export const metadata = describe("your-server", "Your own server", "Connect a VPS or home server to Innkeep with one command and no open ports.")

export default function Doc() {
  return (
    <Page slug="your-server" title="Your own server" lead="Connect a server from any provider, or one at home. It needs no open ports, no public IP address and no Boxd account.">
      <h2 id="connect">Connect it</h2>
      <ol>
        <li>In the dashboard choose <strong>Add machine</strong>, then <strong>Your own server</strong>, and give it a name.</li>
        <li>Choose <strong>Get command</strong>, and run that command on your server.</li>
        <li>Wait about a minute. The server appears in your machines, ready for apps.</li>
      </ol>
      <p>The command works once, for 15 minutes, for your account only. Do not share it. If it runs out, ask for a new one.</p>
      <div className="note">
        <p>
          <strong>Connecting gives Innkeep root-level control of the server</strong>, because managing Docker requires it. Connect only a server you own, and read <a href={link("security")}>Security</a> first.
        </p>
      </div>
      <h2 id="needs">What it needs</h2>
      <Table
        head={["Part", "Requirement"]}
        rows={[
          ["System", "Ubuntu 22.04 or later, or Debian 12 or later, with systemd"],
          ["Processor", "64-bit Intel or AMD. ARM is not supported yet."],
          ["Space", "At least 2 GiB free, plus room for your apps"],
          ["Docker", "Installed for you if missing. If you already have it, Docker 28 and Compose 2.24 or later."],
          ["Network", "Outgoing HTTPS, DNS and TCP port 7844. Nothing incoming."],
        ]}
      />
      <h2 id="how">How it works</h2>
      <Flow
        steps={[
          ["Your server", "A small connector runs as its own user and listens only on the server itself."],
          ["Cloudflare Tunnel", "The server dials out. That is why firewalls and home networks are fine."],
          ["Innkeep", "Sends fixed commands and app traffic through the tunnel, with a key made for this server alone."],
        ]}
      />
      <p>The server keeps only a hash of that key. Innkeep keeps the key <a href={link("security")}>encrypted</a>.</p>
      <h2 id="safe">What we leave alone</h2>
      <ul>
        <li>Your other containers, volumes and networks. Innkeep changes only what it created.</li>
        <li>Your firewall rules and Docker settings.</li>
        <li>App ports. They open only on the server itself, so nobody can go around Innkeep's sign-in checks.</li>
      </ul>
      <h2 id="limits">Not available here yet</h2>
      <p>AI agents, tested upgrades, resizing, Dokploy and Coolify work only on Boxd machines for now.</p>
      <h2 id="disconnect">Disconnect</h2>
      <p>Remove your apps, then choose <strong>Settings</strong> and <strong>Disconnect</strong>. This removes the connector and never deletes the server. If the server was offline, run this on it later:</p>
      <pre><code>sudo /opt/innkeep/uninstall</code></pre>
    </Page>
  )
}
