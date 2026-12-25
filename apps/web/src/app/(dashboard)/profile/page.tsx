// ============================================
// Maate Web — Yours
// Your details, and what you allow
// ============================================

'use client';

import { DeleteAccount } from '@/components/kitchen/delete-account';
import { FinePrint, Page, Section } from '@/components/kitchen/kit';
import { Button } from '@/components/ui/button';
import { Field, Select } from '@/components/ui/field';
import { RowsSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { useAuthStore } from '@/store/use-auth-store';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';

const PURPOSES = [
  {
    id: 'AI_SUMMARIZATION',
    name: 'AI Document & Clinical Summarization',
    text: 'Authorizes processing your lab reports and medical records using secure AI models for automatic metric extraction, health summarization, and clinical RAG chat. If revoked, AI processing will halt with WITHHELD_NO_CONSENT.',
  },
  {
    id: 'AI_CHAT',
    name: 'AI Conversational Assistant',
    text: 'Authorizes answering your questions with AI models that look through your clinical records. If revoked, Ask stops answering.',
  },
  {
    id: 'DATA_PROCESSING',
    name: 'Core Health Data Processing',
    text: 'Authorizes storing, categorizing, and aggregating your personal clinical markers, medications, and timeline history. Required for the unified health timeline. Pages that are hard to read, such as handwritten prescriptions, are sent to Google Cloud Vision as a picture of the whole page. If you turn this off, no new pages go to Google. Pages already sent cannot be called back.',
  },
];

export default function ProfilePage() {
  const { user } = useAuthStore();
  const { toast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // DPDP Consent preferences state
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [updatingConsent, setUpdatingConsent] = useState<string | null>(null);

  // Profile fields state
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: 'PREFER_NOT_TO_SAY',
    bloodGroup: '',
    heightCm: '',
    weightKg: '',
    emergencyContact: '',
  });

  const [saved, setSaved] = useState(formData);

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        setIsLoading(true);
        const [userRes, consentRes] = await Promise.allSettled([
          apiClient.get('/users/me'),
          apiClient.get('/consents'),
        ]);

        if (userRes.status === 'fulfilled') {
          const profile = userRes.value.data.data;
          if (profile) {
            const loaded = {
              fullName: profile.fullName || '',
              email: profile.email || '',
              phone: profile.phone || '',
              dateOfBirth: profile.dateOfBirth ? profile.dateOfBirth.split('T')[0] : '',
              gender: profile.gender || 'PREFER_NOT_TO_SAY',
              bloodGroup: profile.bloodGroup || '',
              heightCm: profile.heightCm != null ? String(profile.heightCm) : '',
              weightKg: profile.weightKg != null ? String(profile.weightKg) : '',
              emergencyContact: profile.emergencyContact || '',
            };
            setFormData(loaded);
            setSaved(loaded);
          }
        }

        if (consentRes.status === 'fulfilled') {
          const consentList = consentRes.value.data || [];
          const consentMap: Record<string, boolean> = {};
          consentList.forEach((c: any) => {
            consentMap[c.purpose] = c.isGranted && !c.withdrawnAt;
          });
          setConsents(consentMap);
        }
      } catch (error) {
        console.error('Failed to fetch user profile data:', error);
        toast({
          title: 'Error fetching profile',
          description: 'Could not load your profile details. Please try again.',
          variant: 'destructive',
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchUserData();
  }, [toast]);

  const toggleConsent = async (purpose: string) => {
    const currentlyGranted = !!consents[purpose];
    setUpdatingConsent(purpose);
    try {
      if (currentlyGranted) {
        await apiClient.post('/consents/revoke', { purpose });
        setConsents((prev) => ({ ...prev, [purpose]: false }));
        toast({
          title: 'Consent Revoked',
          description: `You have withdrawn consent for ${
            PURPOSES.find((p) => p.id === purpose)?.name
          }.`,
        });
      } else {
        await apiClient.post('/consents', { purpose, granted: true });
        setConsents((prev) => ({ ...prev, [purpose]: true }));
        toast({
          title: 'Consent Granted',
          description: `You have granted consent for ${
            PURPOSES.find((p) => p.id === purpose)?.name
          }.`,
        });
      }
    } catch (err: any) {
      toast({
        title: 'Consent Update Failed',
        description: err?.response?.data?.message || 'Could not update consent preference.',
        variant: 'destructive',
      });
    } finally {
      setUpdatingConsent(null);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Full name is required.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    try {
      // Prepare payload with clean numbers
      const payload = {
        fullName: formData.fullName.trim(),
        // The email is for signing in and is not changed here
        phone: formData.phone || null,
        dateOfBirth: formData.dateOfBirth || null,
        gender: formData.gender,
        bloodGroup: formData.bloodGroup || null,
        emergencyContact: formData.emergencyContact || null,
        heightCm: formData.heightCm ? parseFloat(formData.heightCm) : null,
        weightKg: formData.weightKg ? parseFloat(formData.weightKg) : null,
      };

      const res = await apiClient.patch('/users/me', payload);
      const updatedProfile = res.data.data;

      // Update auth store session state so headers/sidebars sync
      const currentAuth = useAuthStore.getState();
      // The page can also show a family member. Their name is not the name of the account.
      if (currentAuth.user && currentAuth.token && updatedProfile.id === currentAuth.user.id) {
        currentAuth.setAuth(
          {
            ...currentAuth.user,
            fullName: updatedProfile.fullName || currentAuth.user.fullName,
            email: updatedProfile.email || currentAuth.user.email,
          },
          currentAuth.token,
        );
      }
      currentAuth.fetchProfiles();

      toast({
        title: 'Profile Saved',
        description: 'Your health profile details have been updated successfully.',
      });
      setSaved(formData);
      setIsEditing(false);
    } catch (error: any) {
      console.error('Failed to save user profile:', error);
      const m = error.response?.data?.message;
      toast({
        title: 'Error saving profile',
        description:
          (Array.isArray(m) ? m[0] : m) || 'Could not update your profile. Please check your inputs.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const first = formData.fullName.split(' ')[0];
  const read = (name: keyof typeof formData) => ({
    name,
    value: formData[name],
    onChange: handleChange,
    disabled: !isEditing,
  });
  // Outside editing an empty field shows a dash, not an example that looks like an answer
  const eg = (text: string) => (isEditing ? text : '–');

  return (
    <Page
      title={first ? `Yours, ${first}` : 'Your Health Profile'}
      lede="Manage and update your personal clinical records. It is all yours, and you can say no."
      actions={
        isLoading ? null : !isEditing ? (
          // The keys keep React from turning this very button into the submit button mid-click
          <Button key="edit" onClick={() => setIsEditing(true)}>
            Edit Profile
          </Button>
        ) : (
          <>
            <Button key="save" type="submit" form="profile" disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save Profile'}
            </Button>
            <Button
              variant="ghost"
              disabled={isSaving}
              onClick={() => {
                setFormData(saved);
                setIsEditing(false);
              }}
            >
              Cancel
            </Button>
          </>
        )
      }
    >
      {isLoading ? (
        <div className="mt-10">
          <RowsSkeleton n={5} />
        </div>
      ) : (
        <>
          <form id="profile" onSubmit={handleSave} className="max-w-[1000px]">
            <Section title="Personal Details">
              <div className="grid gap-x-10 gap-y-6 border-t border-line pt-6 sm:grid-cols-2">
                <Field
                  label="Full Name"
                  {...read('fullName')}
                  placeholder="e.g. Priya Sharma"
                  required
                />
                <Field
                  label="Email Address"
                  type="email"
                  {...read('email')}
                  // The address you sign in with stays as it is
                  disabled={!isEditing || !!user?.email}
                  placeholder={eg('e.g. priya@maate.health')}
                />
                <Field
                  label="Phone Number"
                  type="tel"
                  {...read('phone')}
                  placeholder={eg('e.g. +91 98765 43210')}
                />
                <Field
                  label="Date of Birth"
                  type={isEditing || formData.dateOfBirth ? 'date' : 'text'}
                  {...read('dateOfBirth')}
                  placeholder={eg('')}
                />
                <Select label="Gender" {...read('gender')}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </Select>
              </div>
            </Section>

            <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-[2fr_1fr]">
              <Section title="Medical Indicators">
                <div className="grid gap-x-10 gap-y-6 border-t border-line pt-6 sm:grid-cols-3">
                  <Select label="Blood Group" {...read('bloodGroup')}>
                    <option value="">{isEditing ? 'Select Blood Group' : '–'}</option>
                    {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </Select>
                  <Field
                    label="Height (cm)"
                    type="number"
                    step="0.1"
                    {...read('heightCm')}
                    placeholder={eg('e.g. 165')}
                  />
                  <Field
                    label="Weight (kg)"
                    type="number"
                    step="0.1"
                    {...read('weightKg')}
                    placeholder={eg('e.g. 62')}
                  />
                </div>
              </Section>
              <Section title="Emergency Protocol">
                <div className="border-t border-line pt-6">
                  <Field
                    label="Emergency Contact Phone"
                    type="tel"
                    {...read('emergencyContact')}
                    placeholder={eg('e.g. +91 99999 88888')}
                  />
                </div>
              </Section>
            </div>
          </form>

          <Section
            id="permissions"
            title="What Maate may do"
            aside="DPDP Privacy & Consent Preferences"
            className="max-w-[1000px]"
          >
            <ul className="rows">
              {PURPOSES.map((p) => {
                const on = !!consents[p.id];
                return (
                  <li key={p.id} className="flex items-start gap-6 py-6">
                    <div className="flex-1">
                      <h3 className="h3" id={`c-${p.id}`}>
                        {p.name}
                      </h3>
                      <p className="small mt-1 max-w-[44em]">{p.text}</p>
                    </div>
                    <div className="flex flex-none flex-col items-center gap-1.5">
                      <button
                        type="button"
                        role="switch"
                        className="switch"
                        aria-checked={on}
                        aria-labelledby={`c-${p.id}`}
                        disabled={updatingConsent === p.id}
                        onClick={() => toggleConsent(p.id)}
                      />
                      <span className="small">
                        {updatingConsent === p.id ? 'Updating...' : on ? 'Active' : 'Withdrawn'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <FinePrint>
              You can change each of these at any time. More in the{' '}
              <Link href="/privacy" className="link">
                privacy page
              </Link>
              .
            </FinePrint>
          </Section>
          <DeleteAccount />
        </>
      )}
    </Page>
  );
}
