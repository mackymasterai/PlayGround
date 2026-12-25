#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
export PROJECT_DIR PORT OPENCODE_WEB_DIR

timed() { /usr/bin/time -p "$@"; }

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "Invalid PORT: $PORT" >&2; exit 1; }
[[ -f package.json && -f index.html ]] || { echo "Expected package.json and index.html in $PROJECT_DIR" >&2; exit 1; }

timed mkdir -p "$OPENCODE_WEB_DIR"
if [[ ! -d node_modules || ( -f package-lock.json && package-lock.json -nt node_modules/.package-lock.json ) ]]; then
  if [[ -f package-lock.json ]]; then
    timed npm ci --no-audit --no-fund
  else
    timed npm install --no-audit --no-fund
  fi
fi

if [[ ! -f dist/index.html || index.html -nt dist/index.html || package.json -nt dist/index.html ]]; then
  timed npm run build:web
fi
[[ -f dist/index.html ]] || { echo 'Build did not create dist/index.html.' >&2; exit 1; }

timed env PROJECT_DIR="$PROJECT_DIR" OPENCODE_WEB_DIR="$OPENCODE_WEB_DIR" node -e 'const fs=require("node:fs"),path=require("node:path");const project=path.resolve(process.env.PROJECT_DIR),directory=path.resolve(project,"dist");if(!directory.startsWith(project+path.sep))throw Error("Static output must remain inside project directory");fs.mkdirSync(process.env.OPENCODE_WEB_DIR,{recursive:true});fs.writeFileSync(path.join(process.env.OPENCODE_WEB_DIR,"deployment-output.json"),JSON.stringify({project,directory}));'

timed node "$PROJECT_DIR/serve-static.mjs"
