const templates = [
  [
    "n8n",
    "n8n.svg",
    "flow",
    "Connect your tools and run workflows on a schedule or from a webhook.",
    "Always awake",
  ],
  [
    "Uptime Kuma",
    "kuma.svg",
    "signal",
    "Watch your sites and APIs around the clock and get alerts when they go down.",
    "Always awake",
  ],
  [
    "Memos",
    "memos.webp",
    "pages",
    "Capture notes and search your personal archive from any device.",
    "Sleeps when idle",
  ],
] as const

const steps = [
  [
    "Connect your Boxd account",
    "Boxd provides the composable machines. You keep ownership of the account and pay Boxd directly for usage.",
  ],
  [
    "Choose an app template",
    "Innkeep sets up the app on its own isolated machine. Sign in through Boxd to open its private URL.",
  ],
  [
    "Try upgrades on a copy",
    "Innkeep tests each upgrade on a temporary copy. You decide when to apply it. If the health check fails, Innkeep restores the previous checkpoint.",
  ],
] as const

const questions = [
  [
    "Is self-hosting free?",
    <>
      New Boxd accounts get €5 in credits at signup and another €25 when you add a payment method. How
      long they last depends on your usage. Once spent, standard{" "}
      <a href="https://boxd.sh/pricing">Boxd rates</a> apply.
    </>,
  ],
  [
    "What is a composable machine?",
    "It’s a computer you can copy, pause or restore with its files and running state. Innkeep uses those Boxd features to give each app its own space and test changes away from the live app.",
  ],
  [
    "Can anyone open my apps?",
    "New services start private. Boxd checks your identity before you reach the app, including its first setup screen.",
  ],
  [
    "Can I start today?",
    "You can create a Boxd account and claim your starter credits today. The Innkeep dashboard is still in development. Signing up with Boxd won’t deploy an app automatically.",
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

function Scene({ name }: { name: string }) {
  const width = name === "stack" || name === "orb" ? 720 : 400
  return (
    <div className="scene" aria-hidden="true">
      <img src={`/${name}.webp`} width={width} height="400" alt="" loading="lazy" />
      <canvas data-scene={name} width={width} height="400" />
    </div>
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
        </nav>
        <a href="#start" className="button secondary">
          Get started <Arrow />
        </a>
      </header>
      <main id="main">
        <section className="hero text-center">
          <div className="intro">
            <a className="powered" href="https://boxd.sh/">
              <img src="/boxd.svg" width="16" height="16" alt="" /> Powered by Boxd <Arrow />
            </a>
            <h1>
              Self-host your apps.
              <br />
              Skip the server setup.
            </h1>
            <p>
              Innkeep sets up, monitors, and upgrades your apps.
              <br className="desktop" /> Each runs on its own private Boxd machine.
            </p>
            <a className="button" href="#start">
              Self-host for free <Arrow />
            </a>
            <small>€5 free on Boxd · €25 more with a payment method</small>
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
          <section id="how" className="split">
            <div>
              <p className="label">How it works</p>
              <h2>
                One app.
                <br />
                One private machine.
              </h2>
              <Scene name="stack" />
            </div>
            <ol>
              {steps.map(([title, text]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </section>
          <section id="templates">
            <p className="label">Templates</p>
            <h2>What will you host?</h2>
            <div className="cards">
              {templates.map(([name, icon, scene, description, mode]) => (
                <article key={name}>
                  <img src={`/${icon}`} alt="" width="44" height="44" loading="lazy" />
                  <Scene name={scene} />
                  <h3>{name}</h3>
                  <p>{description}</p>
                  <small>{mode}</small>
                </article>
              ))}
            </div>
          </section>
          <section id="faq" className="split">
            <div>
              <p className="label">FAQ</p>
              <h2>Common questions</h2>
              <Scene name="orb" />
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
              Innkeep’s dashboard is coming soon.
            </p>
            <a className="button" href="https://boxd.sh/app?currency=eur">
              Create a Boxd account <Arrow />
            </a>
          </section>
        </div>
      </main>
      <footer className="wrap flex items-center justify-between">
        <Brand />
        <a href="https://boxd.sh/pricing">
          Boxd pricing <Arrow />
        </a>
      </footer>
      <script type="module" src="/art/load.js" />
    </>
  )
}
