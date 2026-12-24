// ============================================
// Maate Web — Emergency
// Two numbers, large, nothing else
// ============================================

'use client';

import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import apiClient from '@/lib/api';
import { Phone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export function Emergency({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [contact, setContact] = useState('');

  useEffect(() => {
    if (!open) return;
    apiClient
      .get('/users/me')
      .then((r) => setContact(r.data?.data?.emergencyContact || ''))
      .catch(() => setContact(''));
  }, [open]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Who do you need?</DrawerTitle>
          <DrawerDescription>
            Maate is not an emergency service. These buttons ring from your own phone.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-3 px-7 pb-10 pt-5">
          <Button asChild className="!min-h-[72px] !text-[22px]">
            <a href="tel:112">
              <Phone size={24} aria-hidden="true" />
              Call 112
            </a>
          </Button>
          {contact ? (
            <Button asChild variant="outline" className="!min-h-[72px] !text-[20px]">
              <a href={`tel:${contact.replace(/[^\d+]/g, '')}`}>
                <Phone size={22} aria-hidden="true" />
                Your emergency contact, {contact}
              </a>
            </Button>
          ) : (
            <p className="small">
              No emergency contact yet.{' '}
              <Link href="/profile" className="link">
                Add one
              </Link>{' '}
              and it appears here.
            </p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
