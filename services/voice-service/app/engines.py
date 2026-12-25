"""Two ways to speak in somebody's voice. Both turn a recording into a "print" and never keep the recording.

light   A small ready-made voice says the words, then our own voice changer moves it towards the person.
        Runs faster than real time on an ordinary server. It sounds like them, not exactly them.
studio  VoxCPM2 speaks straight from the print. Much closer, and needs a graphics card.
"""
import io
import re
from pathlib import Path

import numpy as np

from app.sound import RATE

HINDI = re.compile(r"[\u0900-\u097F]")
FFT, HOP = 1024, 256
# The ready-made voice to start from. Indian voices for English too: they end up closer to our users.
LOW, HIGH = "hm_omega", "hf_alpha"
# A little slower than normal, so numbers are easy to catch
SPEED = 0.9


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?।])\s+|\n+", text) if re.search(r"\w", s)]


def spectrum(sound: np.ndarray) -> np.ndarray:
    """The picture of the sound that the voice changer was trained on"""
    pad = (FFT - HOP) // 2
    padded = np.pad(sound, pad, mode="reflect")
    frames = np.lib.stride_tricks.sliding_window_view(padded, FFT)[::HOP]
    window = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(FFT) / FFT)
    power = np.abs(np.fft.rfft(frames * window, axis=1)) ** 2
    return np.sqrt(power + 1e-6).T[None].astype(np.float32)


def pitch(sound: np.ndarray) -> float:
    """The middle pitch of a voice in Hz, from the strongest repeat in each loud slice"""
    size, found = 1024, []
    slices = sound[: sound.size // size * size].reshape(-1, size)
    energy = (slices**2).mean(1)
    for part in slices[energy > np.median(energy)]:
        part = part - part.mean()
        repeat = np.fft.irfft(np.abs(np.fft.rfft(part, size * 2)) ** 2)[:size]
        shortest, longest = RATE // 400, RATE // 65
        lag = shortest + int(repeat[shortest:longest].argmax())
        if repeat[lag] > 0.4 * repeat[0]:
            found.append(RATE / lag)
    return float(np.median(found)) if found else 0.0


class Light:
    name = "light"

    def __init__(self, models: str, threads: int):
        import onnxruntime as ort
        from kokoro_onnx import Kokoro

        folder = Path(models)
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        load = lambda f: ort.InferenceSession(str(folder / f), options, providers=["CPUExecutionProvider"])
        self.voice = Kokoro.from_session(load("kokoro.onnx"), str(folder / "voices.npz"))
        self.voiceprint, self.change = load("voiceprint.onnx"), load("change.onnx")

    def _print(self, sound: np.ndarray) -> np.ndarray:
        return self.voiceprint.run(None, {"spec": spectrum(sound)})[0]

    def learn(self, sound: np.ndarray) -> bytes:
        start = 0.0 if pitch(sound) < 165 else 1.0
        return np.append(self._print(sound).ravel(), start).astype("<f4").tobytes()

    def say(self, text: str, profile: bytes) -> tuple[np.ndarray, int]:
        import soxr

        numbers = np.frombuffer(profile, "<f4")
        if numbers.size != 257:
            raise ValueError("not a light voice print")
        target, start = numbers[:256].reshape(1, 256, 1), HIGH if numbers[256] else LOW
        out = []
        for part in sentences(text):
            hindi = bool(HINDI.search(part))
            sound, rate = self.voice.create(part, voice=start, speed=SPEED, lang="hi" if hindi else "en-us")
            sound = soxr.resample(sound.astype(np.float32), rate, RATE)
            # A short quiet lead-in, or the first sound of a number gets swallowed
            sound = np.pad(sound, (RATE // 8, max(RATE // 8, RATE // 2 - sound.size)))
            changed = self.change.run(None, {"spec": spectrum(sound), "source": self._print(sound), "target": target})
            out += [changed[0].ravel(), np.zeros(RATE // 10, np.float32)]
        return np.concatenate(out), RATE


class Studio:
    name = "studio"

    def __init__(self, model: str):
        from voxcpm import VoxCPM

        self.model = VoxCPM(model, enable_denoiser=False, optimize=False).tts_model

    def learn(self, sound: np.ndarray) -> bytes:
        import os
        import tempfile

        import soundfile

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
            soundfile.write(f, sound[: RATE * 15], RATE, format="WAV")
        try:
            features = self.model.build_prompt_cache(reference_wav_path=f.name)["ref_audio_feat"]
        finally:
            os.unlink(f.name)
        out = io.BytesIO()
        np.save(out, features.float().cpu().numpy().astype("<f2"), allow_pickle=False)
        return out.getvalue()

    def say(self, text: str, profile: bytes) -> tuple[np.ndarray, int]:
        import torch

        features = torch.from_numpy(np.load(io.BytesIO(profile), allow_pickle=False).astype(np.float32))
        made = self.model._generate_with_prompt_cache(
            target_text=" ".join(sentences(text)),
            prompt_cache={"ref_audio_feat": features, "mode": "reference"},
            inference_timesteps=10,
            cfg_value=2.0,
            streaming=False,
        )
        sound, _, _ = next(made)
        made.close()
        return sound.squeeze(0).float().cpu().numpy(), self.model.sample_rate


def open_engine(settings):
    if settings.VOICE_ENGINE == "studio":
        return Studio(settings.STUDIO_MODEL)
    return Light(settings.VOICE_MODELS, settings.VOICE_THREADS)
