// ============================================
// MAATE WEB — Signup Page
// Patient Account Registration
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useAuth } from '@/hooks/use-auth';
import { RegisterInput, registerSchema } from '@/lib/auth.schema';
import { PASSWORD_RULES } from '@/lib/password';
import { cn } from '@/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useForm } from 'react-hook-form';

export default function RegisterPage() {
  const { register: signup, isLoading } = useAuth();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      terms: false,
      consentDataProcessing: false,
      consentAiSummarization: false,
      consentAiChat: false,
    },
  });

  const password = watch('password', '');

  return (
    <>
      <h1 className="title">Create account</h1>
      <p className="lede !text-[18px]">Start your secure health management journey.</p>

      <form onSubmit={handleSubmit(signup)} className="mt-9 space-y-5" noValidate>
        <Field
          label="Full Name"
          autoComplete="name"
          {...register('fullName')}
          error={errors.fullName?.message}
          disabled={isLoading}
        />
        <Field
          label="Email Address"
          placeholder="you@email.com"
          type="email"
          autoComplete="email"
          {...register('email')}
          error={errors.email?.message}
          disabled={isLoading}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Password"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            error={errors.password?.message}
            disabled={isLoading}
          />
          <Field
            label="Confirm Password"
            type="password"
            autoComplete="new-password"
            {...register('confirmPassword')}
            error={errors.confirmPassword?.message}
            disabled={isLoading}
          />
        </div>
        <PasswordRules value={password} />

        <fieldset className="border-t border-line pt-6">
          <legend className="sr-only">DPDP Privacy & Data Consent</legend>
          <p className="h3" aria-hidden="true">
            DPDP Privacy & Data Consent
          </p>
          <div className="mt-4 space-y-4">
            <Tick
              id="consentDataProcessing"
              field={register('consentDataProcessing')}
              error={errors.consentDataProcessing?.message}
            >
              [Required] I consent to processing of my health and clinical records to provide core
              health services. If a page is hard to read, such as a handwritten prescription, Maate
              sends a picture of the whole page to Google Cloud Vision to read it. That includes any
              names on the page. If I add papers for someone else, I have asked them first.
            </Tick>
            <Tick id="consentAiSummarization" field={register('consentAiSummarization')}>
              Enable AI Document Summarization for automated lab report insights.
            </Tick>
            <Tick id="consentAiChat" field={register('consentAiChat')}>
              Enable AI Conversational Assistant for interactive health queries.
            </Tick>
          </div>
        </fieldset>

        <div className="border-t border-line pt-6">
          <Tick id="terms" field={register('terms')} error={errors.terms?.message}>
            I agree to the{' '}
            <Link href="/terms" className="link">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="link">
              Privacy Policy
            </Link>
            .
          </Tick>
        </div>

        <Button type="submit" className="!px-9" disabled={isLoading}>
          {isLoading ? 'One moment...' : 'Create Account'}
        </Button>
      </form>

      <p className="mt-9">
        Already have an account?{' '}
        <Link href="/login" className="link">
          Login instead
        </Link>
      </p>
    </>
  );
}

function Tick({
  id,
  field,
  error,
  children,
}: React.PropsWithChildren<{ id: string; field: object; error?: string }>) {
  return (
    <div>
      <div className="flex items-start gap-3.5">
        <input
          type="checkbox"
          id={id}
          className="check"
          aria-invalid={error ? true : undefined}
          {...field}
        />
        <label htmlFor={id} className="text-base leading-snug">
          {children}
        </label>
      </div>
      {error && <p className="small ml-10 mt-1 !text-bad">{error}</p>}
    </div>
  );
}

function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Security Requirements">
      {PASSWORD_RULES.map(([label, re]) => (
        <li key={label} className={cn('tag', re.test(value) && 'good')}>
          {label}
          <span className="sr-only">{re.test(value) ? ', done' : ', missing'}</span>
        </li>
      ))}
    </ul>
  );
}
