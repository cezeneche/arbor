# arbor

arbor turns difficult source data (messy documents, faded scans and photos,
spreadsheets, unstructured text and legacy exports) into structured records,
each traceable to the original. arbor reads what it can and says plainly what it
cannot; a person confirms; each value is stored with its source, a trust tier
(Verified, Declared or Estimated) and an HMAC-chained audit entry, and can be
exported, shared or read through the API.

The work is run from [`docs/refocus-todo.md`](docs/refocus-todo.md): phases,
gates, and what is parked or archived. CBAM, handled by the Nucleos engine in
`nucleos/`, is switched off; its code stays in the repository unchanged.

## Layout

| Path | What it is |
|---|---|
| `src/` | The Next.js app (App Router), TypeScript, Prisma, Postgres |
| `prisma/` | Schema and migrations |
| `nucleos/` | The CBAM engine (FastAPI, Python). Switched off: see [docs/archive/README.md](docs/archive/README.md) |
| `brain/` | Stateless maths service (calibration, fusion, organisation matching, physical checks) — Python |
| `contract/` | The arbor–Nucleos contract; TypeScript is generated from it |
| `eval/` | The free test set of messy documents (`eval/arbor_messy/`) and the proofs behind the supported-formats list |
| `scripts/` | Backups (`scripts/backup/`), CI checks (`scripts/ci/`), the formats proof (`scripts/formats/`) |
| `docs/` | The PRD, the master to-do, the API, deployment, runbooks, security (WISP, risk register, incident response) |

## Running it

```sh
npm ci
cp .env.example .env        # fill in the values
npm run dev
```

## Checking it

```sh
npx tsc --noEmit && npx eslint src && npx jest     # arbor
DATABASE_URL=postgresql://… npx jest -c jest.db.config.ts   # arbor against a real Postgres
eval/arbor_messy/run.sh --no-ai                     # the free test set (no AI, no key)
npm run python:setup                                # once: creates nucleos/.venv
npm run test:python                                 # Nucleos (set TEST_DATABASE_URL for Postgres — see nucleos/scripts/create_test_db.sh)
npm run contract:check && npm run verify:boundary   # arbor–Nucleos contract and HTTP boundary
```

CI runs all of these on every pull request.

## Deploying

Migrations are applied as a separate, deliberate step before the deploy that
needs them — never by the build. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
The Nucleos rollout and its open items are in
[docs/INTEGRATION-ROLLOUT.md](docs/INTEGRATION-ROLLOUT.md).

## Rules

`CLAUDE.md` holds the architecture rules (three layers, trust tiers, design
system) and the deployment gate.
