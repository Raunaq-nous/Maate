// ============================================
// Maate Web — Ask the papers
// A question, an answer, and the page it came from
// ============================================

'use client';

import { FinePrint, Page } from '@/components/kitchen/kit';
import { RightNow } from '@/components/kitchen/right-now';
import { Button } from '@/components/ui/button';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useVoice } from '@/hooks/use-voice';
import apiClient from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import { ArrowUp, Mic, Paperclip, Square, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

interface Message {
  id: string;
  role: 'user' | 'ai';
  content: string;
  timestamp: string;
  citations?: { id: string; title: string; url?: string }[];
  links?: { title: string; url: string }[];
  canUndo?: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
}

const HELLO =
  'Tell me what you ate, drank or measured, and I write it down. Ask me what is next, what your medicines are, or what your papers say.';

const suggestions = [
  'I had 2 rotis and dal',
  'My sugar is 130 fasting',
  'I drank a glass of water',
  'What should I do now?',
  'What are my medicines today?',
  'What is my HbA1c?',
  'Explain my last lab report',
];

const generateUUID = () => {
  if (typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export default function AIChatInterface() {
  const selectedProfileId = useAuthStore((state) => state.selectedProfileId);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [aloud, setAloud] = useState(false);
  const spokenTo = useRef(false);
  const voice = useVoice((text) => {
    spokenTo.current = true;
    handleSend(text);
  });
  useEffect(() => setAloud(localStorage.getItem('maate-aloud') === '1'), []);

  const [hasChatConsent, setHasChatConsent] = useState(true);
  const [grantingConsent, setGrantingConsent] = useState(false);

  useEffect(() => {
    const checkConsent = async () => {
      try {
        const res = await apiClient.get('/consents/status?purpose=AI_CHAT');
        if (res.data && res.data.isGranted !== undefined) {
          setHasChatConsent(res.data.isGranted);
        }
      } catch (err) {
        console.error('Failed to check chat consent:', err);
      }
    };
    checkConsent();
  }, []);

  const handleGrantConsent = async () => {
    try {
      setGrantingConsent(true);
      await apiClient.post('/consents', { purpose: 'AI_CHAT' });
      setHasChatConsent(true);
    } catch (err) {
      console.error('Failed to grant chat consent:', err);
    } finally {
      setGrantingConsent(false);
    }
  };

  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      const res = await apiClient.get('/chat/sessions');
      const fetchedSessions = res.data || [];
      setSessions(fetchedSessions);

      if (fetchedSessions.length > 0) {
        // Load the most recent session
        const latestSession = fetchedSessions[0];
        setCurrentSessionId(latestSession.id);
        await loadHistory(latestSession.id);
      } else {
        // No session found, initialize a blank session
        startNewSession();
      }
    } catch (error) {
      console.error('Failed to load chat sessions:', error);
      startNewSession();
    } finally {
      setLoadingSessions(false);
    }
  };

  // Reload sessions and history when patient context changes
  useEffect(() => {
    if (selectedProfileId) {
      loadSessions();
    }
  }, [selectedProfileId]);

  const loadHistory = async (sessionId: string, quiet = false) => {
    try {
      setLoadingHistory(!quiet);
      const res = await apiClient.get(`/chat/sessions/${sessionId}/history`);
      const rawMessages = res.data || [];

      const mappedMessages: Message[] = rawMessages.map((m: any) => {
        const timestamp = new Date(m.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        let citations: Message['citations'] = undefined;
        let links: Message['links'];
        let canUndo = false;
        if (m.metadata) {
          const meta = typeof m.metadata === 'string' ? JSON.parse(m.metadata) : m.metadata;
          links = meta.links;
          canUndo = !!meta.undo?.length;
          if (meta.sources && Array.isArray(meta.sources)) {
            citations = meta.sources.map((s: any) => ({
              id: s.id || s.documentId || 'source',
              title: s.title || s.name || 'Attached Report',
              url: s.fileUrl || s.url,
            }));
          }
        }

        return {
          id: m.id,
          role: m.role === 'USER' ? 'user' : 'ai',
          content: m.content,
          timestamp,
          citations,
          links,
          canUndo,
        };
      });

      if (mappedMessages.length > 0) {
        setMessages(mappedMessages);
      } else {
        // Show default intro if history is empty
        setMessages([
          {
            id: 'initial',
            role: 'ai',
            content: HELLO,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
      throw error;
    } finally {
      setLoadingHistory(false);
    }
  };

  const startNewSession = () => {
    const newId = generateUUID();
    setCurrentSessionId(newId);
    setMessages([
      {
        id: 'initial',
        role: 'ai',
        content: HELLO,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleSelectSession = async (sessionId: string) => {
    setCurrentSessionId(sessionId);
    await loadHistory(sessionId).catch(() => undefined);
  };

  const handleSend = async (text = input) => {
    if (!text.trim() || !currentSessionId || isTyping) return;

    if (aloud || spokenTo.current) voice.getReady();
    const userText = text;
    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const res = await apiClient.post('/chat/message', {
        sessionId: currentSessionId,
        message: userText,
      });
      // Somebody who speaks to it gets a spoken answer
      if (aloud || spokenTo.current) voice.speak(res.data.answer);
      spokenTo.current = false;

      // The history carries the sources, so read the answer from there
      await loadHistory(currentSessionId, true);

      // Refresh the sidebar sessions list to show correct titles and timestamps
      const sessionsRes = await apiClient.get('/chat/sessions');
      setSessions(sessionsRes.data || []);
    } catch (error: any) {
      console.error('Failed to send message:', error);
      const needsConsent = error.response?.status === 403;
      if (needsConsent) setHasChatConsent(false);

      const errorMsg: Message = {
        id: (Date.now() + 2).toString(),
        role: 'ai',
        content: needsConsent
          ? 'I need your permission before I use AI to answer that. Writing down food, water, sugar and medicines works without it.'
          : 'I could not send that, so nothing is saved. Check your connection and try again.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const started = messages.some((m) => m.role === 'user');
  const undoable = messages.filter((m) => m.canUndo).at(-1)?.id;

  return (
    <Page
      title="Tell me, or ask me"
      lede="Your medicines, papers, food, sugar and water, in one place."
    >
      <div className="mt-10 grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[1fr_300px]">
        <div className="flex min-w-0 flex-col">
          {/* ─── Conversation ───────────────────── */}
          <div
            role="log"
            aria-live="polite"
            aria-label="Conversation history"
            aria-busy={isTyping}
            className="order-2 mt-8 space-y-12"
          >
            {isTyping && (
              <p className="animate-pulse text-[clamp(26px,2.9vw,42px)] tracking-[-0.055em] text-soft">
                One moment…
              </p>
            )}
            {loadingHistory ? (
              <RowsSkeleton label="Loading message history" />
            ) : (
              turns(messages).map((turn) => (
                <article key={turn.id}>
                  {turn.question && (
                    <p className="flex items-baseline justify-between gap-4 border-t border-line pt-5 text-soft">
                      <span className="h3">{turn.question.content}</span>
                      <span className="small flex-none">{turn.question.timestamp}</span>
                    </p>
                  )}
                  {turn.answers.map((m) => (
                    <div key={m.id} className="mt-4">
                      <p
                        className={cn(
                          'max-w-[26em] whitespace-pre-line',
                          m.id === 'initial' || m.content.length > 260
                            ? 'text-[21px] leading-snug tracking-[-0.03em]'
                            : 'text-[clamp(26px,2.9vw,42px)] leading-[1.12] tracking-[-0.055em]',
                        )}
                      >
                        {m.content}
                      </p>
                      {(!!m.links?.length || m.canUndo) && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {m.links?.map((l) =>
                            l.url.startsWith('/') ? (
                              <Link
                                key={l.url}
                                className="choice inline-flex items-center"
                                href={l.url}
                              >
                                {l.title}
                              </Link>
                            ) : (
                              <a
                                key={l.url}
                                className="choice inline-flex items-center"
                                href={l.url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {l.title}
                              </a>
                            ),
                          )}
                          {m.canUndo && m.id === undoable && (
                            <button
                              type="button"
                              className="choice"
                              disabled={isTyping}
                              onClick={() => handleSend('undo')}
                            >
                              Undo
                            </button>
                          )}
                        </div>
                      )}
                      {!!m.citations?.length && (
                        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2" aria-label="Sources">
                          {m.citations.map((c, i) => (
                            <li key={i} className="flex items-center gap-2.5 text-soft">
                              <span
                                aria-hidden="true"
                                className="h-5 w-4 flex-none bg-[#ffe08a] shadow-[inset_0_0_0_2px_#a8361a]"
                              />
                              {c.url ? (
                                <a
                                  href={c.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="link"
                                >
                                  {c.title}
                                </a>
                              ) : (
                                c.title
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </article>
              ))
            )}
          </div>

          {/* ─── The question ───────────────────── */}
          <div className="order-1">
            {!started && (
              <RightNow
                said={messages.length}
                onRead={(text) => {
                  voice.getReady();
                  voice.speak(text);
                }}
                onSay={(text) => {
                  // A line that ends in a space waits for the number or the food
                  if (!text.endsWith(' ')) return void handleSend(text);
                  setInput(text);
                  inputRef.current?.focus();
                }}
              />
            )}
            <form
              className="relative"
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={voice.listening ? 'Listening…' : 'Tell me or ask me'}
                aria-label="Tell or ask Maate"
                className="field !min-h-[76px] !rounded-[38px] !pl-7 !pr-[164px] !text-[clamp(18px,2vw,27px)] !tracking-[-0.04em]"
              />
              <span className="absolute inset-y-0 right-3 flex items-center gap-1">
                <Link
                  href="/reports/upload"
                  className="icon-btn"
                  aria-label="Attach medical record or image"
                >
                  <Paperclip size={21} aria-hidden="true" />
                </Link>
                {voice.canListen && (
                  <button
                    type="button"
                    className={cn('icon-btn', voice.listening && 'animate-pulse text-primary')}
                    aria-label={voice.listening ? 'Stop listening' : 'Speak'}
                    aria-pressed={voice.listening}
                    disabled={isTyping}
                    onClick={voice.listen}
                  >
                    {voice.listening ? <Square size={21} /> : <Mic size={23} />}
                  </button>
                )}
                <Button
                  type="submit"
                  size="icon"
                  className="!min-h-[52px] !w-[52px]"
                  disabled={!input.trim() || isTyping}
                  aria-label="Send"
                >
                  <ArrowUp size={23} aria-hidden="true" />
                </Button>
              </span>
            </form>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6">
              <p className="small" role="status">
                {voice.problem ||
                  (voice.canListen
                    ? 'When you speak, your browser may send the sound to Google or Apple to turn it into text.'
                    : 'Speaking does not work in this browser. Try Chrome or Safari.')}
              </p>
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center gap-2 text-soft hover:text-ink"
                aria-pressed={aloud}
                onClick={() => {
                  if (aloud) voice.hush();
                  else voice.getReady();
                  localStorage.setItem('maate-aloud', aloud ? '0' : '1');
                  setAloud(!aloud);
                }}
              >
                {aloud ? <Volume2 size={19} /> : <VolumeX size={19} />}
                {aloud ? 'Reads answers aloud' : 'Read answers aloud'}
              </button>
              {voice.own?.available && (
                <Link href="/voice" className="link inline-flex min-h-[44px] items-center">
                  {voice.own.hasVoice
                    ? 'An AI copy of your voice reads to you'
                    : 'Hear answers in your own voice'}
                </Link>
              )}
            </div>
            {!hasChatConsent && (
              <div className="sticky-note mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
                <div className="flex-1 basis-80">
                  <h2 className="h3">AI Chat Consent Required</h2>
                  <p className="mt-1">
                    Under the DPDP Act, Maate requires your consent to process questions using AI
                    models against your clinical records. Writing things down works without it.
                  </p>
                </div>
                <Button onClick={handleGrantConsent} disabled={grantingConsent}>
                  {grantingConsent ? 'Enabling...' : 'Grant AI Chat Consent'}
                </Button>
              </div>
            )}
            {!started && (
              <div className="mt-5 flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="choice"
                    onClick={() => {
                      setInput(s);
                      inputRef.current?.focus();
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <FinePrint>
              AI health insights are for informational purposes. Consult a doctor for medical
              advice.
            </FinePrint>
          </div>
        </div>

        {/* ─── Asked before ─────────────────────── */}
        <aside>
          <h2 className="h2">Asked before</h2>
          {loadingSessions ? (
            <RowsSkeleton n={2} />
          ) : sessions.length ? (
            <ul className="rows mt-4">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => handleSelectSession(s.id)}
                    aria-current={s.id === currentSessionId || undefined}
                    className="min-h-[56px] w-full py-3 text-left hover:text-primary aria-[current]:text-primary"
                  >
                    <span className="block truncate">{s.title || 'Consultation'}</span>
                    <span className="small">{new Date(s.createdAt).toLocaleDateString()}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="small mt-3">No previous conversations.</p>
          )}
          <Button variant="outline" className="mt-5" onClick={startNewSession}>
            New Consultation
          </Button>
        </aside>
      </div>
    </Page>
  );
}

/** Each question with its answers, the newest first, so the latest answer sits under the box. */
function turns(messages: Message[]) {
  const out: { id: string; question?: Message; answers: Message[] }[] = [];
  for (const m of messages) {
    if (m.role === 'user') out.push({ id: m.id, question: m, answers: [] });
    else if (out.length) out[out.length - 1]!.answers.push(m);
    else out.push({ id: m.id, answers: [m] });
  }
  return out.reverse();
}
