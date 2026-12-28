# Contributing to Innkeep

Thank you for helping. Good first contributions are testing an app marked Untested, fixing a template, improving the docs and reporting bugs.

## Set up

You need [Bun](https://bun.sh) 1.5, Node.js 24 or newer, and Postgres on `localhost:5432` with permission to create databases.

```sh
git clone https://github.com/shellhaki/innkeep.git
cd innkeep
make setup
bun run dev:web
```

Open `http://localhost:3000/machines`. The dashboard uses sample data, so you need no keys or accounts.

Run every check before you open a pull request:

```sh
make check
```

It checks types and lint, runs the tests against a temporary database and builds everything. It never creates a real machine or spends credit.

## Add or test an app

Each app is one folder in `templates/`. Follow [Add a service](docs/templates.md). In short:

1. Copy a similar folder and pin exact image versions with their digests.
2. Run `bun run apps/api/catalog.mts` to rebuild the catalog.
3. Run `make templates APP=your-app` to test it on local Docker.

A new app starts as Untested, and only its owner can open it. To make it public, prove that its admin account is safe before anyone else can reach the page.

Agents live in `agents/`. See [Agents](docs/agents.md) and test one with `make agents APP=codex`.

Dokploy and Coolify take over the Docker they run on. Test them only on a throwaway machine.

## Change the code

Read [AGENTS.md](AGENTS.md) first. It holds the rules for people and coding agents. The most important ones:

- Never log or return a key, token or secret.
- Every query on user data filters by user. Every new route needs a test that another user is refused.
- Never build a machine command from user input.
- Memory numbers must be measured. Write `null` if they are not.
- Open an issue before you add a dependency or start a large change.

[DESIGN.md](DESIGN.md) covers the look of the site and dashboard.

## Open a pull request

- Keep it to one topic.
- Say what changed, why, and how you tested it. Say what you could not test.
- Add a screenshot for visual changes, on a wide and a narrow screen.
- Write commit messages as plain instructions, such as "Add Paperless-ngx".

By contributing, you agree that your work is under the [MIT License](LICENSE). Follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems [privately](SECURITY.md).
