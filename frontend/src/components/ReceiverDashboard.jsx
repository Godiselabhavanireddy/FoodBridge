import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildDirectionsUrl,
  calculateDistanceKm,
  DEFAULT_FOOD_IMAGE,
  getFoodImage,
} from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import FoodMapExplorer from './FoodMapExplorer';
import LocationPicker from './LocationPicker';
import NotificationCenter, { ToastStack } from './NotificationCenter';
import ProfileSettingsPanel from './ProfileSettingsPanel';
import { QrScannerPanel, QrTokenCard } from './QrCodeModal';
import ReportUserModal from './ReportUserModal';
import TopbarProfileMenu from './TopbarProfileMenu';
import './ReceiverDashboard.css';

const API = '';

const RECEIVER_TABS = [
  { id: 'browse', icon: 'bi-basket2-fill', label: 'Available Food' },
  { id: 'allocations', icon: 'bi-box2-heart-fill', label: 'NGO Allocations' },
  { id: 'requests', icon: 'bi-clock-history', label: 'My Requests' },
  { id: 'qr', icon: 'bi-qr-code-scan', label: 'QR Collection' },
  { id: 'profile', icon: 'bi-person-gear', label: 'Profile & Location' },
];

const CATEGORY_FILTERS = [
  'ALL',
  'COOKED FOOD',
  'FRUITS',
  'VEGETABLES',
  'BAKERY',
  'PACKAGED FOOD',
  'GROCERIES',
];

function FoodImage({ donation }) {
  const computedSrc = getFoodImage(donation);
  const [fallbackStep, setFallbackStep] = useState(0);

  const imageSrc = fallbackStep === 0 ? computedSrc : DEFAULT_FOOD_IMAGE;
  const imageFailed = fallbackStep >= 2;

  const handleImageError = () => {
    setFallbackStep((step) => (computedSrc === DEFAULT_FOOD_IMAGE ? 2 : step + 1));
  };

  return (
    <div className="receiver-food-image-wrap">
      {!imageFailed ? (
        <img
          src={imageSrc}
          alt={donation.foodName || 'Donated food'}
          className="receiver-food-image"
          loading="lazy"
          onError={handleImageError}
        />
      ) : (
        <div className="receiver-image-placeholder">
          <i className="bi bi-basket2-fill" />
          <p>Fresh surplus food</p>
        </div>
      )}

      <span className="receiver-food-image-tag">
        <span /> {donation.category || 'Fresh Donation'}
      </span>

      {donation.computedDistance != null && (
        <span className="receiver-food-dist-tag">
          <i className="bi bi-geo-alt-fill" /> {donation.computedDistance} km
        </span>
      )}
    </div>
  );
}

function ReceiverDashboard({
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
  const [tab, setTab] = useState('browse');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [donations, setDonations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [qrHistory, setQrHistory] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [messages, setMessages] = useState({});
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState(null);
  const [handoverId, setHandoverId] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  // Discovery, Location & Filter State
  const [viewMode, setViewMode] = useState('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('EXPIRING_SOON');
  const [radiusKm, setRadiusKm] = useState(user?.serviceRadiusKm ?? 0);
  const [userLocation, setUserLocation] = useState({
    latitude: user?.latitude ?? 12.9784,
    longitude: user?.longitude ?? 77.6408,
    city: user?.city || 'Bengaluru',
    locality: user?.locality || 'Indiranagar',
  });
  const [nowTick, setNowTick] = useState(() => Date.now());
  const cardRefs = useRef({});

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('foodbridgeToken')}`,
    'Content-Type': 'application/json',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotice('');

    try {
      const params = new URLSearchParams();
      if (userLocation.latitude != null && userLocation.longitude != null) {
        params.set('lat', String(userLocation.latitude));
        params.set('lng', String(userLocation.longitude));
      }
      if (radiusKm > 0) {
        params.set('radiusKm', String(radiusKm));
      }
      if (categoryFilter !== 'ALL') {
        params.set('category', categoryFilter);
      }
      params.set('sortBy', sortBy);

      const [donationResponse, requestResponse, allocResponse, qrResponse] =
        await Promise.all([
          fetch(`${API}/api/donations/available?${params.toString()}`, {
            headers: getHeaders(),
          }),
          fetch(`${API}/api/food-requests/my-requests`, {
            headers: getHeaders(),
          }),
          fetch(`${API}/api/receiver/allocations`, {
            headers: getHeaders(),
          }),
          fetch(`${API}/api/qr/my-history`, {
            headers: getHeaders(),
          }),
        ]);

      if (donationResponse.status === 401 || requestResponse.status === 401) {
        window.dispatchEvent(new CustomEvent('foodbridge:auth-expired'));
        return;
      }

      if (!donationResponse.ok || !requestResponse.ok) {
        throw new Error('Unable to load dashboard data. Please check your session.');
      }

      const donationData = await donationResponse.json();
      const requestData = await requestResponse.json();
      const allocData = allocResponse.ok ? await allocResponse.json() : [];
      const qrData = qrResponse.ok ? await qrResponse.json() : [];

      setDonations(Array.isArray(donationData) ? donationData : []);
      setRequests(Array.isArray(requestData) ? requestData : []);
      setAllocations(Array.isArray(allocData) ? allocData : []);
      setQrHistory(Array.isArray(qrData) ? qrData : []);
    } catch (error) {
      setNotice(error.message || 'Unable to connect to the backend.');
    } finally {
      setLoading(false);
    }
  }, [
    userLocation.latitude,
    userLocation.longitude,
    radiusKm,
    categoryFilter,
    sortBy,
  ]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(id);
  }, [loadData, liveSignal]);

  const enrichedDonations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return donations
      .map((d) => {
        const computedDistance =
          d.distanceKm ??
          calculateDistanceKm(
            userLocation.latitude,
            userLocation.longitude,
            d.latitude,
            d.longitude
          );
        const expiryMs = d.expiryAt ? new Date(d.expiryAt).getTime() : null;
        const isExpired = expiryMs != null && expiryMs <= nowTick;

        return {
          ...d,
          computedDistance,
          isExpired,
        };
      })
      .filter((d) => {
        if (!q) return true;
        return (
          String(d.foodName || '').toLowerCase().includes(q) ||
          String(d.category || '').toLowerCase().includes(q) ||
          String(d.pickupAddress || '').toLowerCase().includes(q) ||
          String(d.city || '').toLowerCase().includes(q) ||
          String(d.locality || '').toLowerCase().includes(q) ||
          String(d.donorName || '').toLowerCase().includes(q)
        );
      });
  }, [donations, searchQuery, userLocation.latitude, userLocation.longitude, nowTick]);

  const urgentCount = useMemo(
    () =>
      enrichedDonations.filter((d) => {
        if (!d.expiryAt || d.isExpired) return false;
        const hrs = (new Date(d.expiryAt).getTime() - nowTick) / 3600000;
        return hrs <= 3;
      }).length,
    [enrichedDonations, nowTick]
  );

  const submitRequest = async (donation) => {
    const quantity = Number(quantities[donation.id]);
    const message = messages[donation.id] || '';

    if (donation.isExpired) {
      setNotice('This donation has expired and can no longer be requested.');
      return;
    }
    if (!quantity || quantity <= 0) {
      setNotice('Please enter a valid requested quantity.');
      return;
    }
    if (quantity > Number(donation.quantity)) {
      setNotice('Requested quantity exceeds available food.');
      return;
    }

    setSubmittingId(donation.id);
    setNotice('');

    try {
      const response = await fetch(`${API}/api/food-requests/${donation.id}`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          requestedQuantity: quantity,
          message,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || data.error || 'Unable to submit food request.');
      }

      onShowToast?.({
        title: 'Request Sent!',
        message: `Requested ${quantity} ${donation.unit} of ${donation.foodName}. Donor has been notified.`,
        type: 'REQUEST_RECEIVED',
      });

      setQuantities((prev) => ({ ...prev, [donation.id]: '' }));
      setMessages((prev) => ({ ...prev, [donation.id]: '' }));
      await loadData();
      onRefreshNotifications?.();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmittingId(null);
    }
  };

  const confirmHandover = async (requestId) => {
    setHandoverId(requestId);
    try {
      const response = await fetch(`${API}/api/food-requests/${requestId}/complete`, {
        method: 'PUT',
        headers: getHeaders(),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || 'Unable to confirm pickup handover.');
      }
      onShowToast?.({
        title: 'Pickup Confirmed!',
        message: 'Meal rescue marked as completed.',
        type: 'PICKUP_COMPLETED',
      });
      await loadData();
      onRefreshNotifications?.();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setHandoverId(null);
    }
  };

  const focusDonationCard = (donationId) => {
    setTab('browse');
    setViewMode('grid');
    if (donationId) {
      setTimeout(() => {
        cardRefs.current[donationId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 150);
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const approvedCount = requests.filter((r) => r.status === 'APPROVED').length;

  return (
    <div className="receiver-shell">
      {mobileNavOpen && (
        <div
          className="receiver-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* RECEIVER SIDEBAR */}
      <aside className={`receiver-sidebar ${mobileNavOpen ? 'is-open' : ''}`}>
        <div className="receiver-sidebar-brand">
          <div className="receiver-logo">F</div>
          <div>
            <strong>FoodBridge</strong>
            <span>Beneficiary Portal</span>
          </div>
        </div>

        <div className="receiver-privacy-chip">
          <i className="bi bi-shield-lock-fill" />
          <div>
            <strong>Privacy Protected</strong>
            <small>Personal details hidden publicly</small>
          </div>
        </div>

        <nav className="receiver-side-nav">
          {RECEIVER_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`receiver-side-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => {
                setTab(item.id);
                setMobileNavOpen(false);
              }}
            >
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
              {item.id === 'browse' && enrichedDonations.length > 0 && (
                <span className="receiver-side-pill">{enrichedDonations.length}</span>
              )}
              {item.id === 'allocations' && allocations.length > 0 && (
                <span className="receiver-side-pill">{allocations.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="receiver-sidebar-foot">
          <div className="receiver-loc-summary">
            <i className="bi bi-geo-alt-fill" />
            <div>
              <strong>{userLocation.locality || 'Area Active'}</strong>
              <small>{userLocation.city || 'Community Hub'}</small>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="receiver-layout">
        <header className="receiver-header">
          <div className="receiver-brand">
            <button
              type="button"
              className="receiver-menu-btn"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle navigation"
            >
              <i className="bi bi-list" />
            </button>
            <div>
              <strong>{RECEIVER_TABS.find((t) => t.id === tab)?.label}</strong>
              <span>Receiver Workspace · Real-Time Food Rescue</span>
            </div>
          </div>

          <div className="receiver-user">
            <NotificationCenter
              notifications={notifications}
              unreadCount={unreadCount}
              loading={notifLoading}
              onRefresh={onRefreshNotifications}
              onMarkRead={onMarkRead}
              onMarkAllRead={onMarkAllRead}
              onNotificationClick={(n) => {
                if (n.relatedDonationId) {
                  focusDonationCard(n.relatedDonationId);
                } else if (String(n.title || '').includes('Allocated')) {
                  setTab('allocations');
                }
              }}
              onViewDetails={(n) => focusDonationCard(n.relatedDonationId)}
              onRequestFood={(n) => focusDonationCard(n.relatedDonationId)}
            />
            <button
              type="button"
              className="receiver-refresh"
              onClick={loadData}
              disabled={loading}
            >
              <i className="bi bi-arrow-clockwise" /> {loading ? '...' : 'Refresh'}
            </button>
            <TopbarProfileMenu
              user={user}
              onOpenProfile={() => setTab('profile')}
              onLogout={onLogout}
            />
          </div>
        </header>

        <main className="receiver-content">
          {notice && (
            <div className="receiver-notice" role="status">
              <i className="bi bi-info-circle-fill" /> {notice}
            </div>
          )}

          {/* BROWSE FOOD */}
          {tab === 'browse' && (
            <>
              <section className="receiver-welcome">
                <div>
                  <span className="receiver-eyebrow">NEARBY FOOD REDISTRIBUTION</span>
                  <h1>Discover &amp; Rescue Surplus Food</h1>
                  <p>
                    Browse verified donations near you, inspect live expiry countdowns, and submit food requests safely.
                  </p>
                </div>

                <div className="receiver-welcome-actions">
                  <div className="receiver-view-toggle" role="group" aria-label="View mode">
                    <button
                      type="button"
                      className={viewMode === 'grid' ? 'active' : ''}
                      onClick={() => setViewMode('grid')}
                    >
                      <i className="bi bi-grid-fill" /> Cards
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'map' ? 'active' : ''}
                      onClick={() => setViewMode('map')}
                    >
                      <i className="bi bi-geo-alt-fill" /> Live Map
                    </button>
                  </div>
                </div>
              </section>

              <section className="receiver-stats">
                <div className="receiver-stat">
                  <span>Available nearby</span>
                  <strong>{enrichedDonations.length}</strong>
                </div>
                <div className="receiver-stat is-urgent">
                  <span>Expiring within 3h</span>
                  <strong>{urgentCount}</strong>
                </div>
                <div className="receiver-stat">
                  <span>NGO allocations</span>
                  <strong>{allocations.length}</strong>
                </div>
                <div className="receiver-stat is-approved">
                  <span>Approved requests</span>
                  <strong>{approvedCount}</strong>
                </div>
              </section>

              <section className="receiver-discovery-bar">
                <LocationPicker
                  compact
                  label="Your Pickup / Search Location"
                  value={userLocation}
                  onChange={setUserLocation}
                />

                <div className="receiver-filter-controls">
                  <div className="receiver-search-box">
                    <i className="bi bi-search" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search food, locality, or city..."
                    />
                  </div>

                  <div className="receiver-select-group">
                    <label>
                      <i className="bi bi-broadcast-pin" /> Radius
                      <select
                        value={radiusKm}
                        onChange={(e) => setRadiusKm(Number(e.target.value))}
                      >
                        <option value={0}>All Distances</option>
                        <option value={2}>Within 2 km</option>
                        <option value={5}>Within 5 km</option>
                        <option value={10}>Within 10 km</option>
                        <option value={25}>Within 25 km</option>
                      </select>
                    </label>

                    <label>
                      <i className="bi bi-sort-down" /> Sort
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                      >
                        <option value="EXPIRING_SOON">Expiring Soonest</option>
                        <option value="NEAREST">Nearest First</option>
                        <option value="NEWEST">Newest Added</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="receiver-cat-pills">
                  {CATEGORY_FILTERS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={categoryFilter === cat ? 'active' : ''}
                      onClick={() => setCategoryFilter(cat)}
                    >
                      {cat === 'ALL' ? 'All Categories' : cat}
                    </button>
                  ))}
                </div>
              </section>

              <section className="receiver-section">
                <div className="receiver-section-heading">
                  <div>
                    <h2>
                      {viewMode === 'map'
                        ? 'Live Proximity Radar & Map'
                        : 'Available Food Donations'}
                    </h2>
                    <p>
                      {enrichedDonations.length} active listing(s)
                      {radiusKm > 0 ? ` within ${radiusKm} km of ${userLocation.locality || 'you'}` : ''}.
                    </p>
                  </div>
                </div>

                {loading ? (
                  <div className="receiver-empty">Loading available food...</div>
                ) : viewMode === 'map' ? (
                  <FoodMapExplorer
                    donations={enrichedDonations}
                    userLocation={userLocation}
                    radiusKm={radiusKm || 25}
                    onSelectDonation={(donation) => focusDonationCard(donation.id)}
                  />
                ) : enrichedDonations.length === 0 ? (
                  <div className="receiver-empty">
                    <h3>No matching donations available</h3>
                    <p>
                      Try widening your distance radius, switching categories, or refreshing in a moment.
                    </p>
                  </div>
                ) : (
                  <div className="receiver-grid">
                    {enrichedDonations.map((donation) => (
                      <article
                        className="receiver-food-card"
                        key={donation.id}
                        ref={(el) => {
                          cardRefs.current[donation.id] = el;
                        }}
                      >
                        <FoodImage donation={donation} />

                        <div className="receiver-food-top">
                          <span className="receiver-category">
                            {donation.category || 'Food'}
                          </span>
                          <span className="receiver-available">
                            {donation.status || 'AVAILABLE'}
                          </span>
                        </div>

                        <h3>{donation.foodName}</h3>

                        <div className="receiver-quantity">
                          {donation.quantity} {donation.unit} available
                        </div>

                        <ExpiryCountdown
                          expiryAt={donation.expiryAt}
                          preparedAt={donation.preparedAt}
                          createdAt={donation.createdAt}
                        />

                        <div className="receiver-meta-lines">
                          <p>
                            <i className="bi bi-person-badge" />
                            <strong>Provider:</strong> {donation.donorName || 'Verified Donor'}
                          </p>
                          <p>
                            <i className="bi bi-geo-alt-fill" />
                            <strong>Pickup:</strong> {donation.pickupAddress || 'Not specified'}
                            {donation.city ? `, ${donation.city}` : ''}
                          </p>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <a
                            href={buildDirectionsUrl(donation)}
                            target="_blank"
                            rel="noreferrer"
                            className="receiver-directions-link"
                          >
                            <i className="bi bi-sign-turn-right-fill" /> View Pickup Directions
                          </a>
                          {donation.donorId && (
                            <button
                              type="button"
                              className="receiver-directions-link"
                              style={{ border: 'none', background: 'transparent', color: '#b45309', padding: 0 }}
                              onClick={() =>
                                setReportTarget({
                                  userId: donation.donorId,
                                  name: donation.donorName || 'Donor',
                                })
                              }
                            >
                              <i className="bi bi-flag" /> Report
                            </button>
                          )}
                        </div>

                        {donation.description && (
                          <p className="receiver-description">{donation.description}</p>
                        )}

                        <div className="receiver-request-form">
                          <label>Requested quantity ({donation.unit})</label>
                          <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            max={donation.quantity}
                            value={quantities[donation.id] || ''}
                            disabled={donation.isExpired}
                            onChange={(e) =>
                              setQuantities((prev) => ({
                                ...prev,
                                [donation.id]: e.target.value,
                              }))
                            }
                            placeholder={`Max ${donation.quantity}`}
                          />

                          <label>Pickup note (optional)</label>
                          <input
                            type="text"
                            value={messages[donation.id] || ''}
                            disabled={donation.isExpired}
                            onChange={(e) =>
                              setMessages((prev) => ({
                                ...prev,
                                [donation.id]: e.target.value,
                              }))
                            }
                            placeholder="Pickup ETA or family/shelter note..."
                          />

                          <button
                            type="button"
                            disabled={submittingId === donation.id || donation.isExpired}
                            onClick={() => submitRequest(donation)}
                          >
                            {donation.isExpired
                              ? 'Expired'
                              : submittingId === donation.id
                              ? 'Submitting...'
                              : 'Request food →'}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* NGO ALLOCATED FOOD */}
          {tab === 'allocations' && (
            <section className="receiver-section">
              <div className="receiver-section-heading">
                <div>
                  <span className="receiver-eyebrow">NGO REDISTRIBUTION</span>
                  <h2>Food Allocated to You by NGOs</h2>
                  <p>
                    View collection details, assigned volunteer coordinator, and your Distribution QR pass.
                  </p>
                </div>
              </div>

              {allocations.length === 0 ? (
                <div className="receiver-empty">
                  <h3>No NGO allocations assigned yet</h3>
                  <p>When a nearby verified NGO allocates surplus food to you, collection details and QR passes appear here.</p>
                </div>
              ) : (
                <div className="receiver-alloc-grid">
                  {allocations.map((a) => (
                    <article key={a.id} className="receiver-alloc-card">
                      <div className="receiver-alloc-head">
                        <div>
                          <span className={`receiver-status ${String(a.distributionStatus || '').toLowerCase()}`}>
                            {a.distributionStatus}
                          </span>
                          <h3>{a.foodName}</h3>
                          <p className="receiver-alloc-meta">
                            <strong>{a.allocatedQuantity} {a.unit}</strong> · From {a.ngoName}
                          </p>
                          <p className="receiver-alloc-meta">
                            <i className="bi bi-geo-alt-fill" /> {a.pickupAddress}
                            {a.city ? `, ${a.city}` : ''}
                          </p>
                          {a.assignedVolunteerName && (
                            <p className="receiver-alloc-meta">
                              <i className="bi bi-truck" /> Coordinator: {a.assignedVolunteerName}
                            </p>
                          )}
                        </div>
                        <ExpiryCountdown expiryAt={a.expiryAt} compact />
                      </div>

                      {a.distributionQrToken && (
                        <QrTokenCard
                          title="Your Distribution QR Pass"
                          qr={{
                            token: a.distributionQrToken,
                            stage: 'DISTRIBUTION',
                            status: a.distributionQrStatus,
                            foodName: a.foodName,
                            expiresAt: a.expiryAt,
                          }}
                        />
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* REQUEST & COLLECTION HISTORY */}
          {tab === 'requests' && (
            <section className="receiver-section">
              <div className="receiver-section-heading">
                <div>
                  <span className="receiver-eyebrow">REQUEST TRACKER</span>
                  <h2>My Food Requests &amp; Collection History ({pendingCount} pending)</h2>
                  <p>Track approval status, pickup directions, QR passes, and completed handovers.</p>
                </div>
              </div>

              {requests.length === 0 ? (
                <div className="receiver-empty">
                  You have not submitted any requests yet.
                </div>
              ) : (
                <div className="receiver-history">
                  {requests.map((request) => (
                    <div className="receiver-history-row" key={request.id}>
                      <div>
                        <strong>{request.foodName}</strong>
                        <span>
                          From {request.donorName || 'Donor'} · {request.pickupAddress}
                        </span>
                        {request.pickupQrToken && (
                          <span className="receiver-qr-inline">
                            <i className="bi bi-qr-code" /> Pickup Token: <code>{request.pickupQrToken}</code> ({request.pickupQrStatus})
                          </span>
                        )}
                        {request.status === 'APPROVED' && request.expiryAt && (
                          <div className="receiver-history-countdown">
                            <ExpiryCountdown expiryAt={request.expiryAt} compact />
                          </div>
                        )}
                      </div>

                      <div className="receiver-history-quantity">
                        {request.requestedQuantity} {request.unit}
                      </div>

                      <div className="receiver-history-actions">
                        <span
                          className={`receiver-status ${String(
                            request.status || 'pending'
                          ).toLowerCase()}`}
                        >
                          {request.status || 'PENDING'}
                        </span>

                        {request.status === 'APPROVED' && (
                          <>
                            <a
                              href={buildDirectionsUrl(request)}
                              target="_blank"
                              rel="noreferrer"
                              className="receiver-mini-link"
                            >
                              <i className="bi bi-map" /> Map
                            </a>
                            <button
                              type="button"
                              className="receiver-handover-btn"
                              disabled={handoverId === request.id}
                              onClick={() => confirmHandover(request.id)}
                            >
                              {handoverId === request.id ? '...' : 'Confirm Collected ✓'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* QR COLLECTION & VERIFICATION */}
          {tab === 'qr' && (
            <section className="receiver-section">
              <div className="receiver-section-heading">
                <div>
                  <span className="receiver-eyebrow">SECURE DISTRIBUTION VERIFICATION</span>
                  <h2>Verify Allocated Food QR Code</h2>
                  <p>Scan or enter your allocation QR token when receiving distributed food.</p>
                </div>
              </div>

              <QrScannerPanel
                title="Beneficiary QR Receipt Verification"
                onVerified={() => {
                  loadData();
                  onRefreshNotifications?.();
                }}
              />

              <div className="receiver-qr-history-panel">
                <h3>Verified &amp; Issued QR History ({qrHistory.length})</h3>
                {qrHistory.length === 0 ? (
                  <p className="receiver-muted">No QR verifications recorded yet.</p>
                ) : (
                  <div className="receiver-history">
                    {qrHistory.map((q) => (
                      <div key={q.id} className="receiver-history-row">
                        <div>
                          <strong>{q.foodName} ({q.stage})</strong>
                          <span>Token: <code>{q.token}</code></span>
                        </div>
                        <span className={`fb-qr-status ${String(q.status || '').toLowerCase()}`}>
                          {q.status}
                        </span>
                        <small>
                          {q.verifiedAt
                            ? `Verified ${new Date(q.verifiedAt).toLocaleString()}`
                            : 'Ready for verification'}
                        </small>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* PROFILE & LOCATION */}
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
                if (updated.serviceRadiusKm) setRadiusKm(updated.serviceRadiusKm);
              }}
            />
          )}
        </main>
      </div>

      <ToastStack toasts={toasts} onDismiss={onDismissToast} />
      <ReportUserModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(t) =>
          onShowToast?.({
            title: 'Report Submitted',
            message: `Admin moderation team notified regarding ${t.name}.`,
            type: 'SYSTEM',
          })
        }
      />
    </div>
  );
}

export default ReceiverDashboard;
