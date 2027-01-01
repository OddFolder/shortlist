#!/bin/zsh -l
set -eu
cd "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS"
export PORT=4317
url=http://127.0.0.1:4317
ready(){ [[ "$(curl -fsS --max-time 2 "$url/api/health" 2>/dev/null)" == Shortlist ]] }
if ready; then
  open "$url"
  exit 0
fi
[[ -d node_modules ]] || npm ci
[[ -f dist/index.html ]] || npm run build
node server.js &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for n in {1..80}; do
  if ready; then
    open "$url"
    echo "Shortlist is running. Keep this window open. Press Control-C to stop."
    wait "$server"
    exit 0
  fi
  sleep .2
done
echo "Shortlist could not start on port 4317."
exit 1
