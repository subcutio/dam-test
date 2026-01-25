/**
 * Notification management utilities
 * Handles creating, storing, and managing notifications
 */

import { Notification } from '@/app/notifications/page';

const NOTIFICATIONS_KEY = 'notifications';

/**
 * Get all notifications from localStorage
 */
export function getNotifications(): Notification[] {
  if (typeof window === 'undefined') return [];
  
  try {
    const saved = localStorage.getItem(NOTIFICATIONS_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (error) {
    console.error('Error reading notifications:', error);
  }
  
  return [];
}

/**
 * Save notifications to localStorage
 */
export function saveNotifications(notifications: Notification[]): void {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(notifications));
    // Dispatch custom event to notify other components
    window.dispatchEvent(new CustomEvent('notificationsUpdated'));
  } catch (error) {
    console.error('Error saving notifications:', error);
  }
}

/**
 * Add a new notification
 */
export function addNotification(notification: Omit<Notification, 'id' | 'timestamp' | 'read'>): void {
  const notifications = getNotifications();
  const newNotification: Notification = {
    ...notification,
    id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date().toISOString(),
    read: false,
  };
  
  // Add to beginning of array (most recent first)
  notifications.unshift(newNotification);
  
  // Keep only last 100 notifications
  if (notifications.length > 100) {
    notifications.splice(100);
  }
  
  saveNotifications(notifications);
}

/**
 * Create a transcript ready notification
 */
export function notifyTranscriptReady(contentId: string, contentTitle: string, contentUrl: string): void {
  addNotification({
    type: 'transcript',
    title: 'Transcript Ready',
    message: `Your transcript for "${contentTitle}" is ready.`,
    actionUrl: contentUrl,
  });
}

/**
 * Create a download ready notification
 */
export function notifyDownloadReady(fileName: string, downloadUrl?: string): void {
  addNotification({
    type: 'download',
    title: 'Download Ready',
    message: `Your download "${fileName}" is ready.`,
    actionUrl: downloadUrl,
  });
}

/**
 * Create a clip added to collection notification
 */
export function notifyClipAdded(clipName: string, movieTitle: string, movieUrl: string): void {
  addNotification({
    type: 'clip',
    title: 'Clip Added to Collection',
    message: `"${clipName}" has been added to "${movieTitle}".`,
    actionUrl: movieUrl,
  });
}

/**
 * Create an upload complete notification
 */
export function notifyUploadComplete(fileName: string, contentUrl?: string): void {
  addNotification({
    type: 'upload',
    title: 'Upload Complete',
    message: `"${fileName}" has been uploaded successfully.`,
    actionUrl: contentUrl,
  });
}

/**
 * Get unread notification count
 */
export function getUnreadCount(): number {
  const notifications = getNotifications();
  return notifications.filter(n => !n.read).length;
}
