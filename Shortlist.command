#!/bin/zsh -l
set -e
cd "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS"
url="http://127.0.0.1:4317"
if curl -fsS "$url" 2>/dev/null | grep -q '<title>Shortlist'; then
  open "$url"
  exit 0
fi
[[ -d node_modules ]] || npm ci
npm run build
node server.js &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
for n in {1..50}; do
  if curl -fsS "$url" 2>/dev/null | grep -q '<title>Shortlist'; then
    open "$url"
    break
  fi
  sleep .2
done
wait $server
