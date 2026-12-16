import { useCallback, useEffect, useRef, useState } from 'react';
import { apiJson } from '../services/api';
import { formatRelativeTime } from '../utils/foodMedia';
import './NotificationCenter.css';

const TYPE_META = {
  NEW_FOOD_AVAILABLE: { icon: 'bi-stars', tone: 'green' },
  REQUEST_RECEIVED: { icon: 'bi-inbox-fill', tone: 'blue' },
  REQUEST_APPROVED: { icon: 'bi-check-circle-fill', tone: 'green' },
  REQUEST_REJECTED: { icon: 'bi-x-circle-fill', tone: 'red' },
  EXPIRY_WARNING: { icon: 'bi-alarm-fill', tone: 'amber' },
  DONATION_POSTED: { icon: 'bi-bag-heart-fill', tone: 'green' },
  PICKUP_COMPLETED: { icon: 'bi-award-fill', tone: 'purple' },
  SYSTEM: { icon: 'bi-bell-fill', tone: 'blue' },
};

export function ToastStack({ toasts = [], onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="fb-toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const meta = TYPE_META[toast.type] || TYPE_META.SYSTEM;
        return (
          <div key={toast.id} className={`fb-toast fb-toast-${meta.tone}`}>
            <div className="fb-toast-icon">
              <i className={`bi ${meta.icon}`} />
            </div>
            <div className="fb-toast-body">
              <strong>{toast.title}</strong>
              <p>{toast.message}</p>
            </div>
            <button
              type="button"
              className="fb-toast-close"
              onClick={() => onDismiss?.(toast.id)}
              aria-label="Dismiss notification"
            >
              <i className="bi bi-x-lg" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default function NotificationCenter({
  notifications = [],
  unreadCount = 0,
  loading = false,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  onNotificationClick,
  onViewDetails,
  onRequestFood,
}) {
  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState('ALL');
  const [smsLogs, setSmsLogs] = useState([]);
  const [smsLoading, setSmsLoading] = useState(false);
  const [browserPermission, setBrowserPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const panelRef = useRef(null);

  const loadSmsLogs = useCallback(async () => {
    setSmsLoading(true);
    try {
      const data = await apiJson('/api/notifications/sms');
      setSmsLogs(Array.isArray(data) ? data : []);
    } catch {
      setSmsLogs([]);
    } finally {
      setSmsLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      if (onRefresh) onRefresh();
      loadSmsLogs();
    }
  };

  const requestPushPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore browser permission errors
    }
  };

  return (
    <div className="fb-notif-wrap" ref={panelRef}>
      <button
        type="button"
        className={`fb-notif-bell ${unreadCount > 0 ? 'has-unread' : ''}`}
        onClick={toggleOpen}
        aria-label={`Notifications (${unreadCount} unread)`}
        title="Notifications & Expiry Alerts"
      >
        <i className="bi bi-bell-fill" />
        {unreadCount > 0 && (
          <span className="fb-notif-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fb-notif-dropdown" role="dialog" aria-label="Notifications">
          <div className="fb-notif-header">
            <div>
              <strong>Notifications</strong>
              <span>{unreadCount} unread alert{unreadCount === 1 ? '' : 's'}</span>
            </div>
            <div className="fb-notif-header-actions">
              {browserPermission === 'default' && (
                <button
                  type="button"
                  className="fb-notif-link"
                  onClick={requestPushPermission}
                  title="Enable browser desktop alerts"
                >
                  <i className="bi bi-broadcast" /> Desktop Alerts
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="fb-notif-link"
                  onClick={onMarkAllRead}
                >
                  Mark all read
                </button>
              )}
            </div>
          </div>

          <div className="fb-notif-filter-row">
            <button
              type="button"
              className={filterMode === 'ALL' ? 'active' : ''}
              onClick={() => setFilterMode('ALL')}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={filterMode === 'UNREAD' ? 'active' : ''}
              onClick={() => setFilterMode('UNREAD')}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              className={filterMode === 'SMS' ? 'active' : ''}
              onClick={() => {
                setFilterMode('SMS');
                loadSmsLogs();
              }}
            >
              <i className="bi bi-phone-vibrate" /> Phone SMS ({smsLogs.length})
            </button>
            {browserPermission === 'granted' && (
              <span className="fb-notif-push-on">
                <i className="bi bi-check-circle-fill" /> Push On
              </span>
            )}
          </div>

          <div className="fb-notif-list">
            {filterMode === 'SMS' ? (
              smsLoading && smsLogs.length === 0 ? (
                <div className="fb-notif-empty">
                  <i className="bi bi-arrow-repeat spin" />
                  <p>Loading phone SMS logs...</p>
                </div>
              ) : smsLogs.length === 0 ? (
                <div className="fb-notif-empty">
                  <i className="bi bi-phone" />
                  <strong>No SMS alerts yet</strong>
                  <p>
                    Phone notifications are sent automatically when nearby food becomes available or requests are accepted/rejected.
                  </p>
                </div>
              ) : (
                smsLogs.slice(0, 25).map((sms) => (
                  <div key={`sms-${sms.id}`} className="fb-notif-item">
                    <span
                      className={`fb-notif-icon ${
                        sms.eventType === 'REQUEST_REJECTED'
                          ? 'tone-red'
                          : sms.eventType === 'REQUEST_ACCEPTED'
                          ? 'tone-green'
                          : 'tone-blue'
                      }`}
                    >
                      <i className="bi bi-chat-dots-fill" />
                    </span>
                    <div className="fb-notif-text">
                      <div className="fb-notif-title-row">
                        <strong>
                          {sms.eventType?.replace(/_/g, ' ')} · {sms.phoneNumber}
                        </strong>
                        <small>{formatRelativeTime(sms.createdAt)}</small>
                      </div>
                      <p>{sms.message}</p>
                      <small style={{ color: '#146b3e', fontWeight: 700, fontSize: '10px' }}>
                        {sms.deliveryStatus} ({sms.provider})
                      </small>
                    </div>
                  </div>
                ))
              )
            ) : loading && notifications.length === 0 ? (
              <div className="fb-notif-empty">
                <i className="bi bi-arrow-repeat spin" />
                <p>Checking live updates...</p>
              </div>
            ) : notifications.filter((n) => filterMode === 'ALL' || !n.read).length === 0 ? (
              <div className="fb-notif-empty">
                <i className="bi bi-check2-all" />
                <strong>All caught up!</strong>
                <p>Expiry warnings, incoming requests, and approvals appear here.</p>
              </div>
            ) : (
              notifications
                .filter((n) => filterMode === 'ALL' || !n.read)
                .slice(0, 25)
                .map((item) => {
                  const meta = TYPE_META[item.type] || TYPE_META.SYSTEM;
                  const showFoodActions =
                    item.type === 'NEW_FOOD_AVAILABLE' &&
                    item.relatedDonationId &&
                    (onViewDetails || onRequestFood);
                  return (
                    <div
                      key={item.id}
                      className={`fb-notif-item ${item.read ? 'is-read' : 'is-unread'}`}
                      onClick={() => {
                        if (!item.read && onMarkRead) {
                          onMarkRead(item.id);
                        }
                        onNotificationClick?.(item);
                        setOpen(false);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (!item.read && onMarkRead) onMarkRead(item.id);
                          onNotificationClick?.(item);
                          setOpen(false);
                        }
                      }}
                    >
                      <span className={`fb-notif-icon tone-${meta.tone}`}>
                        <i className={`bi ${meta.icon}`} />
                      </span>
                      <div className="fb-notif-text">
                        <div className="fb-notif-title-row">
                          <strong>{item.title}</strong>
                          <small>{formatRelativeTime(item.createdAt)}</small>
                        </div>
                        <p>{item.message}</p>
                        {showFoodActions && (
                          <div className="fb-notif-cta-row">
                            {onViewDetails && (
                              <button
                                type="button"
                                className="fb-notif-cta"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!item.read) onMarkRead?.(item.id);
                                  onViewDetails(item);
                                  setOpen(false);
                                }}
                              >
                                View Details
                              </button>
                            )}
                            {onRequestFood && (
                              <button
                                type="button"
                                className="fb-notif-cta primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!item.read) onMarkRead?.(item.id);
                                  onRequestFood(item);
                                  setOpen(false);
                                }}
                              >
                                Request Food
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {!item.read && <span className="fb-notif-dot" />}
                    </div>
                  );
                })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
