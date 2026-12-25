#!/bin/sh
# Downloads the speech models (about 1 GB) into voice/models. Whisper turbo is MIT, Kokoro is Apache 2.0, Silero VAD is MIT.
set -e
cd "$(dirname "$0")"; mkdir -p models; cd models
R=https://github.com/k2-fsa/sherpa-onnx/releases/download
[ -d sherpa-onnx-whisper-turbo ] || curl -fSL "$R/asr-models/sherpa-onnx-whisper-turbo.tar.bz2" | tar xj
[ -d kokoro-multi-lang-v1_0 ] || curl -fSL "$R/tts-models/kokoro-multi-lang-v1_0.tar.bz2" | tar xj
[ -f silero_vad.onnx ] || curl -fSLo silero_vad.onnx "$R/asr-models/silero_vad.onnx"
ls
