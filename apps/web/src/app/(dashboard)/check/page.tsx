// ============================================
// Maate Web — Check with the camera
// First the pack, then the hand to the mouth. The person has the last word.
// ============================================

'use client';

import { FinePrint, Page } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { useDay } from '@/hooks/use-day';
import { useVoice } from '@/hooks/use-voice';
import type { Dose, Camera as Saw } from '@/lib/boxes';
import { goesOn, judge, nextDue, Reading, readPack, Verdict, words } from '@/lib/pack';
import { handReader, HandReader, printReader, PrintReader } from '@/lib/readers';
import { hint, look, START, watch } from '@/lib/vision';
import { useAuthStore } from '@/store/use-auth-store';
import { Camera, Check } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

type Step = 'start' | 'pack' | 'mouth' | 'saving' | 'done';

/** Long enough to hear the answer and to say no */
const GO_ON_MS = 6000;
const NEXT_MS = 9000;

const SMALL = 200;
const WIDE = 1280;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The picture as the reader wants it: not too big, and turned if the pack is held sideways */
/** Degrees to try when a picture cannot be read: a slanted strip first, then sideways and upside down */
const TURNS = [0, -10, 10, 90, 180, 270];

function picture(video: HTMLVideoElement, degrees: number) {
  const scale = Math.min(1, WIDE / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * scale);
  const h = Math.round(video.videoHeight * scale);
  const c = document.createElement('canvas');
  [c.width, c.height] = degrees % 180 === 90 ? [h, w] : [w, h];
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((degrees * Math.PI) / 180);
  g.drawImage(video, -w / 2, -h / 2, w, h);
  return c;
}

const cameraProblem = (e: any) =>
  e?.name === 'NotAllowedError'
    ? 'The camera is blocked. Allow it for this site in your browser settings, then try again.'
    : e?.name === 'NotFoundError' || !navigator.mediaDevices
      ? 'I cannot find a camera on this device.'
      : 'The camera did not start. Close other apps that use it, then try again.';

export default function CheckPage() {
  const day = useDay();
  const profile = useAuthStore((s) => s.selectedProfileId);
  const { speak, hush, getReady } = useVoice(() => undefined);

  const [step, setStep] = useState<Step>('start');
  const [verdict, setVerdict] = useState<Verdict>({ kind: 'reading' });
  const [tip, setTip] = useState('');
  const [problem, setProblem] = useState('');
  const [round, setRound] = useState(0);
  const [saving, setSaving] = useState(false);
  /** The person stopped it from going on by itself */
  const [waiting, setWaiting] = useState(false);
  const [hand, setHand] = useState(false);
  const dose = useRef<Dose | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const latest = useRef(day);
  latest.current = day;

  const begin = useCallback(() => {
    getReady();
    setWaiting(false);
    dose.current = null;
    setProblem('');
    setVerdict({ kind: 'reading' });
    setStep('pack');
    setRound((r) => r + 1);
  }, [getReady]);
  const quit = useCallback(() => {
    hush();
    dose.current = null;
    setStep('start');
  }, [hush]);

  // Another person's list, or a phone put away: start over
  useEffect(() => quit(), [profile, quit]);
  useEffect(() => {
    const away = () => document.hidden && setStep((s) => (s === 'done' ? s : 'start'));
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);

  const result = words(verdict);
  const watching = (step === 'pack' && !result) || step === 'mouth';

  useEffect(() => {
    if (!watching) return;
    let on = true;
    let stream: MediaStream | null = null;
    let reader: PrintReader | HandReader | null = null;
    const pack = step === 'pack';
    setTip('Starting the camera');

    const readPacks = async (v: HTMLVideoElement, print: PrintReader) => {
      const small = document.createElement('canvas');
      const g = small.getContext('2d', { willReadFrequently: true })!;
      const readings: Reading[] = [];
      let grey: Uint8Array | null = null;
      let turn = 0;
      let blind = 0;
      let nameOnly = 0;
      while (on) {
        small.width = SMALL;
        small.height = Math.round((SMALL * v.videoHeight) / v.videoWidth);
        g.drawImage(v, 0, 0, small.width, small.height);
        const seen = look(g.getImageData(0, 0, small.width, small.height).data, SMALL, grey);
        grey = seen.grey;
        const wait = hint(seen);
        if (wait) {
          setTip(wait);
          await pause(250);
          continue;
        }
        setTip(
          nameOnly > 2
            ? 'I can read the name, but not the mg. Turn the strip a little, or show another part.'
            : blind > 3
              ? 'I cannot read it yet. Bring it closer, show the printed side, and tilt it away from the light.'
              : 'Reading. Keep it there.',
        );
        const { meds, boxes, now } = latest.current;
        const reading = readPack(await print.read(picture(v, TURNS[turn]!)), meds);
        if (!on) return;
        // Not readable this way, so turn it a little for the next look, then all the way
        if (!reading.clear && !reading.meds.length) {
          turn = (turn + 1) % TURNS.length;
          blind++;
        } else blind = 0;
        readings.push(reading);
        // Only what was in front of the camera just now
        const next = judge(readings.slice(-6), meds, boxes, now);
        if (next.kind !== 'reading') {
          setVerdict(next);
          return;
        }
        nameOnly = reading.meds.length ? nameOnly + 1 : 0;
      }
    };

    const watchMouth = async (v: HTMLVideoElement, hands: HandReader) => {
      let w = START;
      while (on) {
        const at = performance.now();
        w = watch(w, hands.see(v, at), at);
        if (w.times > 0) {
          setStep('saving');
          return;
        }
        setTip(
          w.state === 'noFace'
            ? 'I cannot see your face. Hold the phone in front of you.'
            : w.state === 'atMouth'
              ? 'I see your hand at your mouth.'
              : 'I can see you. Take the medicine with water.',
        );
        await pause(90);
      }
    };

    (async () => {
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: pack ? 'environment' : 'user',
            width: { ideal: pack ? 1920 : 640 },
            height: { ideal: pack ? 1080 : 480 },
          },
        });
        stream = opened;
        const v = video.current;
        if (!on || !v) return;
        v.srcObject = opened;
        await v.play();
        setTip('Getting ready. The first time takes a little longer.');
        if (pack) {
          const print = await printReader();
          reader = print;
          if (on) await readPacks(v, print);
        } else {
          const hands = await handReader();
          reader = hands;
          if (on) await watchMouth(v, hands);
        }
      } catch (e: any) {
        if (!on) return;
        setProblem(
          stream
            ? 'The camera check did not load. Check your internet and try again.'
            : cameraProblem(e),
        );
        setStep('start');
      } finally {
        stream?.getTracks().forEach((t) => t.stop());
        reader?.close();
      }
    })();
    return () => {
      on = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [watching, step, round]);

  useEffect(() => {
    const said = words(verdict);
    if (!said) return;
    if (verdict.kind === 'right') dose.current = verdict.dose;
    speak(`${said.title}. ${said.text}`);
  }, [verdict, speak]);
  const save = useCallback(async (saw: Saw) => {
    const d = dose.current;
    if (!d) return;
    setSaving(true);
    const ok = await latest.current.markMedicine(d.med, [d.time], true, true, saw);
    setSaving(false);
    // Not saved: back to the pack's answer, where "I took it" can be tapped again
    setWaiting(!ok);
    setHand(ok && saw === 'hand');
    setStep(ok ? 'done' : 'pack');
  }, []);
  useEffect(() => {
    if (step === 'saving') save('hand');
  }, [step, save]);

  const takeBack = async () => {
    const d = dose.current;
    if (!d) return;
    hush();
    setWaiting(true);
    if (await day.markMedicine(d.med, [d.time], false)) setStep('mouth');
  };

  const nextName = nextDue(day.boxes, day.now)?.med.medicineName;
  useEffect(() => {
    if (step !== 'done') return;
    speak(
      `${hand ? 'I saw your hand at your mouth, so ' : ''}${dose.current?.med.medicineName} is marked as taken. ` +
        (nextName ? `Next, show me ${nextName}.` : 'That was the last one for now.'),
    );
  }, [step, hand, nextName, speak]);

  // It goes on by itself: the pack, then the face, then the next pack
  const onItsOwn =
    !waiting && ((step === 'pack' && goesOn(verdict)) || (step === 'done' && !!nextName));
  useEffect(() => {
    if (!onItsOwn) return;
    const t = setTimeout(
      () => (step === 'pack' ? setStep('mouth') : begin()),
      step === 'pack' ? GO_ON_MS : NEXT_MS,
    );
    return () => clearTimeout(t);
  }, [onItsOwn, step, begin]);

  const open = day.boxes.flatMap((b) => b.doses).filter((d) => !d.taken).length;

  return (
    <Page
      title="Check with the camera"
      lede={
        watching ? undefined : 'Show me the strip before you take it. I compare it with your list.'
      }
      back={{ href: '/reminders', label: 'The week' }}
    >
      <div className="mt-6 max-w-[640px]">
        {watching && (
          <>
            <p className="h3 min-h-[3.2em]" aria-live="polite">
              {tip}
            </p>
            {step === 'pack' && (
              <p className="small mt-1">The side with the name, the mg and the expiry date.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-3">
              {step === 'mouth' && (
                <Button onClick={() => save('pack')} disabled={saving}>
                  I took it
                </Button>
              )}
              <Button variant="outline" onClick={quit}>
                Stop
              </Button>
            </div>
            <video
              ref={video}
              playsInline
              muted
              aria-label="What the camera sees"
              className={`mt-5 h-[44vh] w-full rounded-[28px] bg-chip object-contain ${step === 'mouth' ? '-scale-x-100' : ''}`}
            />
          </>
        )}

        {step === 'start' && (
          <>
            {problem && (
              <p className="sticky-note mb-6" role="alert">
                {problem}
              </p>
            )}
            {day.loading ? null : day.failed ? (
              <Button onClick={day.refresh}>Try again</Button>
            ) : !day.meds.length ? (
              <>
                <p>There is nothing to compare with yet. Add your medicines first.</p>
                <Button asChild className="mt-5">
                  <Link href="/reminders?add=1">Add a medicine</Link>
                </Button>
              </>
            ) : (
              <>
                <ol className="list-decimal space-y-2 pl-6">
                  <li>Show the printed back of the strip. I compare it with your list.</li>
                  <li>If it is right, the front camera opens by itself. Take the medicine.</li>
                  <li>I see your hand at your mouth, mark the dose and ask for the next one.</li>
                </ol>
                <p className="mt-5">
                  {open
                    ? `${open} ${open === 1 ? 'dose is' : 'doses are'} still open today.`
                    : 'Everything for today is taken.'}
                </p>
                <Button className="mt-5" onClick={begin}>
                  <Camera size={19} aria-hidden="true" />
                  Start the camera
                </Button>
              </>
            )}
          </>
        )}

        {step === 'pack' && result && (
          <div role="status">
            <span className={`tag ${result.ok ? 'good' : 'bad'}`}>
              {result.ok ? 'Approved: it matches your list' : 'Stop and look'}
            </span>
            <h2 className="h2 mt-4">{result.title}</h2>
            <p className="mt-3">{result.text}</p>
            {onItsOwn && <p className="mt-3">The front camera opens by itself in a moment.</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              {result.ok && (
                <Button
                  onClick={() => {
                    hush();
                    setStep('mouth');
                  }}
                >
                  Now watch me take it
                </Button>
              )}
              {onItsOwn && (
                <Button variant="ghost" onClick={() => setWaiting(true)}>
                  Wait
                </Button>
              )}
              {result.ok && (
                <Button variant="outline" onClick={() => save('pack')} disabled={saving}>
                  I took it
                </Button>
              )}
              <Button variant={result.ok ? 'ghost' : 'default'} onClick={begin}>
                Check another
              </Button>
            </div>
          </div>
        )}

        {step === 'saving' && <p className="h3">One moment…</p>}

        {step === 'done' && (
          <div role="status">
            <h2 className="h2 flex items-center gap-2">
              <Check aria-hidden="true" />
              Marked as taken
            </h2>
            <p className="mt-3">
              {dose.current?.med.medicineName}, {dose.current?.time}.{' '}
              {hand &&
                'I saw your hand at your mouth. I cannot see it go down, so tell me if you did not swallow it.'}
            </p>
            {nextName && <p className="h3 mt-4">Next: {nextName}</p>}
            {onItsOwn && <p className="small mt-1">The camera opens by itself in a moment.</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              {nextName ? (
                <Button onClick={begin}>Show the next one</Button>
              ) : (
                <Button asChild>
                  <Link href="/dashboard">Back to today</Link>
                </Button>
              )}
              <Button variant="outline" onClick={takeBack}>
                I did not swallow it
              </Button>
              {onItsOwn && (
                <Button variant="ghost" onClick={() => setWaiting(true)}>
                  Wait
                </Button>
              )}
            </div>
          </div>
        )}

        <FinePrint>
          The pictures stay on this phone and are not saved. The camera can misread a pack. If
          something looks wrong to you, trust yourself and ask your pharmacist.
        </FinePrint>
      </div>
    </Page>
  );
}
