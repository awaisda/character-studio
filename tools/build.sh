#!/bin/sh
# One command: reference picture -> new character (reference.json, palette, fitted sliders, sheets, scores).
# usage: sh tools/build.sh <image> <id> "<Name>" [from=zara]
set -eu
[ $# -ge 3 ] || { echo 'usage: sh tools/build.sh <image> <id> "<Name>" [from=zara]' >&2; exit 1; }
img=$1; id=$2; name=$3; from=${4:-zara}
cd "$(dirname "$0")/.."
export CHAR=$id
node tools/newchar.mjs "$from" "$id" "$name"
python tools/newref.py "$img" "$id"
node tools/bodyscore.mjs >/dev/null
python tools/fit.py 200 --apply | tail -n 1 >/dev/null
node tools/sheets.mjs >/dev/null
python tools/shot_batch.py "characters/$id/model-sheet" 1 >/dev/null
node tools/bodyscore.mjs >/dev/null
body=$(python tools/score.py output/dev/bodyscore.html)
node tools/facereview.mjs >/dev/null
face=$(python tools/facereview.py | grep -E 'RESEMBLANCE|skipped' || true)
# one summary line: body overall + per-view mean, face items (or skipped)
python -c "import json,sys; r=json.loads(sys.argv[1]); print('SUMMARY $id body', r['overall'], {k: v['mean'] for k, v in r.items() if isinstance(v, dict)}, '| face', sys.argv[2])" "$body" "$face"
ls "characters/$id/model-sheet/"*.png
