// ============================================
// Maate — Talk and listen
// Listens with the browser's own speech tools. Reads aloud in the person's own voice
// if they made one, and in the phone's voice if not.
// ============================================

'use client';

import { pieces, sayInOwnVoice, voiceStatus, type VoiceStatus } from '@/lib/own-voice';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Text that sounds right when it is read out */
export const spoken = (text: string) =>
  text
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/[*_#`>]+/g, '')
    .replace(/^\s*[-•]\s*/gm, '')
    .replace(/(\d)\/(\d)/g, '$1 over $2')
    .replace(/mg\/dL/gi, 'milligrams')
    .replace(/kcal/gi, 'calories')
    .trim();

export function useVoice(onHeard: (text: string) => void) {
  const [canListen, setCanListen] = useState(false);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState('');
  const recognizer = useRef<any>(null);
  const heard = useRef(onHeard);
  heard.current = onHeard;

  const [own, setOwn] = useState<VoiceStatus | null>(null);
  const player = useRef<AudioContext | null>(null);
  const playing = useRef<AudioBufferSourceNode | null>(null);
  /** Goes up whenever the talking has to stop, so an older answer knows it is over */
  const turn = useRef(0);

  useEffect(() => {
    voiceStatus()
      .then(setOwn)
      .catch(() => undefined);
  }, []);

  /** Phones only play sound that starts from a tap. Call this in the tap, before the answer is there. */
  const getReady = useCallback(() => {
    if (!own?.hasVoice) return;
    player.current ??= new AudioContext();
    player.current.resume().catch(() => undefined);
  }, [own]);

  const hush = useCallback(() => {
    turn.current++;
    playing.current?.stop();
    playing.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    const w = window as any;
    setCanListen(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recognizer.current?.abort();
      hush();
      player.current?.close().catch(() => undefined);
      player.current = null;
    };
  }, [hush]);

  const listen = useCallback(() => {
    if (recognizer.current) {
      recognizer.current.stop();
      return;
    }
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) return;
    hush();
    getReady();
    setProblem('');
    const r = new Recognition();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.onresult = (e: any) => {
      const text = e.results[0]?.[0]?.transcript?.trim();
      if (text) heard.current(text);
    };
    r.onerror = (e: any) =>
      setProblem(
        e.error === 'not-allowed'
          ? 'The microphone is blocked. Allow it in your browser settings.'
          : e.error === 'aborted'
            ? ''
            : 'I did not hear that. Try again, or type it.',
      );
    r.onend = () => {
      recognizer.current = null;
      setListening(false);
    };
    recognizer.current = r;
    setListening(true);
    r.start();
  }, [getReady, hush]);

  const speakBuiltIn = useCallback((text: string) => {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = /[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }, []);

  const speak = useCallback(
    async (raw: string) => {
      hush();
      const mine = turn.current;
      const text = spoken(raw);
      const context = player.current;
      if (!own?.hasVoice || !context) return speakBuiltIn(text);

      const parts = pieces(text);
      const make = (i: number) =>
        i < parts.length
          ? sayInOwnVoice(parts[i]!)
              .then((sound) => context.decodeAudioData(sound))
              .catch(() => null)
          : null;
      let next = make(0);
      for (let i = 0; i < parts.length; i++) {
        const sound = await next;
        if (turn.current !== mine) return;
        // The phone's voice takes over from here, so nobody misses the rest
        if (!sound) return speakBuiltIn(parts.slice(i).join(' '));
        next = make(i + 1);
        await new Promise<void>((done) => {
          const source = context.createBufferSource();
          source.buffer = sound;
          source.connect(context.destination);
          source.onended = () => done();
          playing.current = source;
          source.start();
        });
        if (turn.current !== mine) return;
      }
    },
    [hush, own, speakBuiltIn],
  );

  return { canListen, listening, problem, listen, speak, hush, getReady, own };
}
