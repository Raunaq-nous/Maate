// ============================================
// Maate Web — Family
// The people you look after, and the people who share with you
// ============================================

'use client';

import { DoctorDoor } from '@/components/kitchen/doctor-door';
import { Empty, Initial, Page, Section } from '@/components/kitchen/kit';
import { WatchedByMe } from '@/components/kitchen/watchers';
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
import { useAuthStore } from '@/store/use-auth-store';
import { DoorOpen, Trash2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';

interface FamilyMember {
  id: string;
  fullName: string;
  relationship: string;
  dateOfBirth?: string;
  gender?: string;
  avatarUrl?: string;
  accessLevel?: string;
}

const LEVELS: Record<string, string> = {
  VIEW: 'You can read reports and vitals',
  EDIT: 'You can log vitals and reminders',
  FULL: 'You can do everything',
  EMERGENCY: 'You get critical alerts only',
};

export default function FamilyDashboard() {
  const { toast } = useToast();
  const { fetchProfiles, setSelectedProfileId, selectedProfileId } = useAuthStore();

  const [ownedMembers, setOwnedMembers] = useState<FamilyMember[]>([]);
  const [sharedProfiles, setSharedProfiles] = useState<FamilyMember[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Member Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newRelationship, setNewRelationship] = useState('PARENT');
  const [newDob, setNewDob] = useState('');
  const [newGender, setNewGender] = useState('FEMALE');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const fetchFamilyData = useCallback(async () => {
    try {
      setLoading(true);
      const [profilesRes, sharesRes] = await Promise.all([
        apiClient.get('/family/profiles'),
        apiClient.get('/share/doctor'),
      ]);

      setOwnedMembers(profilesRes.data?.data?.owned || []);
      setSharedProfiles(profilesRes.data?.data?.shared || []);
      setShares(sharesRes.data?.data || []);
    } catch (err) {
      console.error('Failed to load family data', err);
      toast({
        title: 'Error loading family profiles',
        description: 'Could not retrieve managed family members.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchFamilyData();
  }, [fetchFamilyData]);

  const refresh = () => {
    fetchFamilyData();
    fetchProfiles();
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFullName) return;
    try {
      setIsSubmitting(true);
      await apiClient.post('/family/members', {
        fullName: newFullName,
        relationship: newRelationship,
        dateOfBirth: newDob ? new Date(newDob) : undefined,
        gender: newGender,
      });
      toast({
        title: 'Family Member Added',
        description: `${newFullName} has been added to your care circle.`,
      });
      setIsAddModalOpen(false);
      setNewFullName('');
      refresh();
    } catch (err) {
      console.error('Failed to add member', err);
      toast({
        title: 'Error adding member',
        description: 'Failed to create profile. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMember = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to remove ${name}'s profile?`)) return;
    try {
      await apiClient.delete(`/family/members/${id}`);
      toast({
        title: 'Profile Removed',
        description: `${name}'s profile was removed.`,
      });
      refresh();
    } catch (err) {
      console.error('Failed to delete member', err);
      toast({
        title: 'Error',
        description: 'Could not remove member profile.',
        variant: 'destructive',
      });
    }
  };

  const router = useRouter();
  const openDay = (id: string) => {
    setSelectedProfileId(id);
    router.push('/dashboard');
  };
  const open = shares.filter((s) => !s.isRevoked && !s.isExpired).length;
  const n = ownedMembers.length + sharedProfiles.length;

  return (
    <Page
      title={
        loading
          ? 'Family'
          : n
            ? `${n === 1 ? 'One person' : `${n} people`}, one kitchen table`
            : 'Who do you look after?'
      }
      lede="Manage healthcare for your parents and children in one unified care circle."
      actions={
        <>
          <Button onClick={() => setIsAddModalOpen(true)}>
            <UserPlus size={19} aria-hidden="true" />
            Add Profile
          </Button>
          <Button variant="outline" onClick={() => setIsShareModalOpen(true)}>
            <DoorOpen size={19} aria-hidden="true" />
            Doctor Share
          </Button>
          <Button asChild variant="ghost">
            <Link href="/family/permissions">Permissions</Link>
          </Button>
        </>
      }
    >
      <WatchedByMe />
      <Section
        title="Profiles You Manage"
        aside={loading ? undefined : `${ownedMembers.length} active`}
      >
        {loading ? (
          <RowsSkeleton />
        ) : !ownedMembers.length ? (
          <Empty title="No Family Members Added Yet">
            Add your parents, children, or dependents to manage their prescriptions and reports.
          </Empty>
        ) : (
          <ul className="rows max-w-[1000px]">
            {ownedMembers.map((m) => (
              <li key={m.id} className="row flex-wrap !py-6 sm:flex-nowrap">
                <Initial name={m.fullName} className="h-16 w-16 !text-[28px]" />
                <div className="min-w-0 flex-1 basis-40">
                  <h3 className="h2">{m.fullName}</h3>
                  <p className="small mt-1">
                    {sentence(m.relationship)}
                    {m.gender ? `. Gender: ${m.gender.toLowerCase()}` : '. Active Profile'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={selectedProfileId === m.id ? 'default' : 'outline'}
                    onClick={() => openDay(m.id)}
                  >
                    See their day
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link href="/family/permissions#helpers">Caregivers</Link>
                  </Button>
                  <button
                    className="icon-btn text-soft hover:text-bad"
                    onClick={() => handleDeleteMember(m.id, m.fullName)}
                    aria-label={`Remove ${m.fullName}'s profile`}
                    title="Remove profile"
                  >
                    <Trash2 size={19} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {sharedProfiles.length > 0 && (
        <Section
          title="Profiles Shared With You"
          aside={`Caregiver access, ${sharedProfiles.length} granted`}
        >
          <ul className="rows max-w-[1000px]">
            {sharedProfiles.map((m) => (
              <li key={m.id} className="row flex-wrap !py-6 sm:flex-nowrap">
                <Initial name={m.fullName} className="h-16 w-16 !text-[28px]" />
                <div className="min-w-0 flex-1 basis-40">
                  <h3 className="h2">{m.fullName}</h3>
                  <p className="small mt-1">
                    {m.relationship ? sentence(m.relationship) : 'Caregiver Proxy'}. Access Level:{' '}
                    {sentence(m.accessLevel || 'VIEW')}. {LEVELS[m.accessLevel || 'VIEW']}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => openDay(m.id)}>
                  See their day
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!loading && (
        <p className="small mt-10">
          {open
            ? `${open} ${open === 1 ? 'door is' : 'doors are'} open for doctors right now. `
            : 'No door is open for a doctor right now. '}
          <Link href="/family/permissions" className="link">
            See who can look
          </Link>
        </p>
      )}

      <Drawer open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Add Family Member</DrawerTitle>
            <DrawerDescription>They get their own boxes, papers and story.</DrawerDescription>
          </DrawerHeader>
          <form onSubmit={handleCreateMember}>
            <div className="space-y-5 px-7 pt-4">
              <Field
                label="Full Name"
                placeholder="e.g. Kamla Devi"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <Select
                  label="Relationship"
                  value={newRelationship}
                  onChange={(e) => setNewRelationship(e.target.value)}
                >
                  <option value="PARENT">Parent</option>
                  <option value="SPOUSE">Spouse</option>
                  <option value="CHILD">Child</option>
                  <option value="SIBLING">Sibling</option>
                  <option value="GRANDPARENT">Grandparent</option>
                  <option value="OTHER">Other</option>
                </Select>
                <Select
                  label="Gender"
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value)}
                >
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </Select>
              </div>
              <Field
                label="Date of Birth (Optional)"
                type="date"
                value={newDob}
                onChange={(e) => setNewDob(e.target.value)}
              />
            </div>
            <DrawerFooter className="mt-2">
              <Button type="submit" disabled={!newFullName || isSubmitting}>
                {isSubmitting ? 'Adding...' : 'Add Member'}
              </Button>
              <Button variant="ghost" onClick={() => setIsAddModalOpen(false)}>
                Cancel
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>

      <DoctorDoor
        open={isShareModalOpen}
        onOpenChange={setIsShareModalOpen}
        onCreated={fetchFamilyData}
      />
    </Page>
  );
}
