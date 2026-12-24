// ============================================
// Maate Design System — UserNav
// Your menu: profile, look, log out
// ============================================

'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore } from '@/store/use-auth-store';
import { Bell, LogOut, LucideIcon, Monitor, Moon, Settings, Sun, User } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const looks: [string, string, LucideIcon][] = [
  ['light', 'Day', Sun],
  ['dark', 'Night', Moon],
  ['system', 'Same as this device', Monitor],
];

export function UserNav() {
  const { user, logout } = useAuthStore();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="icon-btn" aria-label="Your menu">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground">
            {(ready && user?.fullName?.charAt(0)) || 'U'}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72" align="end" forceMount>
        <DropdownMenuLabel>
          <span className="h3 block text-ink">{user?.fullName || 'Patient User'}</span>
          {user?.email || 'patient@maate.health'}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push('/profile')}>
          <User size={19} />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/profile#permissions')}>
          <Settings size={19} />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/reminders#alerts')}>
          <Bell size={19} />
          Notifications
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Look</DropdownMenuLabel>
        {looks.map(([id, label, Icon]) => (
          <DropdownMenuItem
            key={id}
            onClick={() => setTheme(id)}
            role="menuitemradio"
            aria-checked={theme === id}
          >
            <Icon size={19} />
            {label}
            {theme === id && <span className="ml-auto h-2.5 w-2.5 rounded-full bg-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-bad" onClick={handleLogout}>
          <LogOut size={19} />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
