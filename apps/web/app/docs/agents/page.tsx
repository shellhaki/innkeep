import { describe, Page } from "../shell"

export const metadata = describe("agents", "AI agents", "Run Claude Code, Codex, Hermes, OpenClaw and other agents on your machine, from the browser or over SSH.")

export default function Doc() {
  return (
    <Page slug="agents" title="AI agents" lead="Innkeep supports 16 AI agents, including Claude Code. Agents run on your Boxd machine and keep working after you close the page. Use them in the browser terminal or your own.">
      <h2 id="start">Start one</h2>
      <ol>
        <li>Open a Boxd machine, choose <strong>Agents</strong>, then <strong>Add agent</strong>. The first install takes a few minutes.</li>
        <li>Sign in to the agent in its terminal with your own account or model key.</li>
        <li>Choose <strong>I’m signed in</strong>. The terminal now opens the agent directly.</li>
      </ol>
      <p>Your sign-in stays in the agent's own storage on your machine. Innkeep does not copy it. A running agent keeps the machine awake, which uses Boxd credit.</p>
      <h2 id="ssh">Use your own terminal</h2>
      <p>Open the agent's <strong>Connect</strong> tab and add your public key. It walks you through finding or creating one, then shows the command, such as:</p>
      <pre><code>ssh -t -p 40123 agent@your-machine.boxd.sh codex</code></pre>
      <p>Compare the host key on your first connection. Close the window to leave. The session keeps running.</p>
      <h2 id="limits">What an agent can reach</h2>
      <ul>
        <li>It works in its own container, as a normal user, with no access to Docker or your Boxd key.</li>
        <li>A firewall blocks it from the machine itself, your apps and other agents.</li>
        <li>It can use the internet. Anything you give it access to, such as a Git account, it can use.</li>
        <li>All agents except Hermes also run under <a href="https://gvisor.dev">gVisor</a>, which adds a second wall between the agent and the machine.</li>
      </ul>
      <p>Removing an agent deletes its sign-in, history and workspace. Push your work first.</p>
    </Page>
  )
}
