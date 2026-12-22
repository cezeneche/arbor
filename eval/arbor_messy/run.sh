#!/bin/bash
# Runs the messy-data audit against the real pipeline. Reads only
# ANTHROPIC_API_KEY from .env, never the database URL.
#   eval/arbor_messy/run.sh            all cases
#   ONLY=06,24 OUT=repeat.json eval/arbor_messy/run.sh
#   eval/arbor_messy/run.sh --no-ai    nothing paid: no key, AI switched off
set -u
cd "$(dirname "$0")/../.."
if [ "${1:-}" = "--no-ai" ]; then
  export ANTHROPIC_API_KEY="" AI_CALLS=off OUT="${OUT:-no-ai.json}"
else
  export AI_CALLS=on
fi
[ "$AI_CALLS" = "on" ] && export ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:-$(grep -hE '^ANTHROPIC_API_KEY=' .env .env.local 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"'"'"'')}"
export OUT="${OUT:-run.json}"
# SET_DIR / RESULTS_DIR (refocus 1.5): read a set kept outside the repository.
RESULTS_DIR="${RESULTS_DIR:-${SET_DIR:-$PWD/eval/arbor_messy}/results}"; mkdir -p "$RESULTS_DIR"; export RESULTS_DIR
export USAGE_FILE="$RESULTS_DIR/${OUT%.json}.usage.jsonl"
export PROXY_PORT=8787 ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export DATABASE_URL=postgresql://none:none@127.0.0.1:1/none AUDIT_CHAIN_SECRET=messy-audit-only-secret-not-real-0001 TZ=UTC
LOGS="$(mktemp -d)"
node eval/arbor_messy/usage-proxy.mjs > "$LOGS/proxy.log" 2>&1 & P1=$!
# Nucleos runs only while CBAM is switched on (refocus 2.3). With it off, Arbor
# reads customs declarations and invoices itself and nothing may reach Nucleos:
# its address is one that refuses every connection.
CBAM_ON=no; case ",${ARBOR_FEATURES_ON:-}," in *,cbam,*) CBAM_ON=yes;; esac
if [ "$CBAM_ON" = yes ]; then
(cd nucleos && DATABASE_URL="sqlite:///$LOGS/n.db" JWT_SECRET=test-jwt-secret-for-testing-only-32b JWT_ISSUER=scope3-agentic JWT_AUDIENCE=scope3-clients AUDIT_SIGNING_KEY=boundary-check-audit-signing-key-distinct FIELD_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= AUTH_DEV_TOKEN_ENDPOINT=true exec .venv/bin/python -m uvicorn main:app --app-dir api --host 127.0.0.1 --port 8931 --log-level warning) > "$LOGS/nucleos.log" 2>&1 & P2=$!
else
  P2=""
fi
(cd brain && BRAIN_INTERNAL_TOKEN=messy-audit exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8933 --log-level warning) > "$LOGS/brain.log" 2>&1 & P3=$!
trap 'kill $P1 $P2 $P3 2>/dev/null' EXIT
for i in $(seq 1 90); do { [ "$CBAM_ON" = no ] || curl -sf -o /dev/null http://127.0.0.1:8931/health; } && curl -sf -o /dev/null http://127.0.0.1:8933/health && break; sleep 1; done
export BRAIN_URL=http://127.0.0.1:8933 BRAIN_INTERNAL_TOKEN=messy-audit
if [ "$CBAM_ON" = yes ]; then
  export NUCLEOS_URL=http://127.0.0.1:8931
  export NUCLEOS_INTERNAL_TOKEN="$(curl -s -X POST $NUCLEOS_URL/api/auth/token -H 'content-type: application/json' -d '{"sub":"messy","tenant_id":"messy","scopes":["cbam:read","cbam:write"]}' | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.access_token??j.token')"
else
  export NUCLEOS_URL=http://127.0.0.1:1 NUCLEOS_INTERNAL_TOKEN=unused
fi
NODE_OPTIONS=--experimental-vm-modules npx jest --config eval/arbor_messy/jest.config.ts pipeline 2>&1 | tail -60
STATUS=${PIPESTATUS[0]}
echo "logs: $LOGS"; tail -3 "$LOGS/brain.log" ${P2:+"$LOGS/nucleos.log"}
# CI (refocus to-do 1.4) relies on a failed run failing the script.
exit "$STATUS"
