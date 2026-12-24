// ============================================
// Maate Web — One notification
// ============================================

'use client';

import { cn } from '@/lib/utils';
import { AlertCircle, Bell, Clock, LucideIcon, Sparkles, UploadCloud } from 'lucide-react';

export type NotificationType =
  | 'reminder'
  | 'ai'
  | 'upload'
  | 'system'
  | 'alert'
  | 'info'
  | 'escalation';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  time: string;
  isUnread: boolean;
  priority?: 'low' | 'medium' | 'high';
}

const icons: Record<NotificationType, LucideIcon> = {
  reminder: Clock,
  ai: Sparkles,
  upload: UploadCloud,
  system: AlertCircle,
  alert: AlertCircle,
  escalation: AlertCircle,
  info: Bell,
};

export function NotificationCard({
  notification: n,
  onClick,
}: {
  notification: Notification;
  onClick?: () => void;
}) {
  const Icon = icons[n.type] || Bell;
  return (
    <button onClick={onClick} className="flex w-full gap-4 py-4 text-left">
      <Icon
        size={21}
        aria-hidden="true"
        className={cn('mt-0.5 flex-none', n.priority === 'high' && 'text-primary')}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-[18px] tracking-[-0.03em]">{n.title}</span>
          <span className="small flex-none">{n.time}</span>
        </span>
        <span className="small block">{n.description}</span>
      </span>
      {n.isUnread && (
        <span className="mt-2 h-2.5 w-2.5 flex-none rounded-full bg-primary">
          <span className="sr-only">Unread</span>
        </span>
      )}
    </button>
  );
}
