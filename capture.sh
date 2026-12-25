#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"
: "${CAPTURE_URL:?Set CAPTURE_URL to the exact preview URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR to the evidence output directory}"

# The shared runtime owns the browser install/config; only screenshots go in CAPTURE_DIR.
timed() { /usr/bin/time -p "$@"; }
timed mkdir -p "$CAPTURE_DIR"
timed env CAPTURE_STRICT=1 CAPTURE_READY_SELECTOR='canvas#c' node "${RUNTIME_DIR:?}/scripts/default-capture.mjs"
