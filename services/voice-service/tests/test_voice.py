"""The voice service without its models: sound checks, the reading check and the two routes."""
import base64
import io

import av
import numpy as np
import pytest
import soundfile
from fastapi.testclient import TestClient

from app import main
from app.engines import pitch, sentences, spectrum
from app.sound import RATE, BadRecording, decode, trim, wav
from app.statement import was_read

EN = "This is my own voice. Maate may copy it to read my health notes to me. Today's words are mango, river, window."
HI = "यह मेरी अपनी आवाज़ है। माते इसकी नकल बनाकर मुझे मेरी सेहत की बातें सुना सकता है। आज के शब्द हैं आम, नदी, खिड़की।"


def hum(seconds: float, hz: float = 120, level: float = 0.3) -> np.ndarray:
    t = np.arange(int(RATE * seconds)) / RATE
    return (level * sum(np.sin(2 * np.pi * hz * n * t) / n for n in (1, 2, 3))).astype(np.float32)


def packed(sound: np.ndarray, box: str, codec: str) -> bytes:
    out = io.BytesIO()
    with av.open(out, "w", format=box) as f:
        stream = f.add_stream(codec, rate=48000, layout="mono")
        frame = av.AudioFrame.from_ndarray(sound[None], format="flt", layout="mono")
        frame.rate = RATE
        for packet in stream.encode(frame):
            f.mux(packet)
        for packet in stream.encode(None):
            f.mux(packet)
    return out.getvalue()


@pytest.mark.parametrize("box,codec", [("webm", "libopus"), ("mp4", "aac")])
def test_opens_what_phones_record(box, codec):
    sound = decode(packed(hum(3), box, codec))
    assert abs(sound.size / RATE - 3) < 0.1
    assert abs(pitch(sound) - 120) < 4


@pytest.mark.parametrize("content", [b"", b"not a sound", b"\x00" * 5000])
def test_a_file_that_is_not_sound(content):
    with pytest.raises(BadRecording):
        decode(content)


def test_an_endless_recording_is_stopped():
    with pytest.raises(BadRecording, match="too long"):
        decode(wav(hum(70), RATE))


@pytest.mark.parametrize(
    "sound,message",
    [
        (np.zeros(RATE * 10, np.float32), "could not hear"),
        (hum(2), "too short"),
        (np.concatenate([hum(2), np.zeros(RATE * 20, np.float32)]), "too short"),
        (np.clip(hum(10, level=5), -1, 1), "too loud"),
    ],
)
def test_bad_recordings_say_what_to_do(sound, message):
    with pytest.raises(BadRecording, match=message):
        trim(sound)


def test_trim_drops_the_quiet_ends():
    quiet = np.zeros(RATE * 3, np.float32)
    assert abs(trim(np.concatenate([quiet, hum(10), quiet])).size / RATE - 10) < 0.4


def test_the_reading_check():
    en, hi = ["mango", "river", "window"], ["आम", "नदी", "खिड़की"]
    assert was_read("This is my own voice. Mate may copy it to read my health notes to me. "
                    "Today's words are mango, river, window", EN, en)
    assert was_read("यह मेरी अपनी आवाज है माते इसकी नकल बनाकर मुझे मेरी सेहत की बाते सुना सकता है आज के शब्द है आम नदी खिडकी", HI, hi)
    # The right lines from another day
    assert not was_read(EN.replace("mango, river, window", "pillow, garden, candle"), EN, en)
    # Somebody else's speech, with today's words added
    assert not was_read("Friends, thank you all for coming to the launch. Mango river window", EN, en)
    assert not was_read("", EN, en)


def test_sentences():
    assert sentences("Your sugar is 7.2 today. Drink water!\nआपकी शुगर ठीक है। बहुत बढ़िया") == [
        "Your sugar is 7.2 today.", "Drink water!", "आपकी शुगर ठीक है।", "बहुत बढ़िया"]
    assert sentences(" … - ") == []


def test_spectrum_shape():
    assert spectrum(hum(1)).shape == (1, 513, RATE // 256)


class FakeEngine:
    name = "light"

    def learn(self, sound):
        return b"print"

    def say(self, text, profile):
        assert profile == b"print"
        return hum(1), RATE


class FakeListener:
    heard = EN

    def write_down(self, sound, rate, language):
        return self.heard


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "open_engine", lambda _: FakeEngine())
    monkeypatch.setattr(main, "Listener", lambda _: FakeListener())
    with TestClient(main.app) as c:
        yield c


def learn(client, sound=None, words="mango,river,window"):
    return client.post("/api/v1/voice/learn", data={"statement": EN, "words": words},
                       files={"file": ("me.wav", wav(hum(10) if sound is None else sound, RATE))})


def test_learn_then_say(client):
    made = learn(client).json()
    assert made == {"engine": "light", "profile": base64.b64encode(b"print").decode()}
    said = client.post("/api/v1/voice/say", json={"text": "Drink water.", **made})
    assert said.headers["content-type"] == "audio/wav"
    # The file itself says a computer made it
    with soundfile.SoundFile(io.BytesIO(said.content)) as f:
        assert "AI-generated" in f.comment


def test_learn_refuses(client):
    assert learn(client, words="pillow,garden,candle").status_code == 422
    assert "too short" in learn(client, hum(1)).json()["detail"]


def test_say_refuses(client):
    ask = {"text": "Hello.", "engine": "light", "profile": "cHJpbnQ="}
    assert client.post("/api/v1/voice/say", json={**ask, "engine": "studio"}).status_code == 409
    assert client.post("/api/v1/voice/say", json={**ask, "text": "…"}).status_code == 422
    assert client.post("/api/v1/voice/say", json={**ask, "text": "a" * 601}).status_code == 422
    assert client.post("/api/v1/voice/say", json={**ask, "profile": "!"}).status_code == 422
