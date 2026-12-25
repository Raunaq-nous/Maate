# ============================================
# MAATE Voice Service — your own voice, on our own server
# ============================================

import base64
import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.config import settings
from app.engines import open_engine, sentences
from app.sound import RATE, BadRecording, decode, trim, wav
from app.statement import Listener, was_read

logger = logging.getLogger(__name__)
# One voice at a time: two at once would each take twice as long
turn = threading.Lock()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.engine = await run_in_threadpool(open_engine, settings)
    app.state.listener = Listener(f"{settings.VOICE_MODELS}/whisper")
    yield


app = FastAPI(title="Maate Voice Service", version="0.1.0", lifespan=lifespan)


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "voice-service", "engine": app.state.engine.name}


@app.post("/api/v1/voice/learn")
def learn(
    file: UploadFile = File(...),
    statement: str = Form(..., max_length=600),
    words: str = Form(..., max_length=200),
    language: str = Form("en", pattern="^(en|hi)$"),
):
    """Recording → voice print. The recording is dropped as soon as this returns."""
    try:
        sound = trim(decode(file.file.read()))
        with turn:
            heard = app.state.listener.write_down(sound, RATE, language)
            if not was_read(heard, statement, words.split(",")):
                raise BadRecording("That did not match the lines on the screen. Read them out loud and try again.")
            profile = app.state.engine.learn(sound)
    except BadRecording as e:
        raise HTTPException(422, str(e)) from None
    return {"engine": app.state.engine.name, "profile": base64.b64encode(profile).decode()}


class Say(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    engine: str
    profile: str


@app.post("/api/v1/voice/say")
def say(body: Say):
    if body.engine != app.state.engine.name:
        raise HTTPException(409, "This voice was made for another engine. Record it again.")
    if not sentences(body.text):
        raise HTTPException(422, "There is nothing to read out.")
    try:
        with turn:
            sound, rate = app.state.engine.say(body.text, base64.b64decode(body.profile, validate=True))
    except ValueError:
        logger.exception("Could not speak")  # never the text: it is about somebody's health
        raise HTTPException(422, "That could not be read out.") from None
    return Response(wav(sound, rate), media_type="audio/wav")
