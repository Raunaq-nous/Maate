// ============================================
// MAATE WEB — The frame
// One strip along the top, a dock on phones
// ============================================

'use client';

import { NotificationCenter } from '@/components/dashboard/notification-center';
import { ProfileSwitcher } from '@/components/dashboard/profile-switcher';
import { Brand } from '@/components/kitchen/kit';
import { UserNav } from '@/components/layouts/user-nav';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { useAuthStore } from '@/store/use-auth-store';
import {
  BookOpen,
  CalendarDays,
  DoorOpen,
  FileText,
  LogOut,
  LucideIcon,
  Menu,
  MessageCircle,
  Search,
  Sun,
  User,
  Users,
  Utensils,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';

const nav: { name: string; href: string; icon: LucideIcon; also: string }[] = [
  { name: 'Today', href: '/dashboard', icon: Sun, also: 'Four boxes, one day' },
  { name: 'The week', href: '/reminders', icon: CalendarDays, also: 'Medicines, meals and water' },
  { name: 'Papers', href: '/records', icon: FileText, also: 'Reports and prescriptions' },
  {
    name: 'Ask',
    href: '/chat',
    icon: MessageCircle,
    also: 'Tell it what you ate, or ask about the papers',
  },
  { name: 'Daily', href: '/daily', icon: Utensils, also: 'Food, sugar, water and what to order' },
  { name: 'The story', href: '/timeline', icon: BookOpen, also: 'Everything, in order' },
  { name: 'Family', href: '/family', icon: Users, also: 'People you look after' },
  {
    name: 'A doctor',
    href: '/family/permissions',
    icon: DoorOpen,
    also: 'Links and helpers, and who can see what',
  },
  { name: 'Yours', href: '/profile', icon: User, also: 'Your details and your permissions' },
];
const DOCK = 4;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuthStore();
  const [more, setMore] = useState(false);
  // A notification about somebody you look after opens their list, not yours
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('for');
    if (!id) return;
    const store = useAuthStore.getState();
    store.fetchProfiles().then(() => {
      if (useAuthStore.getState().profiles.some((p) => p.id === id)) store.setSelectedProfileId(id);
    });
  }, [pathname]);
  const scene = pathname === '/dashboard';
  const here = (href: string) =>
    pathname === href || (href === '/records' && pathname.startsWith('/reports'))
      ? ('page' as const)
      : undefined;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className={scene ? 'scene-page' : undefined}>
      <a
        href="#main-content"
        className="btn solid sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[1000] focus:inline-flex focus:h-12 focus:px-6"
      >
        Skip to main content
      </a>

      <header
        className={`top ${scene ? 'absolute inset-x-0 top-0 text-[color:var(--scene-ink)]' : ''}`}
      >
        <Brand />
        <ProfileSwitcher />
        <nav className="links" aria-label="Main Navigation">
          {nav.map((item) => (
            <Link key={item.name} href={item.href} aria-current={here(item.href)}>
              {item.name}
            </Link>
          ))}
        </nav>
        <div className="flex items-center max-[1179px]:ml-auto">
          <Link
            href="/records?find=1"
            className="icon-btn max-[400px]:hidden"
            aria-label="Search reports, meds, doctors"
          >
            <Search size={20} aria-hidden="true" />
          </Link>
          <NotificationCenter />
          <UserNav />
        </div>
      </header>

      <main id="main-content" className="outline-none" tabIndex={-1}>
        {children}
      </main>

      <nav aria-label="Mobile Navigation" className="dock min-[1180px]:hidden">
        {nav.slice(0, DOCK).map((item) => (
          <Link key={item.name} href={item.href} aria-current={here(item.href)}>
            <item.icon size={23} aria-hidden="true" />
            {item.name}
          </Link>
        ))}
        <button type="button" aria-expanded={more} onClick={() => setMore(true)}>
          <Menu size={23} aria-hidden="true" />
          More
        </button>
      </nav>

      <Drawer open={more} onOpenChange={setMore}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Everything else</DrawerTitle>
            <DrawerDescription className="sr-only">The rest of the app</DrawerDescription>
          </DrawerHeader>
          <div className="rows mx-7 mt-2">
            {nav.slice(DOCK).map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className="row"
                onClick={() => setMore(false)}
                aria-current={here(item.href)}
              >
                <item.icon size={24} aria-hidden="true" />
                <span>
                  <span className="h3 block">{item.name}</span>
                  <span className="small">{item.also}</span>
                </span>
              </Link>
            ))}
          </div>
          <div className="px-7 pb-9 pt-5">
            <Button variant="outline" onClick={handleLogout}>
              <LogOut size={19} aria-hidden="true" />
              Log Out
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
