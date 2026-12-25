"""Sound in and out: decode a phone recording, check it, write a labelled WAV."""
import io

import av
import numpy as np
import soundfile

RATE = 22050
MIN_SECONDS, MAX_SECONDS = 6, 60


class BadRecording(ValueError):
    """The message is shown to the person who recorded it"""


def decode(content: bytes) -> np.ndarray:
    """Any phone format (WebM, MP4, WAV) → one channel at 22 kHz"""
    try:
        with av.open(io.BytesIO(content)) as box:
            to_mono = av.AudioResampler(format="flt", layout="mono", rate=RATE)
            parts, length = [], 0
            for frame in box.decode(audio=0):
                for piece in to_mono.resample(frame):
                    parts.append(piece.to_ndarray()[0])
                    length += parts[-1].size
                if length > RATE * MAX_SECONDS:
                    raise BadRecording("That recording is too long. Read only the lines on the screen.")
            parts += [p.to_ndarray()[0] for p in to_mono.resample(None)]
    except (av.FFmpegError, IndexError, ValueError) as e:
        if isinstance(e, BadRecording):
            raise
        raise BadRecording("I could not open that recording. Please record it again.") from e
    return np.concatenate(parts).astype(np.float32) if parts else np.zeros(0, np.float32)


def trim(sound: np.ndarray) -> np.ndarray:
    """Drop the quiet before and after the voice, and bring it to a steady level"""
    hop = RATE // 50
    frames = sound[: sound.size // hop * hop].reshape(-1, hop)
    level = np.sqrt((frames**2).mean(1)) if frames.size else np.zeros(1)
    peak = float(np.percentile(level, 95))
    if peak < 0.005:
        raise BadRecording("I could not hear you. Hold the phone closer and try again.")
    loud = np.flatnonzero(level > peak * 0.1)
    if (level > peak * 0.1).sum() * hop < RATE * MIN_SECONDS * 0.7:
        raise BadRecording("That was too short. Read all the lines, at your normal speed.")
    if (np.abs(sound) > 0.99).mean() > 0.01:
        raise BadRecording("That was too loud and came out broken up. Hold the phone further away.")
    sound = sound[max(0, loud[0] - 5) * hop : (loud[-1] + 6) * hop]
    return sound / max(np.abs(sound).max(), 1e-6) * 0.9


def wav(sound: np.ndarray, rate: int) -> bytes:
    """A WAV file that says inside it that a computer made it"""
    out = io.BytesIO()
    pcm = (np.clip(sound, -1, 1) * 32767).astype(np.int16)
    with soundfile.SoundFile(out, "w", rate, 1, "PCM_16", format="WAV") as f:
        f.comment = "AI-generated voice, made by Maate"
        f.software = "Maate"
        f.write(pcm)
    return out.getvalue()
