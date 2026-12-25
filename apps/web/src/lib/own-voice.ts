// ============================================
// Maate — A person's own voice
// Made and spoken on our own server, never by another company
// ============================================

import apiClient from '@/lib/api';

export interface VoiceStatus {
  /** False when this server has no voice service. The app then does not mention it. */
  available: boolean;
  hasVoice: boolean;
  madeAt: string | null;
}

export type Language = 'en' | 'hi';

export const voiceStatus = async () => (await apiClient.get('/voice')).data.data as VoiceStatus;

export const newLines = async (language: Language) =>
  (await apiClient.get('/voice/statement', { params: { language } })).data.data as {
    text: string;
    ticket: string;
  };

export const makeVoice = async (sound: Blob, ticket: string) => {
  const form = new FormData();
  form.append('ticket', ticket);
  form.append('agree', 'yes');
  form.append('file', sound, 'voice');
  // Without this the client would send the form as JSON
  const headers = { 'Content-Type': 'multipart/form-data' };
  return (await apiClient.post('/voice', form, { headers })).data.data as VoiceStatus;
};

export const deleteVoice = async () => (await apiClient.delete('/voice')).data.data as VoiceStatus;

export const sayInOwnVoice = async (text: string) =>
  (await apiClient.post('/voice/say', { text }, { responseType: 'arraybuffer' }))
    .data as ArrayBuffer;

/**
 * An answer in pieces that are made one after another, so the first one plays quickly.
 * The first piece is a single sentence; later ones hold a few.
 */
export function pieces(text: string, longest = 220): string[] {
  const out: string[] = [];
  const sentences = text.split(/(?<=[.!?।])\s+|\n+/).filter((s) => /[\p{L}\p{N}]/u.test(s));
  for (let s of sentences.map((s) => s.trim())) {
    while (s.length > longest) {
      const space = s.lastIndexOf(' ', longest);
      const cut = space > 0 ? space : longest;
      out.push(s.slice(0, cut));
      s = s.slice(cut).trim();
    }
    const last = out.length - 1;
    if (last > 0 && out[last]!.length + s.length < longest) out[last] += ` ${s}`;
    else if (s) out.push(s);
  }
  return out;
}
