#!/bin/bash
# Refocus 1.6: measure Arbor on the real-document set. Free: no AI, no key.
#
#   eval/real_set/measure.sh ~/arbor-real-set            the half open to look at
#   eval/real_set/measure.sh ~/arbor-real-set held-back  the held-back half: at gates only
#   eval/real_set/measure.sh ~/arbor-real-set all
#
# Runs the same reading as the free test set (eval/arbor_messy/run.sh --no-ai),
# scores it against expected/cases.json (built by answers.mjs) and writes, in
# <folder>/results/: <half>-<date>.json (what Arbor read), -scores.md (the full
# scores, per format included) and -baseline.md (the five numbers of 1.6).
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="${1:?Usage: eval/real_set/measure.sh <folder> [open|held-back|all]}"
dir="${dir/#\~/$HOME}"; dir="$(cd "$dir" && pwd)"
half="${2:-open}"
[ -f "$dir/expected/cases.json" ] || { echo "No answers yet: run node eval/real_set/answers.mjs $dir first." >&2; exit 2; }
case "$half" in
  open) want=false ;;
  held-back) want=true ;;
  all) want=any ;;
  *) echo "The half is open, held-back or all, not $half." >&2; exit 2 ;;
esac
only="$(node -e '
  const [file, want] = process.argv.slice(1)
  const cases = JSON.parse(require("fs").readFileSync(file, "utf8")).cases
  console.log(cases.filter(c => want === "any" || String(Boolean(c.heldBack)) === want).map(c => c.id).join(","))' \
  "$dir/expected/cases.json" "$want")"
[ -n "$only" ] || { echo "No answered documents in the $half half yet." >&2; exit 2; }
stamp="$(date +%Y-%m-%d)"
name="$half-$stamp"
mkdir -p "$dir/results"
label="the $half half"; [ "$half" = all ] && label="every document"
echo "Reading $label: documents $only"
SET_DIR="$dir" RESULTS_DIR="$dir/results" ONLY="$only" OUT="$name.json" eval/arbor_messy/run.sh --no-ai > "$dir/results/$name.log" 2>&1 \
  || { echo "The reading failed; see $dir/results/$name.log" >&2; exit 1; }
SET_DIR="$dir" RESULTS_DIR="$dir/results" SCORES_OUT="$dir/results/$name-scores.md" SUMMARY_OUT="$dir/results/$name-summary.json" \
  python3 eval/arbor_messy/score.py "$name.json" > /dev/null
node --no-warnings eval/real_set/baseline.mjs "$dir/results/$name.json" "$dir/results/$name-summary.json" | tee "$dir/results/$name-baseline.md"
echo
echo "Full scores: $dir/results/$name-scores.md"
