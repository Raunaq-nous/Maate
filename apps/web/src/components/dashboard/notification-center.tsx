// ============================================
// Maate Web — NotificationCenter
// Unified health communication hub
// ============================================

'use client';

import { Choices } from '@/components/kitchen/kit';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RowsSkeleton } from '@/components/ui/skeleton';
import apiClient from '@/lib/api';
import { Bell, CheckCheck, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Notification, NotificationCard, NotificationType } from './notification-card';

function formatRelativeTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  } catch {
    return 'Recent';
  }
}

function mapDbTypeToUiType(type: string): NotificationType {
  const t = (type || '').toUpperCase();
  if (t === 'REMINDER') return 'reminder';
  if (t === 'ALERT' || t === 'ESCALATION') return 'alert';
  if (t === 'SYSTEM') return 'system';
  if (t === 'INFO') return 'info';
  return 'info';
}

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<any[]>('/notifications/history');
      const mapped: Notification[] = (res.data || []).map((n) => ({
        id: n.id,
        type: mapDbTypeToUiType(n.type),
        title: n.title,
        description: n.body,
        time: formatRelativeTime(n.createdAt),
        isUnread: !n.readAt && n.status !== 'READ',
        priority: n.type === 'ALERT' || n.type === 'ESCALATION' ? 'high' : 'medium',
      }));
      setNotifications(mapped);
    } catch (err) {
      console.warn('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000); // Polling every 30s
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  const unreadCount = notifications.filter((n) => n.isUnread).length;

  const markAllRead = async () => {
    try {
      setNotifications((prev) => prev.map((n) => ({ ...n, isUnread: false })));
      await apiClient.post('/notifications/read-all');
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const markRead = async (id: string) => {
    try {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isUnread: false } : n)));
      await apiClient.post(`/notifications/${id}/read`);
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'ai') return n.type === 'ai' || n.title.toLowerCase().includes('ai');
    if (filter === 'updates') return n.type === 'alert' || n.type === 'info' || n.type === 'system';
    return true;
  });

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button className="icon-btn" aria-label={`Notifications, ${unreadCount} unread`}>
          <Bell size={20} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[13px] leading-none text-primary-foreground">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(420px,94vw)] p-0">
        <div className="flex items-start justify-between gap-3 px-6 pt-5">
          <div>
            <h3 className="h2">Notifications</h3>
            <p className="small mt-1">{unreadCount} Unread Alerts</p>
          </div>
          <div className="flex">
            <button
              className="icon-btn disabled:opacity-40"
              onClick={markAllRead}
              title="Mark all as read"
              aria-label="Mark all as read"
              disabled={unreadCount === 0}
            >
              <CheckCheck size={20} />
            </button>
            <Link
              href="/reminders#alerts"
              className="icon-btn"
              aria-label="When Maate may disturb you"
              onClick={() => setIsOpen(false)}
            >
              <Settings2 size={20} />
            </Link>
          </div>
        </div>
        <Choices
          label="Show"
          className="px-6 pb-4 pt-4"
          options={[
            { id: 'all', label: 'All' },
            { id: 'ai', label: 'AI' },
            { id: 'updates', label: 'Updates' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="max-h-[50vh] overflow-y-auto px-6">
          {loading && notifications.length === 0 ? (
            <RowsSkeleton n={2} />
          ) : filteredNotifications.length > 0 ? (
            <div className="rows">
              {filteredNotifications.map((n) => (
                <NotificationCard key={n.id} notification={n} onClick={() => markRead(n.id)} />
              ))}
            </div>
          ) : (
            <div className="border-y border-line py-8">
              <p className="h3">All caught up!</p>
              <p className="small mt-1">No new clinical alerts at the moment.</p>
            </div>
          )}
        </div>
        <div className="px-6 pb-5 pt-4">
          <button className="link min-h-[40px]" onClick={fetchNotifications}>
            Refresh Notifications
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
