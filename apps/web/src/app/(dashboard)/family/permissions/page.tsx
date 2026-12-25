// ============================================
// Maate Web — A doctor, and the helpers
// Who can look, for how long, and how to stop it
// ============================================

'use client';

import { DoctorDoor, SHARED } from '@/components/kitchen/doctor-door';
import { Empty, Initial, Page, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Field, Select } from '@/components/ui/field';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { sentence } from '@/lib/papers';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { Copy, DoorOpen, UserPlus } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';

const LEVELS: [string, string][] = [
  ['VIEW', 'Read-only reports & vitals'],
  ['EDIT', 'Log vitals & reminders'],
  ['FULL', 'Full administrative access'],
  ['EMERGENCY', 'Critical alerts only'],
];

export default function CaregiverPermissionsPage() {
  const { toast } = useToast();

  const [doctorShares, setDoctorShares] = useState<any[]>([]);
  const [ownedMembers, setOwnedMembers] = useState<any[]>([]);
  const [caregivers, setCaregivers] = useState<Record<string, any[]>>({});
  const [doorOpen, setDoorOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Invite Caregiver Modal
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [caregiverEmail, setCaregiverEmail] = useState('');
  const [accessLevel, setAccessLevel] = useState('VIEW');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchPermissions = useCallback(async () => {
    try {
      setLoading(true);
      const [sharesRes, profilesRes] = await Promise.all([
        apiClient.get('/share/doctor'),
        apiClient.get('/family/profiles'),
      ]);

      setDoctorShares(sharesRes.data?.data || []);
      const owned: any[] = profilesRes.data?.data?.owned || [];
      setOwnedMembers(owned);
      setSelectedMemberId((id) => id || owned[0]?.id || '');

      const lists = await Promise.allSettled(
        owned.map((m) => apiClient.get(`/family/members/${m.id}/caregivers`)),
      );
      setCaregivers(
        Object.fromEntries(
          owned.map((m, i) => {
            const r = lists[i]!;
            return [m.id, r.status === 'fulfilled' ? r.value.data?.data || [] : []];
          }),
        ),
      );
    } catch (err) {
      console.error('Failed to load permissions', err);
      toast({
        title: 'Error loading permissions',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('share')) setDoorOpen(true);
  }, []);

  const handleRemoveCaregiver = async (memberId: string, c: any) => {
    if (!confirm(`Stop sharing with ${c.granteeName || c.granteeEmail}?`)) return;
    try {
      await apiClient.delete(`/family/members/${memberId}/caregivers/${c.granteeId}`);
      toast({
        title: 'Access removed',
        description: `${c.granteeName || c.granteeEmail} can no longer look.`,
      });
      fetchPermissions();
    } catch (err: any) {
      toast({
        title: 'Error removing access',
        description: err.response?.data?.message || err.message,
        variant: 'destructive',
      });
    }
  };

  const handleRevokeShare = async (id: string) => {
    try {
      await apiClient.patch(`/share/doctor/${id}/revoke`);
      toast({
        title: 'Doctor Share Revoked',
        description: 'The share token has been invalidated immediately.',
      });
      fetchPermissions();
    } catch (err) {
      console.error('Failed to revoke share', err);
      toast({ title: 'Error revoking share', variant: 'destructive' });
    }
  };

  const handleInviteCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId || !caregiverEmail) return;
    try {
      setIsSubmitting(true);
      await apiClient.post(`/family/members/${selectedMemberId}/share`, {
        granteeEmail: caregiverEmail,
        level: accessLevel,
      });
      toast({
        title: 'Caregiver Access Granted',
        description: `Access shared with ${caregiverEmail}.`,
      });
      setIsInviteOpen(false);
      setCaregiverEmail('');
      fetchPermissions();
    } catch (err: any) {
      console.error('Failed to share access', err);
      toast({
        title: 'Error granting access',
        description: err.response?.data?.message || 'User not found or invalid email.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const open = doctorShares.filter((s) => !s.isRevoked && !s.isExpired);
  const copy = async (url: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}${url}`);
    toast({ title: 'Copied to Clipboard', description: 'Share URL ready to send to doctor.' });
  };

  return (
    <Page
      title={
        loading
          ? 'A doctor'
          : open.length
            ? open.length === 1
              ? 'One door is open'
              : `${open.length} doors are open`
            : 'Every door is closed'
      }
      lede="They see what they need, and then they do not. Caregiver and doctor permissions, all on one page."
      actions={
        <>
          <Button onClick={() => setDoorOpen(true)}>
            <DoorOpen size={19} aria-hidden="true" />
            Open a door
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsInviteOpen(true)}
            disabled={!loading && !ownedMembers.length}
          >
            <UserPlus size={19} aria-hidden="true" />
            Delegate Caregiver
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-20 lg:grid-cols-[1.5fr_1fr]">
        <Section
          title="Active Doctor Consultation Links"
          aside={loading ? undefined : `${doctorShares.length} links generated`}
        >
          {loading ? (
            <RowsSkeleton />
          ) : !doctorShares.length ? (
            <Empty title="No door has been opened yet">
              No active doctor consultation links generated.
            </Empty>
          ) : (
            <ul className="rows">
              {doctorShares.map((s) => {
                const live = !s.isRevoked && !s.isExpired;
                return (
                  <li key={s.id} className="row flex-wrap !py-5">
                    <div className="min-w-0 flex-1 basis-72">
                      <p
                        className={cn('h3 flex flex-wrap items-center gap-3', !live && 'text-soft')}
                      >
                        {s.doctorName || 'Consulting Physician'}
                        <span className={cn('tag', live && 'good')}>
                          {s.isRevoked ? 'Revoked' : s.isExpired ? 'Expired' : 'Active'}
                        </span>
                      </p>
                      <p className="small mt-1">
                        {live
                          ? `Closes by itself in ${formatDistanceToNowStrict(parseISO(s.expiresAt))}, on `
                          : 'Expires: '}
                        {format(parseISO(s.expiresAt), 'd MMM yyyy, H:mm')}. Viewed:{' '}
                        {s.accessedCount} {s.accessedCount === 1 ? 'time' : 'times'}
                      </p>
                      <p className="small truncate">URL: {s.shareUrl}</p>
                    </div>
                    {!s.isRevoked && (
                      <span className="flex gap-1.5">
                        {live && (
                          <Button size="sm" variant="ghost" onClick={() => copy(s.shareUrl)}>
                            <Copy size={17} aria-hidden="true" />
                            Copy
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleRevokeShare(s.id)}
                        >
                          Revoke Link
                        </Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <div className="mt-14 max-lg:max-w-md">
          <div className={cn('door', !open.length && 'shut')}>
            <div className="in">
              <p className="small !text-primary">
                {open.length
                  ? `Open until ${format(parseISO(open[0].expiresAt), 'd MMMM')}`
                  : 'Closed'}
              </p>
              <p className="h2 mt-1">{open[0]?.doctorName || 'What a doctor sees'}</p>
              <ul className="rows mt-5">
                {SHARED.map((x) => (
                  <li key={x} className="py-4">
                    {x}
                  </li>
                ))}
              </ul>
              <p className="small mt-4">Nothing can be changed from there.</p>
            </div>
            <div className="leaf" aria-hidden="true" />
          </div>
        </div>
      </div>

      <Section title="People who help" id="helpers" aside="One list for each family profile">
        {loading ? (
          <RowsSkeleton n={2} />
        ) : !ownedMembers.length ? (
          <Empty title="Nobody to share yet">
            Add a family member first. Then you can let somebody else help with their boxes.
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-x-20 gap-y-10 lg:grid-cols-2">
            {ownedMembers.map((m) => (
              <div key={m.id}>
                <h3 className="h3 mb-3">
                  {m.fullName} <span className="text-soft">({sentence(m.relationship)})</span>
                </h3>
                <ul className="rows">
                  {(caregivers[m.id] ?? []).map((c) => (
                    <li key={c.id} className="row">
                      <Initial name={c.granteeName || c.granteeEmail} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.granteeName || c.granteeEmail}</span>
                        <span className="small block truncate">
                          {LEVELS.find(([id]) => id === c.accessLevel)?.[1] ??
                            sentence(c.accessLevel || 'VIEW')}
                        </span>
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveCaregiver(m.id, c)}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                  <li className="row justify-between">
                    <span className="small">
                      {(caregivers[m.id] ?? []).length ? 'Somebody else?' : 'Only you can look.'}
                    </span>
                    <button
                      className="link"
                      onClick={() => {
                        setSelectedMemberId(m.id);
                        setIsInviteOpen(true);
                      }}
                    >
                      Add a helper
                    </button>
                  </li>
                </ul>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Drawer open={isInviteOpen} onOpenChange={setIsInviteOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Delegate Caregiver Access</DrawerTitle>
            <DrawerDescription>You can take it back at any time.</DrawerDescription>
          </DrawerHeader>
          <form onSubmit={handleInviteCaregiver}>
            <div className="space-y-5 px-7 pt-4">
              <Select
                label="Select Family Profile"
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
              >
                {ownedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({sentence(m.relationship)})
                  </option>
                ))}
              </Select>
              <Field
                label="Caregiver Email"
                hint="Must be a registered Maate user"
                type="email"
                placeholder="caregiver@example.com"
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
              />
              <fieldset>
                <legend className="label">Access Level</legend>
                <div className="rows">
                  {LEVELS.map(([id, text]) => (
                    <label key={id} className="row !min-h-[60px] cursor-pointer !py-3">
                      <input
                        type="radio"
                        name="level"
                        className="check !rounded-full"
                        checked={accessLevel === id}
                        onChange={() => setAccessLevel(id)}
                      />
                      <span>
                        {sentence(id)} <span className="small">({text})</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <DrawerFooter className="mt-2">
              <Button type="submit" disabled={!selectedMemberId || !caregiverEmail || isSubmitting}>
                {isSubmitting ? 'Granting...' : 'Grant Access'}
              </Button>
              <Button variant="ghost" onClick={() => setIsInviteOpen(false)}>
                Cancel
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>

      <DoctorDoor open={doorOpen} onOpenChange={setDoorOpen} onCreated={fetchPermissions} />
    </Page>
  );
}
