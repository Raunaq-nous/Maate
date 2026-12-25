// ============================================
// Maate Web — Your own voice
// Read three lines, and Maate reads to you in your voice
// ============================================

'use client';

import { Choices, Empty, FinePrint, Page } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useVoice } from '@/hooks/use-voice';
import {
  deleteVoice,
  makeVoice,
  newLines,
  voiceStatus,
  type Language,
  type VoiceStatus,
} from '@/lib/own-voice';
import { useEffect, useRef, useState } from 'react';

const LONGEST = 50;
const SAMPLE = 'Hello. This is an AI copy of your voice. From now on, I read your answers to you.';
const why = (e: any, otherwise: string) => {
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m[0] : m) || otherwise;
};

export default function OwnVoicePage() {
  const [status, setStatus] = useState<VoiceStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(false);

  useEffect(() => {
    voiceStatus()
      .then(setStatus)
      .catch(() => setFailed(true));
  }, []);

  const has = status?.hasVoice;
  return (
    <Page
      title={has ? 'Your voice reads to you' : 'Hear it in your own voice'}
      lede={
        has
          ? 'Maate reads its answers in an AI copy of your voice.'
          : 'Read a few lines out loud. After that, Maate reads your answers to you in your voice.'
      }
      back={{ href: '/chat', label: 'Ask' }}
    >
      <div className="mt-10 max-w-[820px]">
        {failed ? (
          <Empty title="I could not check your voice">Check your connection and open this page again.</Empty>
        ) : !status ? (
          <RowsSkeleton n={3} />
        ) : !status.available ? (
          <Empty title="Not available yet">
            Your own voice is not set up on this server. Answers are read out in your phone’s voice.
          </Empty>
        ) : has && !again ? (
          <Made
            // A new voice needs a fresh player
            key={status.madeAt}
            status={status}
            onAgain={() => setAgain(true)}
            onDeleted={setStatus}
          />
        ) : (
          <Record
            onMade={(s) => {
              setStatus(s);
              setAgain(false);
            }}
          />
        )}
        {status?.available && (
          <FinePrint>
            It sounds like you, but not exactly. The words on the screen are always right. If a
            number sounds different, trust the screen.
          </FinePrint>
        )}
      </div>
    </Page>
  );
}

function Made({
  status,
  onAgain,
  onDeleted,
}: {
  status: VoiceStatus;
  onAgain: () => void;
  onDeleted: (s: VoiceStatus) => void;
}) {
  const voice = useVoice(() => undefined);
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState('');

  return (
    <>
      <p className="small">
        Made on{' '}
        {new Date(status.madeAt!).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.
        Only you can hear it.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          disabled={!voice.own}
          onClick={() => {
            voice.getReady();
            voice.speak(SAMPLE);
          }}
        >
          Hear it
        </Button>
        <Button variant="outline" onClick={onAgain}>
          Record again
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            if (!sure) return setSure(true);
            voice.hush();
            deleteVoice()
              .then(onDeleted)
              .catch((e) => setProblem(why(e, 'I could not delete it. Please try again.')));
          }}
        >
          {sure ? 'Yes, delete my voice' : 'Delete my voice'}
        </Button>
      </div>
      <p role="alert" className="mt-4 text-primary">
        {problem}
      </p>
    </>
  );
}

function Record({ onMade }: { onMade: (s: VoiceStatus) => void }) {
  const [language, setLanguage] = useState<Language>('en');
  const [lines, setLines] = useState<{ text: string; ticket: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [step, setStep] = useState<'ready' | 'recording' | 'making'>('ready');
  const [problem, setProblem] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);

  const load = (l: Language) =>
    newLines(l)
      .then(setLines)
      .catch((e) => setProblem(why(e, 'I could not get the lines. Check your connection.')));

  useEffect(() => {
    setLines(null);
    load(language);
  }, [language]);

  useEffect(
    () => () => {
      const r = recorder.current;
      if (!r) return;
      // Leaving the page: turn the microphone off and send nothing
      r.onstop = null;
      r.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const start = async () => {
    setProblem('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    } catch {
      return setProblem('The microphone is blocked. Allow it in your browser settings.');
    }
    const parts: Blob[] = [];
    const r = new MediaRecorder(stream);
    const limit = setTimeout(() => r.state === 'recording' && r.stop(), LONGEST * 1000);
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      setStep('making');
      try {
        onMade(await makeVoice(new Blob(parts, { type: r.mimeType }), lines!.ticket));
      } catch (e) {
        setProblem(why(e, 'That did not work. Please try again.'));
        setStep('ready');
        load(language);
      }
    };
    recorder.current = r;
    r.start();
    setStep('recording');
  };

  return (
    <>
      <Choices
        label="Language"
        options={[
          { id: 'en', label: 'English' },
          { id: 'hi', label: 'हिन्दी' },
        ]}
        value={language}
        onChange={(l) => step === 'ready' && setLanguage(l)}
      />
      <blockquote
        lang={language}
        aria-label="Read this out loud"
        aria-busy={!lines}
        className="sticky-note mt-6 min-h-[190px] text-[clamp(22px,2.6vw,32px)] leading-snug tracking-[-0.03em]"
      >
        {lines?.text ?? 'One moment…'}
      </blockquote>
      <label className="mt-6 flex cursor-pointer items-start gap-4">
        <input
          type="checkbox"
          className="mt-1 h-6 w-6 flex-none accent-primary"
          checked={agreed}
          disabled={step !== 'ready'}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        <span>
          This is my own voice, and Maate may make an AI copy of it to read to me. The recording is
          deleted as soon as the copy is made. The copy stays encrypted on Maate’s own server until I
          delete it.
        </span>
      </label>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        {step === 'recording' ? (
          <Button onClick={() => recorder.current?.stop()}>I have read it all</Button>
        ) : (
          <Button disabled={!agreed || !lines || step === 'making'} onClick={start}>
            {step === 'making' ? 'Making your voice…' : 'Start recording'}
          </Button>
        )}
        <p role="status">
          {step === 'recording'
            ? 'Recording. Read the lines at your normal speed.'
            : step === 'making'
              ? 'This takes a few seconds.'
              : ''}
        </p>
      </div>
      <p role="alert" className="mt-4 text-primary">
        {problem}
      </p>
    </>
  );
}
