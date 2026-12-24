// ============================================
// Maate Web — A door for a doctor
// Opens for a few days, then closes by itself
// ============================================

'use client';

import { Choices } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';

export const SHARED = ['Lab Reports', 'Prescriptions', 'Vital Signs', 'Health Timeline'];
const DAYS = [
  { id: 1, label: '24 Hours' },
  { id: 7, label: '7 Days' },
  { id: 14, label: '14 Days' },
  { id: 30, label: '30 Days' },
];

export function DoctorDoor({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(7);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) setUrl(null);
  }, [open]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await apiClient.post('/share/doctor', {
        doctorName: name || undefined,
        doctorEmail: email || undefined,
        expiresInDays: days,
        sharedResources: ['lab_reports', 'prescriptions', 'vitals', 'timeline'],
      });
      setUrl(`${window.location.origin}${res.data?.data?.shareUrl}`);
      onCreated();
    } catch (err: any) {
      const m = err.response?.data?.message;
      toast({
        title: 'Error generating share link',
        description: Array.isArray(m) ? m[0] : m,
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(url!);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: 'Copied to Clipboard', description: 'Share URL ready to send to doctor.' });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{url ? 'The door is open' : 'Open a door for a doctor'}</DrawerTitle>
          <DrawerDescription>
            {url
              ? 'Consultation link ready. The doctor needs no account to look, and cannot change anything.'
              : 'They get a link. It closes by itself.'}
          </DrawerDescription>
        </DrawerHeader>
        {url ? (
          <>
            <div className="flex flex-wrap gap-3 px-7 pt-4">
              <input
                className="field min-w-0 flex-1 basis-60"
                aria-label="Consultation link"
                readOnly
                value={url}
                onFocus={(e) => e.target.select()}
              />
              <Button onClick={copy}>
                {copied ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <Copy size={18} aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy the link'}
              </Button>
            </div>
            <DrawerFooter className="mt-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DrawerFooter>
          </>
        ) : (
          <form onSubmit={create}>
            <div className="space-y-5 px-7 pt-4">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label="Doctor / Clinic Name (Optional)"
                  placeholder="e.g. Dr. Arvind Mehra"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Field
                  label="Doctor Email (Optional)"
                  type="email"
                  placeholder="doctor@clinic.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <p className="label">Access Duration</p>
                <Choices label="Access Duration" options={DAYS} value={days} onChange={setDays} />
              </div>
              <p className="small">
                They will see: {SHARED.join(', ')}. You can close the door at any time.
              </p>
            </div>
            <DrawerFooter className="mt-2">
              <Button type="submit" disabled={busy}>
                {busy ? 'Generating...' : 'Generate Link'}
              </Button>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DrawerFooter>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  );
}
