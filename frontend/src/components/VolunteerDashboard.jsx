import { useCallback, useEffect, useState } from 'react';
import { apiJson } from '../services/api';
import { buildDirectionsUrl, getFoodImage } from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import FoodMapExplorer from './FoodMapExplorer';
import LocationPicker from './LocationPicker';
import NotificationCenter, { ToastStack } from './NotificationCenter';
import ProfileSettingsPanel from './ProfileSettingsPanel';
import { QrScannerPanel } from './QrCodeModal';
import TopbarProfileMenu from './TopbarProfileMenu';
import './VolunteerDashboard.css';

const VOLUNTEER_TABS = [
  { id: 'dispatch', icon: 'bi-truck', label: 'Dispatch Queue' },
  { id: 'scanner', icon: 'bi-qr-code-scan', label: 'QR Verification' },
  { id: 'radar', icon: 'bi-broadcast-pin', label: 'Live Radar' },
  { id: 'profile', icon: 'bi-person-gear', label: 'Profile & Radius' },
];

export default function VolunteerDashboard({
  user,
  onLogout,
  onUserUpdate,
  notifications = [],
  unreadCount = 0,
  notifLoading = false,
  onRefreshNotifications,
  onMarkRead,
  onMarkAllRead,
  toasts = [],
  onDismissToast,
  onShowToast,
  liveSignal = 0,
}) {
  const [tab, setTab] = useState('dispatch');
  const [tasks, setTasks] = useState([]);
  const [nearbyDrops, setNearbyDrops] = useState([]);
  const [qrHistory, setQrHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [userLocation, setUserLocation] = useState({
    latitude: user?.latitude ?? 12.9784,
    longitude: user?.longitude ?? 77.6408,
    city: user?.city || 'Bengaluru',
    locality: user?.locality || 'Indiranagar',
  });

  const serviceRadiusKm = user?.serviceRadiusKm;

  const loadVolunteerData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (userLocation.latitude != null && userLocation.longitude != null) {
        params.set('lat', String(userLocation.latitude));
        params.set('lng', String(userLocation.longitude));
      }
      if (serviceRadiusKm) {
        params.set('radiusKm', String(serviceRadiusKm));
      }
      params.set('sortBy', 'EXPIRING_SOON');

      const [tasksData, dropsData, qrData] = await Promise.all([
        apiJson('/api/food-requests/volunteer-tasks').catch(() => []),
        apiJson(`/api/donations/available?${params.toString()}`).catch(() => []),
        apiJson('/api/qr/my-history').catch(() => []),
      ]);

      setTasks(Array.isArray(tasksData) ? tasksData : []);
      setNearbyDrops(Array.isArray(dropsData) ? dropsData : []);
      setQrHistory(Array.isArray(qrData) ? qrData : []);
    } catch (err) {
      onShowToast?.({
        title: 'Sync issue',
        message: err.message || 'Unable to load volunteer tasks.',
        type: 'EXPIRY_WARNING',
      });
    } finally {
      setLoading(false);
    }
  }, [userLocation.latitude, userLocation.longitude, serviceRadiusKm, onShowToast]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadVolunteerData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadVolunteerData, liveSignal]);

  const completeHandover = async (requestId) => {
    setBusyId(requestId);
    try {
      await apiJson(`/api/food-requests/${requestId}/complete`, {
        method: 'PUT',
      });
      onShowToast?.({
        title: 'Delivery Completed!',
        message: 'Thank you for bridging surplus food to the community.',
        type: 'PICKUP_COMPLETED',
      });
      await loadVolunteerData();
      onRefreshNotifications?.();
    } catch (err) {
      onShowToast?.({
        title: 'Action failed',
        message: err.message,
        type: 'REQUEST_REJECTED',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="vol-layout">
      <header className="vol-header">
        <div className="vol-brand">
          <div className="vol-logo">F</div>
          <div>
            <strong>FoodBridge</strong>
            <span>Volunteer Logistics Hub</span>
          </div>
        </div>

        <nav className="vol-nav-tabs" aria-label="Volunteer navigation">
          {VOLUNTEER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`vol-nav-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              <i className={`bi ${t.icon}`} />
              <span>{t.label}</span>
              {t.id === 'dispatch' && tasks.length > 0 && (
                <span className="vol-tab-badge">{tasks.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="vol-header-right">
          <NotificationCenter
            notifications={notifications}
            unreadCount={unreadCount}
            loading={notifLoading}
            onRefresh={onRefreshNotifications}
            onMarkRead={onMarkRead}
            onMarkAllRead={onMarkAllRead}
            onNotificationClick={() => setTab('dispatch')}
          />
          <TopbarProfileMenu
            user={user}
            onOpenProfile={() => setTab('profile')}
            onLogout={onLogout}
          />
        </div>
      </header>

      <main className="vol-content">
        <section className="vol-hero">
          <div>
            <span className="vol-eyebrow">FOODBRIDGE / VOLUNTEER DISPATCH</span>
            <h1>
              {tab === 'dispatch' && 'Active Rescue Missions'}
              {tab === 'scanner' && 'Pickup & Delivery QR Verification'}
              {tab === 'radar' && 'Live Surplus Food Radar'}
              {tab === 'profile' && 'Volunteer Profile & Service Radius'}
            </h1>
            <p>
              Coordinate approved pickups between donors and receivers before expiry
              countdowns reach zero.
            </p>
          </div>
          <button
            type="button"
            className="vol-refresh-btn"
            onClick={loadVolunteerData}
            disabled={loading}
          >
            <i className="bi bi-arrow-clockwise" /> {loading ? 'Refreshing...' : 'Refresh Dispatch'}
          </button>
        </section>

        {tab === 'dispatch' && (
          <>
            <section className="vol-location-bar">
              <LocationPicker
                compact
                label="Your Dispatch Position"
                value={userLocation}
                onChange={setUserLocation}
              />
            </section>

            <section className="vol-stats">
              <div className="vol-stat-card">
                <span>Active pickups waiting</span>
                <strong>{tasks.length}</strong>
              </div>
              <div className="vol-stat-card">
                <span>Active surplus drops nearby</span>
                <strong>{nearbyDrops.length}</strong>
              </div>
              <div className="vol-stat-card">
                <span>QR scans verified</span>
                <strong>{qrHistory.filter((q) => q.status === 'USED').length}</strong>
              </div>
            </section>

            <section className="vol-section">
              <div className="vol-section-head">
                <h2><i className="bi bi-truck" /> Approved &amp; In-Transit Pickups</h2>
                <p>Verify Pickup QR at donor handover and mark delivery completed upon drop-off.</p>
              </div>

              {loading ? (
                <div className="vol-empty">Loading dispatch queue...</div>
              ) : tasks.length === 0 ? (
                <div className="vol-empty">
                  <i className="bi bi-check-circle" />
                  <h3>No pending pickup dispatches</h3>
                  <p>Approved requests from donors and receivers will appear here automatically.</p>
                </div>
              ) : (
                <div className="vol-grid">
                  {tasks.map((task) => (
                    <article className="vol-card" key={task.id}>
                      <div className="vol-card-top">
                        <img src={getFoodImage(task)} alt={task.foodName} />
                        <div>
                          <div className="vol-card-badges">
                            <span className="vol-cat">{task.category}</span>
                            <span className={`vol-stage-pill ${String(task.status || '').toLowerCase()}`}>
                              {task.status === 'COLLECTED' ? 'IN TRANSIT' : 'READY FOR PICKUP'}
                            </span>
                          </div>
                          <h3>{task.foodName}</h3>
                          <strong>
                            {task.requestedQuantity} {task.unit}
                          </strong>
                        </div>
                      </div>

                      <ExpiryCountdown expiryAt={task.expiryAt} />

                      <div className="vol-route-box">
                        <div>
                          <small>FROM DONOR</small>
                          <strong>{task.donorName}</strong>
                          <span>{task.pickupAddress}</span>
                        </div>
                        <div>
                          <small>TO {task.receiverRole || 'RECEIVER'}</small>
                          <strong>{task.receiverName}</strong>
                          <span>{task.receiverPhone || 'Verified account'}</span>
                        </div>
                      </div>

                      {task.pickupQrToken && (
                        <div className="vol-qr-chip">
                          <i className="bi bi-qr-code" />
                          <span>Pickup QR: <code>{task.pickupQrToken}</code> ({task.pickupQrStatus})</span>
                        </div>
                      )}

                      <div className="vol-card-actions">
                        <a
                          href={buildDirectionsUrl(task)}
                          target="_blank"
                          rel="noreferrer"
                          className="vol-dir-btn"
                        >
                          <i className="bi bi-sign-turn-right-fill" /> Navigate
                        </a>
                        <button
                          type="button"
                          className="vol-complete-btn"
                          disabled={busyId === task.id}
                          onClick={() => completeHandover(task.id)}
                        >
                          {busyId === task.id ? 'Saving...' : 'Complete Handover ✓'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'scanner' && (
          <section className="vol-section">
            <QrScannerPanel
              title="Volunteer Pickup & Distribution QR Scanner"
              onVerified={() => {
                loadVolunteerData();
                onRefreshNotifications?.();
              }}
            />

            <div className="vol-qr-log-panel">
              <h3>Recent QR Verifications ({qrHistory.length})</h3>
              {qrHistory.length === 0 ? (
                <p className="vol-muted">No QR verifications logged yet.</p>
              ) : (
                <div className="vol-qr-log-list">
                  {qrHistory.map((q) => (
                    <div key={q.id} className="vol-qr-log-row">
                      <div>
                        <strong>{q.foodName} ({q.stage})</strong>
                        <span>Token: <code>{q.token}</code></span>
                      </div>
                      <span className={`fb-qr-status ${String(q.status || '').toLowerCase()}`}>
                        {q.status}
                      </span>
                      <small>{q.verifiedAt ? new Date(q.verifiedAt).toLocaleString() : 'Active'}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'radar' && (
          <section className="vol-section">
            <LocationPicker
              compact
              label="Radar Reference Location"
              value={userLocation}
              onChange={setUserLocation}
            />
            <div style={{ marginTop: '16px' }}>
              <FoodMapExplorer
                donations={nearbyDrops}
                userLocation={userLocation}
                radiusKm={user?.serviceRadiusKm ?? 25}
              />
            </div>
          </section>
        )}

        {tab === 'profile' && (
          <ProfileSettingsPanel
            user={user}
            onProfileSaved={(updated) => {
              onUserUpdate?.(updated);
              setUserLocation((prev) => ({
                ...prev,
                latitude: updated.latitude ?? prev.latitude,
                longitude: updated.longitude ?? prev.longitude,
                city: updated.city ?? prev.city,
                locality: updated.locality ?? prev.locality,
              }));
            }}
          />
        )}
      </main>

      <ToastStack toasts={toasts} onDismiss={onDismissToast} />
    </div>
  );
}
