const preferenceKey = (userId: string) => `yt_admin_alert_notifications:${userId}`;

export function readAdminAlertNotifications(userId?: string): boolean {
  if (!userId) return false;
  try { return localStorage.getItem(preferenceKey(userId)) === 'on'; } catch { return false; }
}

export function writeAdminAlertNotifications(userId: string, enabled: boolean): void {
  try { localStorage.setItem(preferenceKey(userId), enabled ? 'on' : 'off'); } catch {}
  window.dispatchEvent(new Event('yt-admin-alert-notification-preference'));
}
