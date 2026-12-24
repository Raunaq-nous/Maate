// ============================================
// MAATE WEB — Login Page
// Secure authentication with Social & Email
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useAuth } from '@/hooks/use-auth';
import { LoginInput, loginSchema } from '@/lib/auth.schema';
import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useForm } from 'react-hook-form';

export default function LoginPage() {
  const { login, socialAuth, isLoading } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema) as any,
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  return (
    <>
      <h1 className="title">Welcome back</h1>
      <p className="lede !text-[18px]">Please enter your credentials to access your records.</p>

      <form onSubmit={handleSubmit(login)} className="mt-9 space-y-5" noValidate>
        <Field
          label="Email Address"
          placeholder="you@email.com"
          type="email"
          autoComplete="email"
          {...register('email')}
          error={errors.email?.message}
          disabled={isLoading}
        />
        <Field
          label="Password"
          placeholder="••••••••"
          type="password"
          autoComplete="current-password"
          {...register('password')}
          error={errors.password?.message}
          disabled={isLoading}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <Button type="submit" className="!px-9" disabled={isLoading}>
            {isLoading ? 'One moment...' : 'Login to Maate'}
          </Button>
          <Link href="/forgot-password" className="link">
            Forgot password?
          </Link>
        </div>
      </form>

      <div className="mt-9 border-t border-line pt-6">
        <p className="small mb-3">Or continue with</p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => socialAuth('google')} disabled={isLoading}>
            Google
          </Button>
          <Button variant="outline" onClick={() => socialAuth('apple')} disabled={isLoading}>
            Apple
          </Button>
        </div>
      </div>

      <p className="mt-9">
        Don’t have an account?{' '}
        <Link href="/register" className="link">
          Register now
        </Link>
      </p>
    </>
  );
}
