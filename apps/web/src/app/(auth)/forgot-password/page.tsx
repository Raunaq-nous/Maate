// ============================================
// MAATE WEB — Forgot password
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { ForgotPasswordInput, forgotPasswordSchema } from '@/lib/auth.schema';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema) });

  const submit = async (data: ForgotPasswordInput) => {
    try {
      await apiClient.post('/auth/forgot-password', data);
      setSent(true);
    } catch (err: any) {
      const m = err.response?.data?.message;
      toast({
        variant: 'destructive',
        title: 'Could not send that',
        description: (Array.isArray(m) ? m[0] : m) || 'Please try again.',
      });
    }
  };

  return (
    <>
      <h1 className="title">{sent ? 'Look in your email' : 'It happens'}</h1>
      <p className="lede !text-[18px]" role="status">
        {sent
          ? 'If an account with that email exists, a reset link is on its way.'
          : 'Tell us your email, and we send a link to choose a new password.'}
      </p>
      {!sent && (
        <form onSubmit={handleSubmit(submit)} className="mt-9 space-y-6" noValidate>
          <Field
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="you@email.com"
            {...register('email')}
            error={errors.email?.message}
          />
          <Button type="submit" className="!px-9" disabled={isSubmitting}>
            {isSubmitting ? 'Sending...' : 'Send the link'}
          </Button>
        </form>
      )}
      <p className="mt-9">
        <Link href="/login" className="link">
          Back to login
        </Link>
      </p>
    </>
  );
}
