import { describe, link, Page, Table } from "../shell"

export const metadata = describe("boxd", "Boxd", "How Innkeep creates, protects, copies and restores Boxd machines.")

export default function Doc() {
  return (
    <Page slug="boxd" title="Boxd" lead="Boxd provides the virtual machines. Innkeep uses its official SDK with your API key, and Boxd bills you directly.">
      <h2 id="connect">Connect your account</h2>
      <p>Create an API key in Boxd and paste it into Innkeep once. Innkeep asks Boxd which account it belongs to, encrypts it and saves it. One Innkeep account links to one Boxd account. A new key must belong to the same Boxd account. See <a href={link("security")}>how it is encrypted</a>.</p>
      <h2 id="create">How a machine is made</h2>
      <ul>
        <li>It is always <strong>isolated</strong> from your other Boxd machines, and never shared with your Boxd organization.</li>
        <li>It carries a label with its Innkeep ID. Innkeep changes or deletes only a machine whose ID, name and label all match.</li>
        <li>It starts with a one-hour deletion timer. Innkeep clears it when setup succeeds, so a broken setup cannot run and cost money forever.</li>
        <li>Its default web address points to an unused port and needs a Boxd sign-in.</li>
      </ul>
      <h2 id="features">Which Boxd features we use</h2>
      <Table
        head={["Boxd feature", "What Innkeep does with it"]}
        rows={[
          ["Machines and labels", "Create, find, resize and delete."],
          ["Command execution and file upload", "Write Compose files and run fixed commands."],
          ["Named proxies", "One HTTPS route per app. It needs a Boxd sign-in until the app is ready for the public."],
          ["Forks", "Copy the machine to test an upgrade while your app stays online."],
          ["Checkpoints", "Go back to the exact earlier state if an upgrade fails."],
          ["Hibernation", "Machines whose apps can sleep stop after 15 idle minutes, and wake on the next visit."],
          ["Public TCP ports", "SSH to your agents, only after you add a key."],
        ]}
      />
      <h2 id="sleep">Sleeping machines</h2>
      <p>Opening the dashboard never wakes a machine. Innkeep asks Boxd for its state instead of asking the machine. Apps that must stay on, such as n8n and Uptime Kuma, and running agents keep their machine awake.</p>
      <h2 id="learned">What we learned by testing</h2>
      <p>We test Boxd behaviour on throwaway machines and write down what we see. These notes are for anyone building on Boxd too.</p>
      <ul>
        <li>The kernel has no IPVS, so Docker Swarm's virtual addresses do not work. Services need <code>endpoint_mode: dnsrr</code>.</li>
        <li>Docker starts after <code>multi-user.target</code>. A systemd unit that waits for Docker must use <code>WantedBy=docker.service</code>, or it is skipped at boot.</li>
        <li>A reboot does not stop containers cleanly. gVisor then needs its scratch file outside the container.</li>
        <li>A fork keeps running programs. Pause the app first, or two copies may do the same work.</li>
      </ul>
      <p>The <a href="https://github.com/shellhaki/innkeep/blob/main/docs/boxd-notes.md">full notes</a> have versions and dates.</p>
      <h2 id="leave">Stop using Innkeep</h2>
      <p>Your machines belong to your Boxd account and stay there. Delete the API key in Boxd to end Innkeep's access at once. Apps then keep running, but their innkeep.tech addresses can stop working.</p>
    </Page>
  )
}
