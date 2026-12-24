// ============================================
// MAATE WEB — Choose a new password
// Opened from the link in the email
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { ResetPasswordInput, resetPasswordSchema } from '@/lib/auth.schema';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

export default function ResetPasswordPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema) });

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token'));
    setReady(true);
  }, []);

  const submit = async (data: ResetPasswordInput) => {
    try {
      await apiClient.post('/auth/reset-password', { token, newPassword: data.password });
      toast({ title: 'New password saved', description: 'You can login with it now.' });
      router.push('/login');
    } catch (err: any) {
      const m = err.response?.data?.message;
      toast({
        variant: 'destructive',
        title: 'That did not work',
        description: (Array.isArray(m) ? m[0] : m) || 'The link may be too old. Ask for a new one.',
      });
    }
  };

  if (ready && !token)
    return (
      <>
        <h1 className="title">This link is not complete</h1>
        <p className="lede !text-[18px]">Open it from the email again, or ask for a new one.</p>
        <p className="mt-9">
          <Link href="/forgot-password" className="link">
            Send a new link
          </Link>
        </p>
      </>
    );

  return (
    <>
      <h1 className="title">Choose a new password</h1>
      <p className="lede !text-[18px]">
        At least eight characters, with a capital letter, a number and a symbol.
      </p>
      <form onSubmit={handleSubmit(submit)} className="mt-9 space-y-5" noValidate>
        <Field
          label="New Password"
          type="password"
          autoComplete="new-password"
          {...register('password')}
          error={errors.password?.message}
        />
        <Field
          label="Confirm Password"
          type="password"
          autoComplete="new-password"
          {...register('confirmPassword')}
          error={errors.confirmPassword?.message}
        />
        <Button type="submit" className="!px-9" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Save it'}
        </Button>
      </form>
    </>
  );
}
