# Voice service

Reads answers to a person in a copy of their own voice, on our own server. No outside company is involved.

1. The person reads lines with three random words. The recording is checked for length, noise and those words.
2. It becomes a "voice print" and is dropped. The API stores the print encrypted.
3. To speak, the API sends text and the print. The service answers with a WAV that is labelled as AI-made.

| `VOICE_ENGINE` | Needs | Speed measured | Likeness* |
| --- | --- | --- | --- |
| `light` (default) | 4 CPU cores, 2.5 GB memory | 0.7 s of work for 1 s of speech | 0.66 to 0.84 |
| `studio` | A graphics card with about 8 GB | 10 s for 1 s on 4 CPU cores; its authors report 0.3 s on an RTX 4090 | 0.78 to 0.92 |

\* Speaker similarity by Resemblyzer, three test speakers, one of them synthetic. Hindi scores lower than English when the recording is English. Different people score 0.55 to 0.75, and 1.0 is the same clip.

Changing the engine makes old prints unusable, and people are asked to record again.

```bash
python tools/fetch_models.py <OpenVoice checkout> models   # needs torch, onnx and librosa, once
VOICE_MODELS=models uvicorn app.main:app --port 8003
python -m pytest tests                                               # needs no models
```
