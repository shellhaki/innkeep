SHELL := /bin/sh
WRANGLER := ./node_modules/.bin/wrangler
ENVI ?= envi
DEV := $(ENVI) run --env default --

.PHONY: help setup connect check test build dry-run migrate deploy deploy-api deploy-dashboard verify reseal

help:
	@printf '%s\n' 'make setup             Install locked dependencies' 'make connect           Link Envi to innkeep / default' 'make check             Typecheck, lint, disposable Postgres suite, builds and dry runs' 'make templates         Test the catalog in local Docker (APP=kind for one)' 'make migrate           Apply pending migrations to Envi default' 'make reseal            Move saved Boxd keys to the active post-quantum key' 'make deploy            Check, migrate and deploy development API and dashboard' 'make deploy-api        Deploy only the private development API' 'make deploy-dashboard  Deploy only the public development gateway and site' 'make verify            Check the development deployment'

setup:
	bun install --frozen-lockfile

connect:
	$(ENVI) init --project innkeep --env default

test:
	bun run collector:build
	@set -eu; db=innkeep_test_$$$$; \
	createdb -h localhost -p 5432 "$$db"; \
	trap 'dropdb -h localhost -p 5432 "$$db"' EXIT; \
	export DATABASE_URL="postgresql://localhost:5432/$$db"; \
	export INNKEEP_TEST_DATABASE_URL="$$DATABASE_URL"; \
	bun run db:migrate; bun run db:migrate; bun run test --maxWorkers=3

build:
	bun run build

dry-run: build
	node apps/api/deploy-dev.mjs --dry-run
	$(WRANGLER) deploy --dry-run --config apps/api/gateway.jsonc

check:
	bun run apps/api/catalog.mts --check
	bun run typecheck
	bun run lint
	$(MAKE) test
	$(MAKE) dry-run

migrate:
	$(DEV) bun run db:migrate

reseal:
	$(DEV) bun apps/api/reseal.ts

deploy-api:
	bun run collector:build
	$(DEV) node apps/api/deploy-dev.mjs --deploy

deploy-dashboard:
	bun run --cwd apps/web build
	$(WRANGLER) deploy --config apps/api/gateway.jsonc

deploy:
	$(MAKE) check
	$(MAKE) migrate
	$(MAKE) deploy-api
	$(MAKE) deploy-dashboard
	$(MAKE) verify

verify:
	node apps/api/verify-dev.mjs

.PHONY: templates
templates:
	bun run apps/api/catalog.mts --check
	bun run scripts/templates.mts "$(APP)"

.PHONY: agents
agents:
	bun run apps/api/catalog.mts --check
	bun run scripts/agents.mts "$(APP)"
