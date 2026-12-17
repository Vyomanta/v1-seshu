'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { NotificationCategory } from '@/types/customer-dashboard';
import { apiRequest } from '@/lib/client/api';
import './notifications-luxury.css';

interface ApiNotification {
  id: string;
  category: string;
  type: 'message' | 'order' | 'vault';
  title: string;
  description: string;
  timestamp: string;
  unread: boolean;
  actionPath?: string | null;
}

interface NotificationsTabProps {
  onNavigateToTab?: (tab: 'earnings' | 'orders' | 'shopkeepers') => void;
  onUnreadCountChange?: (count: number) => void;
}

export default function NotificationsTab({
  onNavigateToTab,
  onUnreadCountChange,
}: NotificationsTabProps) {
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [activeCategory, setActiveCategory] = useState<NotificationCategory>('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<ApiNotification[], { unreadCount?: number }>(
        '/api/v1/notifications'
      );
      setNotifications(res.data);
      onUnreadCountChange?.(res.meta?.unreadCount ?? res.data.filter((n) => n.unread).length);
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const markAllAsRead = async () => {
    await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    onUnreadCountChange?.(0);
  };

  const toggleReadStatus = async (notif: ApiNotification) => {
    const nextIsRead = notif.unread;
    await apiRequest(`/api/v1/notifications/${notif.id}/read`, {
      method: 'PATCH',
      body: { isRead: nextIsRead },
    });
    setNotifications((prev) => {
      const updated = prev.map((n) =>
        n.id === notif.id ? { ...n, unread: !nextIsRead } : n
      );
      onUnreadCountChange?.(updated.filter((n) => n.unread).length);
      return updated;
    });
  };

  const filteredNotifications = notifications.filter((n) => {
    if (activeCategory === 'messages') return n.type === 'message';
    if (activeCategory === 'orders') return n.type === 'order' || n.type === 'vault';
    return true;
  });

  return (
    <div className="customer-notifications-module">
      <div className="notifications-filter-bar">
        <div className="notif-category-pills">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`notif-pill ${activeCategory === 'all' ? 'active' : ''}`}
          >
            All Alerts ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('messages')}
            className={`notif-pill ${activeCategory === 'messages' ? 'active' : ''}`}
          >
            💬 Messages ({notifications.filter((n) => n.type === 'message').length})
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('orders')}
            className={`notif-pill ${activeCategory === 'orders' ? 'active' : ''}`}
          >
            📦 Order &amp; Vault Alerts ({notifications.filter((n) => n.type !== 'message').length})
          </button>
        </div>

        <div className="notif-actions">
          {unreadCount > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void markAllAsRead()}>
              ✓ Mark All Read ({unreadCount})
            </button>
          )}
        </div>
      </div>

      <div className="dashboard-card">
        <div className="dashboard-card-header">
          <div>
            <h3 className="dashboard-card-title">DISPATCH &amp; CONCIERGE FEED</h3>
            <p className="card-sub-hint">Real-time database alerts scoped strictly to your vault account</p>
          </div>
          <span className="status-chip vault">
            {unreadCount > 0 ? `${unreadCount} Unread Alerts` : 'All Alerts Cleared'}
          </span>
        </div>

        <div className="notifications-feed-list">
          {loading ? (
            <div className="notif-empty-state"><p>Loading notifications...</p></div>
          ) : filteredNotifications.length === 0 ? (
            <div className="notif-empty-state">
              <span className="notif-empty-icon">🔔</span>
              <p>No alerts in this category.</p>
            </div>
          ) : (
            filteredNotifications.map((notif) => (
              <div key={notif.id} className={`notif-item-row ${notif.unread ? 'unread' : 'read'}`}>
                <div className={`notif-icon-box ${notif.type}`}>
                  {notif.type === 'message' ? '💬' : notif.type === 'vault' ? '🛡️' : '📦'}
                </div>
                <div className="notif-content-area">
                  <div className="notif-top-line">
                    <h4 className="notif-title">
                      {notif.title}
                      {notif.unread && <span className="unread-dot" />}
                    </h4>
                    <span className="notif-timestamp">{notif.timestamp}</span>
                  </div>
                  <p className="notif-description">{notif.description}</p>
                  <div className="notif-footer-actions">
                    {onNavigateToTab && (
                      <button
                        type="button"
                        className="notif-action-btn"
                        onClick={() =>
                          onNavigateToTab(notif.type === 'message' ? 'shopkeepers' : 'orders')
                        }
                      >
                        View Details →
                      </button>
                    )}
                    <button
                      type="button"
                      className="notif-mark-read-btn"
                      onClick={() => void toggleReadStatus(notif)}
                    >
                      {notif.unread ? 'Mark as read' : 'Mark as unread'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
