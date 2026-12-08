import React, { useState, useEffect, useRef, useCallback } from 'react';
import { notificationService } from '../api/client';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  RefreshCw,
  ShoppingBag,
  AlertTriangle,
  BarChart3,
  Package,
  X
} from 'lucide-react';

const POLL_INTERVAL_MS = 30000;

const NotificationBell = ({ variant = 'dark' }) => {
  const isCream = variant === 'cream';
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionBusyId, setActionBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef(null);

  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError('');
      const res = await notificationService.getAll({ limit: 30 });
      if (res.success) {
        setNotifications(res.data || []);
        setUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : 0);
      }
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Failed to load notifications');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchUnreadCountOnly = useCallback(async () => {
    try {
      const res = await notificationService.getUnreadCount();
      if (res.success && typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // Silently ignore background polling errors
    }
  }, []);

  // Load notifications when dashboard opens & poll periodically
  useEffect(() => {
    fetchNotifications({ silent: true });

    const intervalId = setInterval(() => {
      if (open) {
        fetchNotifications({ silent: true });
      } else {
        fetchUnreadCountOnly();
      }
    }, POLL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [fetchNotifications, fetchUnreadCountOnly, open]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications();
    }
  };

  const handleMarkAsRead = async (id) => {
    try {
      setActionBusyId(id);
      const res = await notificationService.markAsRead(id);
      if (res.success) {
        setNotifications((prev) =>
          prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      setError(err.message || 'Failed to mark notification as read');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      setMarkingAll(true);
      const res = await notificationService.markAllAsRead();
      if (res.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      setError(err.message || 'Failed to mark all notifications as read');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id, wasUnread) => {
    try {
      setActionBusyId(id);
      const res = await notificationService.delete(id);
      if (res.success) {
        setNotifications((prev) => prev.filter((n) => n._id !== id));
        if (wasUnread) {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to delete notification');
    } finally {
      setActionBusyId(null);
    }
  };

  const formatTimestamp = (isoString) => {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  };

  const getTypeMeta = (type) => {
    switch (type) {
      case 'new_order':
        return {
          label: 'New Order',
          color: '#34d399',
          bg: 'rgba(16, 185, 129, 0.15)',
          icon: <ShoppingBag size={15} />
        };
      case 'low_availability':
        return {
          label: 'Low Stock',
          color: '#fbbf24',
          bg: 'rgba(245, 158, 11, 0.15)',
          icon: <Package size={15} />
        };
      case 'high_waste':
        return {
          label: 'High Waste',
          color: '#fb7185',
          bg: 'rgba(244, 63, 94, 0.15)',
          icon: <AlertTriangle size={15} />
        };
      case 'daily_summary':
        return {
          label: 'Daily Summary',
          color: '#818cf8',
          bg: 'rgba(99, 102, 241, 0.15)',
          icon: <BarChart3 size={15} />
        };
      default:
        return {
          label: 'Alert',
          color: 'var(--text-muted)',
          bg: 'var(--bg-elevated)',
          icon: <Bell size={15} />
        };
    }
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        id="notification-bell-btn"
        type="button"
        onClick={handleToggle}
        className="btn btn-secondary btn-sm"
        title="View notifications"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          ...(isCream
            ? {
                background: '#ffffff',
                color: '#2d1810',
                border: `1.5px solid ${unreadCount > 0 ? '#f97316' : '#e7dacb'}`,
                borderRadius: '11px',
                boxShadow: '0 4px 12px -4px rgba(92, 51, 23, 0.1)'
              }
            : {
                borderColor: unreadCount > 0 ? 'rgba(16, 185, 129, 0.4)' : undefined
              })
        }}
      >
        <Bell size={15} color={unreadCount > 0 ? (isCream ? '#ea580c' : '#34d399') : 'currentColor'} />
        <span>Alerts</span>
        {unreadCount > 0 && (
          <span
            id="notification-unread-badge"
            style={{
              background: isCream ? '#ea580c' : 'var(--color-accent-rose)',
              color: '#ffffff',
              fontSize: '0.7rem',
              fontWeight: 700,
              minWidth: '18px',
              height: '18px',
              padding: '0 5px',
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notification-dropdown"
          className={`notification-dropdown-panel ${isCream ? 'notification-dropdown-panel--cream' : ''}`}
          role="dialog"
          aria-label="Notifications panel"
          style={
            isCream
              ? {
                  background: '#ffffff',
                  border: '1px solid rgba(180, 120, 70, 0.2)',
                  color: '#2d1810',
                  boxShadow: '0 22px 48px -12px rgba(92, 51, 23, 0.22)'
                }
              : undefined
          }
        >
          {/* Dropdown Header */}
          <div
            style={{
              padding: '0.85rem 1rem',
              borderBottom: isCream ? '1px solid #f2e6d8' : '1px solid var(--border-subtle)',
              background: isCream ? '#fcf8f2' : 'var(--bg-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              flexShrink: 0
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <Bell size={16} color={isCream ? '#ea580c' : 'var(--color-primary)'} style={{ flexShrink: 0 }} />
              <span style={{ fontWeight: 700, fontSize: '0.95rem', color: isCream ? '#2d1810' : 'var(--text-main)' }}>
                Notifications
              </span>
              {unreadCount > 0 && (
                <span
                  className="badge badge-student"
                  style={
                    isCream
                      ? {
                          fontSize: '0.68rem',
                          padding: '0.15rem 0.5rem',
                          background: '#fff7ed',
                          color: '#c2410c',
                          borderColor: '#fed7aa'
                        }
                      : { fontSize: '0.68rem', padding: '0.15rem 0.5rem' }
                  }
                >
                  {unreadCount} unread
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
              {unreadCount > 0 && (
                <button
                  id="mark-all-read-btn"
                  type="button"
                  onClick={handleMarkAllAsRead}
                  disabled={markingAll}
                  className="btn btn-secondary btn-sm"
                  title="Mark all notifications as read"
                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.73rem' }}
                >
                  <CheckCheck size={13} />
                  <span>{markingAll ? 'Saving...' : 'Mark all read'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchNotifications()}
                disabled={loading}
                className="btn btn-secondary btn-sm"
                title="Refresh notifications"
                aria-label="Refresh notifications"
                style={{ padding: '0.3rem 0.45rem' }}
              >
                <RefreshCw size={13} />
              </button>
              <button
                id="close-notifications-btn"
                type="button"
                onClick={() => setOpen(false)}
                className="btn btn-secondary btn-sm"
                title="Close notifications"
                aria-label="Close notifications"
                style={{ padding: '0.3rem 0.5rem' }}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Error Banner */}
          {error && (
            <div
              style={{
                padding: '0.6rem 1rem',
                background: 'rgba(244, 63, 94, 0.12)',
                color: '#fda4af',
                fontSize: '0.8rem',
                borderBottom: '1px solid var(--border-subtle)',
                flexShrink: 0
              }}
            >
              {error}
            </div>
          )}

          {/* Notification List */}
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {loading && notifications.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: '2.25rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                <Bell size={24} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                <div>No notifications yet.</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)', marginTop: '0.25rem' }}>
                  Automated alerts for orders, low availability, waste, and daily summaries appear here.
                </div>
              </div>
            ) : (
              notifications.map((n) => {
                const meta = getTypeMeta(n.type);
                const isBusy = actionBusyId === n._id;

                return (
                  <div
                    key={n._id}
                    style={{
                      padding: '0.85rem 1rem',
                      borderBottom: isCream ? '1px solid #f4eadf' : '1px solid var(--border-subtle)',
                      background: n.isRead
                        ? 'transparent'
                        : isCream
                        ? '#fffaf2'
                        : 'rgba(16, 185, 129, 0.05)',
                      display: 'flex',
                      gap: '0.75rem',
                      alignItems: 'flex-start',
                      transition: 'background var(--transition-fast)'
                    }}
                  >
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: 'var(--radius-sm)',
                        background: meta.bg,
                        color: meta.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '2px'
                      }}
                    >
                      {meta.icon}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            color: meta.color
                          }}
                        >
                          {meta.label}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                          {formatTimestamp(n.createdAt)}
                        </span>
                      </div>

                      <div
                        style={{
                          fontWeight: n.isRead ? 500 : 700,
                          fontSize: '0.88rem',
                          color: isCream ? '#2d1810' : 'var(--text-main)',
                          marginBottom: '0.25rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem'
                        }}
                      >
                        {!n.isRead && (
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              background: 'var(--color-primary)',
                              flexShrink: 0
                            }}
                          />
                        )}
                        <span style={{ wordBreak: 'break-word', lineHeight: 1.35 }}>{n.title}</span>
                      </div>

                      <p
                        style={{
                          fontSize: '0.8rem',
                          color: isCream ? '#5c3d2e' : 'var(--text-muted)',
                          lineHeight: 1.4,
                          marginBottom: '0.45rem',
                          wordBreak: 'break-word'
                        }}
                      >
                        {n.message}
                      </p>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        {!n.isRead && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleMarkAsRead(n._id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--color-primary)',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: 0
                            }}
                          >
                            <Check size={12} />
                            <span>Mark as read</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(n._id, !n.isRead)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-dim)',
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.2rem',
                            padding: 0
                          }}
                          title="Delete notification"
                        >
                          <Trash2 size={12} />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
