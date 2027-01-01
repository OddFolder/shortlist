#!/bin/bash
set -eu
cd "$(dirname "$0")"
dir="${SHORTLIST_VOICE_DIR:-.data/voice}"
mkdir -p "$dir"
cd "$dir"
if [ ! -x whisper-cli ]; then
  if ! command -v cmake >/dev/null; then
    python3 -m venv buildenv
    buildenv/bin/pip install 'cmake==3.31.6'
    export PATH="$PWD/buildenv/bin:$PATH"
  fi
  if [ ! -d src ]; then
    git clone --depth 1 --branch v1.8.2 https://github.com/ggml-org/whisper.cpp.git src
  fi
  test "$(git -C src rev-parse HEAD)" = 4979e04f5dcaccb36057e059bbaed8a2f5288315
  cmake -S src -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_METAL=OFF -DWHISPER_BUILD_TESTS=OFF
  cmake --build build --target whisper-cli -j 4
  cp build/bin/whisper-cli .
fi
if [ ! -f base.en.bin ]; then
  curl -fLsS --retry 2 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin -o model.part
  mv model.part base.en.bin
fi
echo 'a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002  base.en.bin' | shasum -a 256 -c -
