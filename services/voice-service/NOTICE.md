# What is ours and what is not

Ours: everything in `app/` and `tools/`, and how the parts work together. That covers the recording
checks, the read-today's-words check, choosing the starting voice, the sound processing around the
models, the labelled output, and the service itself.

Built on open models, which stay the work of their authors under their own licences:

| Part | Used for | Licence |
| --- | --- | --- |
| Kokoro-82M (hexgrad; ONNX by onnx-community) | Saying the words | Apache-2.0 |
| OpenVoice V2 (MyShell.ai, Copyright 2024) | Moving the sound towards the person | MIT |
| Whisper small (OpenAI; converted by SYSTRAN) | Checking that the lines were read | MIT |
| VoxCPM2 (OpenBMB), only with `VOICE_ENGINE=studio` | Speaking in the person's voice | Apache-2.0 |
| kokoro-onnx, onnxruntime, faster-whisper | Running the models | MIT |
| PyAV, soxr | Opening recordings, changing the sample rate | BSD-3-Clause, LGPL-2.1 |
| phonemizer and eSpeak NG, used by kokoro-onnx | Spelling words as sounds | GPL-3.0 |

GPL-3.0 has no effect on using the service over the internet. It does apply if this container is ever
given or sold to somebody else. Replace eSpeak NG before doing that, or ask a lawyer.

Looked at and left out because the published weights do not allow commercial use: OmniVoice, F5-TTS
and XTTS-v2.
