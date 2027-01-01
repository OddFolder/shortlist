#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
test -x .data/voice/whisper-cli && test -f .data/voice/base.en.bin || npm run setup-voice
out="$PWD/.data/desktop"
bundle="$out/Shortlist.app"
res="$bundle/Contents/Resources"
app="$res/app"
mkdir -p "$app/.data/voice" "$bundle/Contents/MacOS" "$out/Shortlist.iconset"
swiftc -parse-as-library mac/Shortlist.swift -framework WebKit -framework AppKit -o "$bundle/Contents/MacOS/Shortlist"
swift mac/icon.swift "$out/Shortlist.iconset"
iconutil -c icns "$out/Shortlist.iconset" -o "$res/Shortlist.icns"
cp mac/Info.plist "$bundle/Contents/"
if lipo -info "$(command -v node)" | grep -q 'fat file'; then
  lipo -thin "$(uname -m)" "$(command -v node)" -output "$res/node"
else
  cp "$(command -v node)" "$res/node"
fi
cp .data/voice/{whisper-cli,base.en.bin} "$app/.data/voice/"
cp package*.json codex-auth.js server.js actions.js draft.js interview.js mailbox.js messages.js voice.js portal.js apple-mail.jxa "$app/"
rsync -a --delete dist/ "$app/dist/"
rsync -a --delete --exclude=.cache --exclude=.vite --exclude=.bin node_modules/ "$app/node_modules/"
codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
echo "$bundle"
