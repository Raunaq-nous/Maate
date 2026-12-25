"""Did the person read today's lines? It stops somebody from using a recording of another person."""
import re
import unicodedata
from difflib import SequenceMatcher


def plain(text: str) -> str:
    text = unicodedata.normalize("NFKC", text.lower()).replace("़", "")
    # Hindi vowel signs are marks, not letters, so \w alone would drop them
    return re.sub(r"[^\w\s\u0900-\u0963]", " ", text)


def was_read(heard: str, statement: str, words: list[str]) -> bool:
    heard_plain, wanted = plain(heard), plain(statement)
    alike = SequenceMatcher(None, "".join(heard_plain.split()), "".join(wanted.split()), autojunk=False).ratio()
    spoken = heard_plain.split()
    hits = sum(
        any(SequenceMatcher(None, plain(w).strip(), s).ratio() >= 0.7 for s in spoken) for w in words
    )
    # Speech to text slips on a word now and then, so one of today's words may be missing
    return alike >= 0.6 and hits >= len(words) - 1


class Listener:
    """Whisper, on our own server. It is loaded for a check and let go after, to free the memory."""

    def __init__(self, folder: str):
        self.folder = folder

    def write_down(self, sound, rate: int, language: str) -> str:
        import soxr
        from faster_whisper import WhisperModel

        model = WhisperModel(self.folder, device="cpu", compute_type="int8")
        heard, _ = model.transcribe(soxr.resample(sound, rate, 16000), language=language, beam_size=1)
        return "".join(part.text for part in heard)
