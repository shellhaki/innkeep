import { describe, Page, Table, Flow } from "../shell"

export const metadata = describe("infrastructure", "Infrastructure", "The parts of Innkeep, where they run and what happens when you install an app.")

export default function Doc() {
  return (
    <Page slug="infrastructure" title="Infrastructure" lead="Innkeep has two sides. The control plane at innkeep.tech decides what should happen. Your machine does the work and holds your data.">
      <h2 id="request">From a click to a running app</h2>
      <Flow
        steps={[
          ["Dashboard", "A static page. It sends your choice, such as “install Memos on this machine”."],
          ["Gateway Worker", "The only public entry. It checks where the request came from and drops every path it does not know."],
          ["API Worker", "Private. It checks your session, checks the request and reserves the job in the database."],
          ["Workflow", "Runs the job step by step. A step can fail and run again without doing damage."],
          ["Your machine", "Gets a pinned Compose file, creates its own passwords and starts the containers."],
        ]}
      />
      <h2 id="parts">What each part does</h2>
      <Table
        head={["Part", "Runs on", "Job"]}
        rows={[
          ["Dashboard", "Cloudflare static assets", "Pages and forms. The build fails if the dashboard passes 100 KB of compressed JavaScript."],
          ["Gateway", "Cloudflare Worker", "Serves the site, and sends app addresses and API calls to the private API."],
          ["API", "Private Cloudflare Worker (Hono)", "Accounts, machines, addresses and permissions. It has no public address of its own."],
          ["Jobs", "Cloudflare Workflows", "Long work such as installs and upgrades, with retries."],
          ["Runner", "Durable Object", "Runs one attempt of one step, so a long job stays inside Cloudflare's limits."],
          ["Metrics", "Durable Object, one per machine", "Keeps the last five minutes of CPU and memory and sends it live to your page."],
          ["Database", "Neon Postgres through Hyperdrive", "Accounts, machines, services and job progress. No app data."],
          ["Email", "Resend", "Sign-in codes."],
        ]}
      />
      <h2 id="machine">On your machine</h2>
      <ul>
        <li><strong>One Compose project per app</strong>, with its own folder, port and volumes. Images are pinned to an exact digest, so everyone gets the same files.</li>
        <li><strong>A collector</strong> that sends total CPU and memory every five seconds. It does not read app data.</li>
        <li><strong>A relay</strong> in front of some apps. It restores your public address and removes Innkeep's access key before a request reaches the app.</li>
      </ul>
      <h2 id="traffic">How visitors reach an app</h2>
      <Flow
        steps={[
          ["Visitor", "Opens memos-42fc8e.innkeep.tech or your own domain."],
          ["Cloudflare", "Ends HTTPS and calls the gateway."],
          ["API Worker", "Finds the machine for that name and checks that the app may be opened by this visitor."],
          ["Machine", "Boxd's proxy, or the connector on your own server, passes the request to the app."],
        ]}
      />
      <p>App traffic passes through Innkeep, so it must be trusted like any reverse proxy. Requests and answers are streamed and are not stored.</p>
      <h2 id="failure">When something fails</h2>
      <ul>
        <li>Your apps run on your machine. If a job fails in Innkeep, containers that already run keep running.</li>
        <li>Public addresses do depend on innkeep.tech and Cloudflare. If either is down, visitors cannot use those addresses.</li>
        <li>A failed job shows a plain reason and a retry button. It never leaves a hidden machine that costs you money.</li>
      </ul>
    </Page>
  )
}
