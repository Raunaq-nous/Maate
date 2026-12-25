// ============================================
// Web push — reminders on a phone that has the web app installed
// ============================================

import * as webpush from 'web-push';

// The server posts to this address, so only the browsers' own push services are allowed
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;

export function isPushSubscription(token: string): boolean {
  try {
    const { endpoint, keys } = JSON.parse(token);
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.test(url.hostname) && !!keys?.p256dh && !!keys?.auth;
  } catch {
    return false;
  }
}

/** True when the browser has forgotten this subscription and it should not be used again. */
export async function sendWebPush(token: string, message: { title: string; body: string; url: string }) {
  const publicKey = process.env['VAPID_PUBLIC_KEY'];
  const privateKey = process.env['VAPID_PRIVATE_KEY'];
  const subject = process.env['VAPID_SUBJECT'];
  if (!publicKey || !privateKey || !subject) throw new Error('VAPID keys are not set');
  try {
    await webpush.sendNotification(JSON.parse(token), JSON.stringify(message), {
      vapidDetails: { subject, publicKey, privateKey },
      TTL: 3600,
      urgency: 'high',
    });
    return false;
  } catch (err: any) {
    if (err?.statusCode === 404 || err?.statusCode === 410) return true;
    throw err;
  }
}
