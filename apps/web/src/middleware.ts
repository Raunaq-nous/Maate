// ============================================
// Maate Web Middleware — Auth Guards
// ============================================

import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const PUBLIC_ROUTES = [
  '/login',
  '/register',
  '/verify-otp',
  '/forgot-password',
  '/reset-password',
  // A doctor opens this link without an account
  '/shared/doctor',
  '/terms',
  '/privacy',
  '/get-app',
  '/',
];
const AUTH_ROUTES = ['/login', '/register'];

export function middleware(request: NextRequest) {
  const token = request.cookies.get('maate_token')?.value;
  const { pathname } = request.nextUrl;

  // 1. Redirect authenticated users away from auth pages
  if (token && AUTH_ROUTES.includes(pathname)) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // 2. Redirect unauthenticated users from protected pages
  const isPublicRoute = PUBLIC_ROUTES.some((route) => {
    if (route === '/') {
      return pathname === '/';
    }
    return pathname.startsWith(route);
  });
  if (!token && !isPublicRoute) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - manifest.json (PWA manifest)
     * - maate.apk and .well-known (the Android app, and the proof that it is ours)
     * - vision (the camera's reader files)
     * - sw.js, offline.html and icons (service worker, offline page, app icons)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|manifest.json|_vercel|sw.js|offline.html|icons/|vision/|maate.apk|\\.well-known/).*)',
  ],
};
