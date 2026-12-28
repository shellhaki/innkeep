import "./styles.css"
import { GitHubLink, repository } from "./github"

export const metadata = { alternates: { canonical: "https://innkeep.tech/" } }

const templates = [
  [
    "n8n",
    "n8n.svg",
    "Workflows",
    "Connect your tools and run workflows on a schedule or from a webhook.",
    "Always awake",
  ],
  [
    "Uptime Kuma",
    "kuma.svg",
    "Monitoring",
    "Watch your sites and APIs around the clock and get alerts when they go down.",
    "Always awake",
  ],
  [
    "Memos",
    "memos.webp",
    "Private notes",
    "Capture notes and search your personal archive from any device.",
    "Sleeps when idle",
  ],
] as const

const questions = [
  [
    "Is self-hosting free?",
    <>
      Innkeep is free. You pay for the machine. New Boxd accounts get €5 in credits at signup and another €25 when you add a payment method. How long
      they last depends on your usage. Once spent, standard <a href="https://boxd.sh/pricing">Boxd rates</a>{" "}
      apply.
    </>,
  ],
  [
    "What is a composable machine?",
    "It’s a computer you can copy, pause or restore with its files and running state. Innkeep uses those Boxd features to give each app its own space and test changes away from the live app.",
  ],
  [
    "Can anyone open my apps?",
    "A new app starts private. It opens to others only after Innkeep proves that its admin account exists. Apps we have not tested yet stay open to you alone.",
  ],
  [
    "Can I start today?",
    "Sign in with your email, then connect Boxd or your own server. You choose when to create your first machine.",
  ],
  [
    "Can I use my own server?",
    <>
      Yes. Run one command on Ubuntu or Debian. It needs no open ports. AI agents and tested upgrades work only on
      Boxd for now. See <a href="https://docs.innkeep.tech/your-server">what it needs</a>.
    </>,
  ],
  [
    "Is Innkeep open source?",
    <>
      Yes, under the MIT License. Read the code, change it or run your own copy from{" "}
      <a href={repository}>GitHub</a>.
    </>,
  ],
] as const

function Arrow() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 13 13 3M4 3h9v9" />
    </svg>
  )
}

function Brand() {
  return (
    <a className="brand" href="#top">
      <img src="/innkeep.svg" width="124" height="32" alt="Innkeep" />
    </a>
  )
}

function Walkthrough() {
  return (
    <section id="how" className="walkthrough">
      <div className="chapter connect">
        <p className="label">01 / How it works</p>
        <h2>Bring a machine.</h2>
        <p>
          Sign in with your email. Create a machine on Boxd, or connect your own server with one command. Then add apps.
        </p>
        <a href="#templates">
          Try a template <span aria-hidden="true">↓</span>
        </a>
      </div>
      <div className="stage">
        <div className="console">
          {[8, 16, 24, 32, 40].map((depth) => (
            <div className="shell" key={depth} style={{ transform: `translateZ(-${depth}px)` }} />
          ))}
          <div className="fork" aria-hidden="true">
            <span>BOXD / 02</span>
            <div>Test copy</div>
          </div>
          <div className="panel">
            <div className="engraving">
              <img src="/innkeep.svg" alt="Innkeep" width="96" height="24" />
              <span>BOXD / 01</span>
            </div>
            <div className="display" aria-hidden="true">
              <div className="account">
                <img src="/boxd.svg" alt="" />
                Boxd connected
              </div>
              {templates.map(([name, icon]) => (
                <div className="installed" key={name}>
                  <img src={`/${icon}`} alt="" />
                  <span>
                    {name}
                    <small>Private machine</small>
                  </span>
                </div>
              ))}
            </div>
            <fieldset>
              <legend className="sr-only">Preview an app template</legend>
              {templates.map(([name, icon], i) => (
                <label key={name}>
                  <input
                    type="radio"
                    name="app"
                    defaultChecked={i === 0}
                    value={name}
                    aria-describedby={`info-${i}`}
                  />
                  <span>
                    <img src={`/${icon}`} alt="" />
                    {name}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grille" />
          </div>
        </div>
      </div>
      <div className="chapter select">
        <p className="label">02 / Templates</p>
        <h2 id="templates">Pick an app.</h2>
        <p>These are three of more than 100. Press a key on the machine to preview one.</p>
        <div className="selection" aria-live="polite">
          {templates.map(([name, , use, description, mode], i) => (
            <div key={name} id={`info-${i}`}>
              <h3>
                {name} <span>/ {use}</span>
              </h3>
              <p>{description}</p>
              <small>{mode}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="chapter upgrade">
        <p className="label">03 / Upgrades</p>
        <h2>Test on a copy.</h2>
        <p>
          On Boxd, Innkeep tries a new n8n, Uptime Kuma or Memos version on a temporary copy while your app keeps
          running. You approve the upgrade. If the health check fails, Innkeep restores the last checkpoint.
        </p>
      </div>
    </section>
  )
}

export default function Landing() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header id="top" className="wrap flex items-center justify-between">
        <Brand />
        <nav aria-label="Main">
          <a href="#how">How it works</a>
          <a href="#templates">Templates</a>
          <a href="#faq">FAQ</a>
          <a href="https://docs.innkeep.tech/">Docs</a>
        </nav>
        <div className="top-actions">
          <GitHubLink className="github" />
          <a href="/machines" className="button secondary">
            Dashboard <Arrow />
          </a>
        </div>
      </header>
      <main id="main">
        <section className="hero text-center">
          <div className="intro">
            <a className="powered" href="https://boxd.sh/">
              <img src="/boxd.svg" width="16" height="16" alt="" /> Powered by Boxd <Arrow />
            </a>
            <h1>
              Self-host apps and agents.
              <br />
              Skip the server setup.
            </h1>
            <p>
              Install over 100 self-hosted apps and 16 AI agents, including Claude Code.
              <br className="desktop" /> Run them on Boxd or on your own server.
            </p>
            <a className="button" href="/machines">
              Get started <Arrow />
            </a>
            <small>Free and open source · €5 free on Boxd</small>
          </div>
          <figure>
            <div className="light" />
            <div
              className="machine"
              role="img"
              aria-label="Three layers of an Innkeep machine, from app template to isolated compute and persistent storage"
            >
              <span />
              <span />
              <span />
            </div>
            <figcaption aria-hidden="true">
              <span>
                <b>App template</b>
              </span>
              <span>
                <b>Isolated compute</b>
              </span>
              <span>
                <b>Persistent storage</b>
              </span>
            </figcaption>
          </figure>
        </section>
        <div className="wrap">
          <Walkthrough />
          <section id="faq" className="split">
            <div>
              <p className="label">FAQ</p>
              <h2>Common questions</h2>
            </div>
            <div>
              {questions.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </section>
          <section className="start text-center" id="start">
            <div className="light" />
            <h2>Get up to €30 in Boxd credits.</h2>
            <p>
              New accounts get €5 at signup and €25 more with a payment method.
              <br />
              Already have Boxd or a server? <a href="/machines">Open the dashboard</a>.
            </p>
            <a className="button" href="https://boxd.sh/app?currency=eur">
              Create a Boxd account <Arrow />
            </a>
          </section>
        </div>
      </main>
      <footer className="wrap flex items-center justify-between">
        <Brand />
        <nav aria-label="Footer" className="links">
          <a href="https://docs.innkeep.tech/">Docs</a>
          <a href="https://docs.innkeep.tech/security">Security</a>
          <a href="https://boxd.sh/pricing">Boxd pricing</a>
          <a href={repository + "/blob/main/LICENSE"}>MIT license</a>
          <GitHubLink className="github" />
        </nav>
      </footer>
      <script type="module" src="/art/load.js" />
    </>
  )
}
