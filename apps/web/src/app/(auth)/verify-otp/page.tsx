// ============================================
// MAATE WEB — OTP Verification
// Secure account activation
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useToast } from '@/hooks/use-toast';
import apiClient from '@/lib/api';
import { OtpInput, otpSchema } from '@/lib/auth.schema';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

function VerifyOtp() {
  const [isLoading, setIsLoading] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [isDevMode, setIsDevMode] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get('email');
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<OtpInput>({
    resolver: zodResolver(otpSchema),
  });

  useEffect(() => {
    const checkDevMode = () => {
      const isDev =
        process.env.NODE_ENV === 'development' ||
        (typeof window !== 'undefined' && window.location.hostname === 'localhost');
      setIsDevMode(isDev);
      if (isDev && email) {
        // Fetch the last generated OTP for dev helpers
        apiClient
          .get(`/auth/dev/last-otp?email=${encodeURIComponent(email)}`)
          .then((res) => {
            if (res.data?.otp) {
              setDevOtp(res.data.otp);
            }
          })
          .catch((err) => {
            console.warn('Could not fetch dev OTP:', err);
          });
      }
    };
    checkDevMode();
  }, [email]);

  const onSubmit = async (data: OtpInput) => {
    setIsLoading(true);
    try {
      await apiClient.post('/auth/verify-otp', { email, otp: data.otp });
      toast({
        title: 'Account verified',
        description: 'Your secure clinical profile is now active.',
      });
      router.push('/login');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Verification failed',
        description: err.response?.data?.message || 'Invalid or expired OTP.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!email) return;
    try {
      await apiClient.post('/auth/send-otp', { email });
      toast({
        title: 'OTP Resent',
        description: 'A new 6-digit verification code has been sent to your email.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Resend failed',
        description: err.response?.data?.message || 'Failed to resend OTP. Please try again.',
      });
    }
  };

  return (
    <>
      <h1 className="title">Check your email</h1>
      <p className="lede !text-[18px]">
        We’ve sent a 6-digit verification code to {email || 'your email address'}.
      </p>

      {isDevMode && devOtp && (
        <div className="sticky-note mt-7">
          <p className="h3">Development Helper</p>
          <p className="mt-1 text-base">
            Email sending is running in development fallback mode (no SMTP configured). The
            generated code for this session is:{' '}
            <span className="text-[22px] tracking-[0.08em]">{devOtp}</span>
          </p>
          <button
            type="button"
            className="link mt-2 min-h-[40px]"
            onClick={() => {
              setValue('otp', devOtp, { shouldValidate: true });
              toast({
                title: 'Code Auto-filled',
                description: 'The development code has been automatically entered for you.',
              });
            }}
          >
            Auto-fill Code
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-9 space-y-6" noValidate>
        <Field
          label="Verification Code"
          placeholder="000000"
          maxLength={6}
          inputMode="numeric"
          autoComplete="one-time-code"
          {...register('otp')}
          error={errors.otp?.message}
          disabled={isLoading}
          className="!min-h-[76px] !text-[34px] !tracking-[0.35em]"
        />
        <Button type="submit" className="!px-9" disabled={isLoading}>
          {isLoading ? 'One moment...' : 'Verify Account'}
        </Button>
      </form>

      <p className="mt-9">
        Didn’t receive the code?{' '}
        <button type="button" onClick={handleResendOtp} className="link">
          Resend OTP
        </button>
      </p>
      <p className="mt-3">
        <button type="button" onClick={() => router.back()} className="link">
          Change email address
        </button>
      </p>
    </>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense>
      <VerifyOtp />
    </Suspense>
  );
}
