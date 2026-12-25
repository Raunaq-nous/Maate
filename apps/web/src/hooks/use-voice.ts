// ============================================
// Maate — Talk and listen
// The browser's own speech tools. Nothing to install.
// ============================================

'use client';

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

  useEffect(() => {
    const w = window as any;
    setCanListen(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recognizer.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const listen = useCallback(() => {
    if (recognizer.current) {
      recognizer.current.stop();
      return;
    }
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) return;
    window.speechSynthesis?.cancel();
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
  }, []);

  const speak = useCallback((text: string) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken(text));
    u.lang = 'en-IN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }, []);

  const hush = useCallback(() => window.speechSynthesis?.cancel(), []);
  return { canListen, listening, problem, listen, speak, hush };
}
