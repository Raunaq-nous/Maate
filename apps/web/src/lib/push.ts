// ============================================
// Maate — Reminders on this phone, also when the app is closed
// ============================================

import apiClient from '@/lib/api';

export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported' | 'not-set-up';

const registration = () => navigator.serviceWorker.getRegistration();

export async function pushState(): Promise<PushState> {
  const iPhone = /iPhone|iPad/.test(navigator.userAgent);
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    // Safari only allows it for an app on the home screen
    return iPhone ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await (await registration())?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

export async function turnOnPush(): Promise<PushState> {
  // Safari wants the question right after the tap, so ask before anything else
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const { data } = await apiClient.get('/notifications/web-key');
  if (!data.key) return 'not-set-up';
  const reg = (await registration()) ?? (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: data.key,
  });
  await apiClient.post('/notifications/register-device', {
    pushToken: JSON.stringify(sub),
    deviceType: 'web',
  });
  return 'on';
}

export async function turnOffPush(): Promise<PushState> {
  await (await (await registration())?.pushManager.getSubscription())?.unsubscribe();
  return 'off';
}
