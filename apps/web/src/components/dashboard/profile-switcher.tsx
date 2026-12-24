// ============================================
// Maate Web — ProfileSwitcher
// Whose day are you looking at?
// ============================================

'use client';

import { Initial } from '@/components/kitchen/kit';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore } from '@/store/use-auth-store';
import { Check, ChevronDown, UserPlus } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

const relation = (r?: string) =>
  !r || r === 'SELF' ? 'You' : r.charAt(0) + r.slice(1).toLowerCase();

export function ProfileSwitcher() {
  const { user, profiles, selectedProfileId, setSelectedProfileId, fetchProfiles } = useAuthStore();
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    setReady(true);
    fetchProfiles();
  }, [fetchProfiles, user?.id]);

  const active = (ready && (profiles.find((p) => p.id === selectedProfileId) || profiles[0])) || {
    id: '',
    fullName: 'Select Profile',
    relationship: 'SELF',
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex h-11 min-w-0 items-center gap-1.5 rounded-full px-3 text-base hover:bg-ink/10 aria-expanded:bg-ink/10 min-[761px]:ml-2">
          <span className="truncate">{active.fullName}</span>
          <ChevronDown size={16} className="flex-none" aria-hidden="true" />
          <span className="sr-only">Switch Profile</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>Switch Profile</DropdownMenuLabel>
        {profiles.map((p) => (
          <DropdownMenuItem key={p.id} onClick={() => setSelectedProfileId(p.id)}>
            <Initial name={p.fullName} className="h-10 w-10 text-lg" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{p.fullName}</span>
              <span className="small">{relation(p.relationship)}</span>
            </span>
            {selectedProfileId === p.id && <Check size={18} aria-label="Showing now" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/family">
            <UserPlus size={19} />
            Manage Family Members
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
