import { useCallback, useEffect, useMemo, useState } from 'react';
import { exportRowsToCsv } from '../services/api';
import {
  buildDirectionsUrl,
  calculateDistanceKm,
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
import './NgoDashboard.css';

const NGO_TABS = [
  { id: 'overview', icon: 'bi-speedometer2', label: 'Command Center' },
  { id: 'available', icon: 'bi-basket2-fill', label: 'Available Food' },
  { id: 'allocations', icon: 'bi-diagram-3-fill', label: 'Allocations & Dispatch' },
  { id: 'teams', icon: 'bi-people-fill', label: 'Volunteers & Teams' },
  { id: 'scanner', icon: 'bi-qr-code-scan', label: 'QR Pickup Scanner' },
  { id: 'ai', icon: 'bi-cpu-fill', label: 'AI Demand & Priority' },
  { id: 'reports', icon: 'bi-file-earmark-bar-graph-fill', label: 'History & Reports' },
  { id: 'profile', icon: 'bi-building-gear', label: 'NGO Profile & Radius' },
];

export default function NgoDashboard({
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
  const [tab, setTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [donations, setDonations] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [rejections, setRejections] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [receivers, setReceivers] = useState([]);
  const [priorityQueue, setPriorityQueue] = useState([]);
  const [demandForecast, setDemandForecast] = useState(null);
  const [reportFilter, setReportFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [minQuantity, setMinQuantity] = useState('');
  const [radiusKm, setRadiusKm] = useState(user?.serviceRadiusKm ?? 25);
  const [viewMode, setViewMode] = useState('grid');
  const [acceptQtyMap, setAcceptQtyMap] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  // Assign form per allocation
  const [assignForm, setAssignForm] = useState({});

  // New Volunteer form
  const [newVol, setNewVol] = useState({
    name: '',
    phone: '',
    vehicleType: 'Van / Tempo',
    assignedZone: user?.locality || '',
  });

  const [userLocation, setUserLocation] = useState({
    latitude: user?.latitude ?? 12.9784,
    longitude: user?.longitude ?? 77.6408,
    city: user?.city || 'Bengaluru',
    locality: user?.locality || 'Indiranagar',
  });

  const getHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('foodbridgeToken')}`,
    'Content-Type': 'application/json',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (userLocation.latitude != null && userLocation.longitude != null) {
        params.set('lat', String(userLocation.latitude));
        params.set('lng', String(userLocation.longitude));
      }
      if (radiusKm > 0) params.set('radiusKm', String(radiusKm));
      if (category !== 'ALL') params.set('category', category);
      params.set('sortBy', 'EXPIRING_SOON');

      const [donRes, allocRes, rejRes, volRes, recRes, prioRes, demRes] = await Promise.all([
        fetch(`/api/donations/available?${params.toString()}`, { headers: getHeaders() }),
        fetch('/api/ngo/allocations', { headers: getHeaders() }),
        fetch('/api/ngo/rejections', { headers: getHeaders() }),
        fetch('/api/ngo/volunteers', { headers: getHeaders() }),
        fetch('/api/ngo/receivers', { headers: getHeaders() }),
        fetch('/api/ai/priority-queue', { headers: getHeaders() }),
        fetch('/api/ai/demand-prediction', { headers: getHeaders() }),
      ]);

      if (donRes.ok) setDonations(await donRes.json());
      if (allocRes.ok) setAllocations(await allocRes.json());
      if (rejRes.ok) setRejections(await rejRes.json());
      if (volRes.ok) setVolunteers(await volRes.json());
      if (recRes.ok) setReceivers(await recRes.json());
      if (prioRes.ok) setPriorityQueue(await prioRes.json());
      if (demRes.ok) setDemandForecast(await demRes.json());
    } catch {
      onShowToast?.({
        title: 'Sync notice',
        message: 'Unable to refresh NGO data right now.',
        type: 'EXPIRY_WARNING',
      });
    } finally {
      setLoading(false);
    }
  }, [userLocation.latitude, userLocation.longitude, radiusKm, category, onShowToast]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll, liveSignal]);

  const rejectedDonationIds = useMemo(
    () => new Set(rejections.map((r) => r.donationId)),
    [rejections]
  );

  const filteredDonations = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minQ = Number(minQuantity) || 0;
    return donations
      .filter((d) => !rejectedDonationIds.has(d.id))
      .map((d) => ({
        ...d,
        computedDistance:
          d.distanceKm ??
          calculateDistanceKm(
            userLocation.latitude,
            userLocation.longitude,
            d.latitude,
            d.longitude
          ),
      }))
      .filter((d) => {
        if (minQ > 0 && Number(d.quantity) < minQ) return false;
        if (!q) return true;
        return (
          String(d.foodName || '').toLowerCase().includes(q) ||
          String(d.category || '').toLowerCase().includes(q) ||
          String(d.city || '').toLowerCase().includes(q) ||
          String(d.pickupAddress || '').toLowerCase().includes(q)
        );
      });
  }, [donations, rejectedDonationIds, search, minQuantity, userLocation.latitude, userLocation.longitude]);

  const handleRejectDonation = async (donation) => {
    setBusyId(donation.id);
    try {
      const res = await fetch(`/api/ngo/donations/${donation.id}/reject`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          reason: 'Declined by NGO dispatch team',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to decline donation');
      onShowToast?.({
        title: 'Donation Declined',
        message: `${donation.foodName} removed from your active queue.`,
        type: 'REQUEST_REJECTED',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Action Failed', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptDonation = async (donation) => {
    const qtyInput = acceptQtyMap[donation.id];
    const quantity = qtyInput ? Number(qtyInput) : Number(donation.quantity);
    if (!quantity || quantity <= 0 || quantity > Number(donation.quantity)) {
      onShowToast?.({
        title: 'Invalid Quantity',
        message: `Enter a quantity between 0.1 and ${donation.quantity} ${donation.unit}.`,
        type: 'REQUEST_REJECTED',
      });
      return;
    }

    setBusyId(donation.id);
    try {
      const res = await fetch(`/api/ngo/donations/${donation.id}/accept`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          quantity,
          notes: `Accepted by ${user?.organizationName || user?.fullName}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to accept donation');

      onShowToast?.({
        title: 'Donation Accepted & QR Issued!',
        message: `Claimed ${quantity} ${donation.unit} of ${donation.foodName}. Pickup QR ready.`,
        type: 'REQUEST_APPROVED',
      });
      setTab('allocations');
      await loadAll();
      onRefreshNotifications?.();
    } catch (err) {
      onShowToast?.({ title: 'Accept Failed', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignAllocation = async (allocationId) => {
    const f = assignForm[allocationId] || {};
    setBusyId(allocationId);
    try {
      const res = await fetch(`/api/ngo/allocations/${allocationId}/assign`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(f),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to assign allocation');
      onShowToast?.({
        title: 'Allocation Assigned!',
        message: 'Distribution QR generated and receiver notified.',
        type: 'REQUEST_APPROVED',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Assign Failed', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (allocationId, status) => {
    setBusyId(allocationId);
    try {
      const res = await fetch(`/api/ngo/allocations/${allocationId}/status`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to update status');
      onShowToast?.({
        title: `Status: ${status}`,
        message: 'Collection and distribution log updated.',
        type: 'PICKUP_COMPLETED',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Update Failed', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAddVolunteer = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/ngo/volunteers', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(newVol),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Unable to add volunteer');
      setNewVol({ name: '', phone: '', vehicleType: 'Van / Tempo', assignedZone: userLocation.locality || '' });
      onShowToast?.({ title: 'Team Member Added', message: `${data.name} is now available for dispatch.`, type: 'DONATION_POSTED' });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    }
  };

  const handleToggleVolunteer = async (id) => {
    try {
      const res = await fetch(`/api/ngo/volunteers/${id}/toggle`, { method: 'PUT', headers: getHeaders() });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || data.message || 'Unable to update volunteer status');
      }
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    }
  };

  const handleDeleteVolunteer = async (id) => {
    try {
      const res = await fetch(`/api/ngo/volunteers/${id}`, { method: 'DELETE', headers: getHeaders() });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || data.message || 'Unable to remove volunteer');
      }
      onShowToast?.({ title: 'Removed', message: 'Volunteer removed from roster.', type: 'SYSTEM' });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    }
  };

  const activeVolunteers = volunteers.filter((v) => v.available).length;
  const collectedCount = allocations.filter((a) => a.distributionStatus === 'COLLECTED').length;
  const distributedCount = allocations.filter((a) => a.distributionStatus === 'DISTRIBUTED').length;

  return (
    <div className="ngo-layout">
      {mobileOpen && (
        <div className="ngo-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      {/* NGO DARK EMERALD SIDEBAR */}
      <aside className={`ngo-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="ngo-brand">
          <div className="ngo-logo">F</div>
          <div>
            <strong>FoodBridge</strong>
            <span>NGO Operations Hub</span>
          </div>
        </div>

        <div className={`ngo-verify-banner ${user?.verified ? 'verified' : 'pending'}`}>
          <i className={`bi ${user?.verified ? 'bi-patch-check-fill' : 'bi-hourglass-split'}`} />
          <div>
            <strong>{user?.verified ? 'Verified NGO' : 'Verification Pending'}</strong>
            <small>Radius: {radiusKm || 25} km · Cap: {user?.volunteerCapacity ?? 5}</small>
          </div>
        </div>

        <nav className="ngo-nav">
          {NGO_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ngo-nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => {
                setTab(item.id);
                setMobileOpen(false);
              }}
            >
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
              {item.id === 'available' && filteredDonations.length > 0 && (
                <span className="ngo-nav-pill">{filteredDonations.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="ngo-sidebar-footer">
          <div className="ngo-org-card">
            <strong>{user?.organizationName || user?.fullName}</strong>
            <span>{userLocation.locality}, {userLocation.city}</span>
          </div>
          <button type="button" className="ngo-signout-btn" onClick={onLogout}>
            <i className="bi bi-box-arrow-right" /> Sign out
          </button>
        </div>
      </aside>

      {/* NGO MAIN CONTENT */}
      <main className="ngo-main">
        <header className="ngo-topbar">
          <div className="ngo-topbar-left">
            <button
              type="button"
              className="ngo-menu-toggle"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              <i className="bi bi-list" />
            </button>
            <div>
              <span className="ngo-eyebrow">FOODBRIDGE / NGO DISTRIBUTION</span>
              <h1>{NGO_TABS.find((t) => t.id === tab)?.label}</h1>
            </div>
          </div>

          <div className="ngo-topbar-right">
            <NotificationCenter
              notifications={notifications}
              unreadCount={unreadCount}
              loading={notifLoading}
              onRefresh={onRefreshNotifications}
              onMarkRead={onMarkRead}
              onMarkAllRead={onMarkAllRead}
              onNotificationClick={() => setTab('available')}
              onViewDetails={() => setTab('available')}
              onRequestFood={() => setTab('available')}
            />
            <button
              type="button"
              className="ngo-refresh-btn"
              onClick={loadAll}
              disabled={loading}
            >
              <i className="bi bi-arrow-clockwise" /> {loading ? 'Syncing...' : 'Sync'}
            </button>
            <TopbarProfileMenu
              user={user}
              onOpenProfile={() => setTab('profile')}
              onLogout={onLogout}
            />
          </div>
        </header>

        <div className="ngo-content">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="ngo-section-stack">
              <div className="ngo-kpi-grid">
                <div className="ngo-kpi-card emerald">
                  <span>Available Nearby Drops</span>
                  <strong>{filteredDonations.length}</strong>
                  <small>Within {radiusKm || 'All'} km radius</small>
                </div>
                <div className="ngo-kpi-card amber">
                  <span>Active Allocations</span>
                  <strong>{allocations.length}</strong>
                  <small>{collectedCount} collected · {distributedCount} distributed</small>
                </div>
                <div className="ngo-kpi-card blue">
                  <span>Active Volunteers</span>
                  <strong>{activeVolunteers} / {volunteers.length || user?.volunteerCapacity || 5}</strong>
                  <small>Collection team readiness</small>
                </div>
                <div className="ngo-kpi-card coral">
                  <span>Urgent Rescue Queue</span>
                  <strong>{priorityQueue.filter((p) => p.priorityBand === 'CRITICAL').length}</strong>
                  <small>Expiring within 90 mins</small>
                </div>
              </div>

              {/* Urgent Priority Alerts */}
              <section className="ngo-panel">
                <div className="ngo-panel-head">
                  <div>
                    <h2><i className="bi bi-lightning-charge-fill" /> Urgent Food Rescue Priority</h2>
                    <p>AI-ranked surplus listings ordered by safe collection deadline and meal volume.</p>
                  </div>
                  <button type="button" className="ngo-btn-primary" onClick={() => setTab('available')}>
                    Browse All Drops →
                  </button>
                </div>

                {priorityQueue.length === 0 ? (
                  <p className="ngo-muted">No active urgent donations at this moment.</p>
                ) : (
                  <div className="ngo-priority-list">
                    {priorityQueue.slice(0, 5).map((item) => (
                      <div key={item.donationId} className={`ngo-priority-row band-${String(item.priorityBand || 'STANDARD').toLowerCase()}`}>
                        <div>
                          <span className="ngo-band-tag">{item.priorityBand}</span>
                          <strong>{item.foodName}</strong>
                          <small>{item.quantity} {item.unit} · {item.city || 'Nearby'}</small>
                        </div>
                        <div className="ngo-priority-score">
                          <strong>{item.minutesRemaining} min left</strong>
                          <small>Priority Score: {item.priorityScore}/100</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* AVAILABLE FOOD */}
          {tab === 'available' && (
            <div className="ngo-section-stack">
              <div className="ngo-filter-bar">
                <LocationPicker
                  compact
                  label="NGO Hub Coordinates"
                  value={userLocation}
                  onChange={setUserLocation}
                />

                <div className="ngo-filter-row">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search food, city, donor..."
                  />
                  <select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="ALL">All Categories</option>
                    <option value="COOKED FOOD">Cooked Food</option>
                    <option value="FRUITS">Fruits</option>
                    <option value="VEGETABLES">Vegetables</option>
                    <option value="BAKERY">Bakery</option>
                    <option value="GROCERIES">Groceries</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    value={minQuantity}
                    onChange={(e) => setMinQuantity(e.target.value)}
                    placeholder="Min qty"
                    style={{ maxWidth: '110px' }}
                  />
                  <select value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))}>
                    <option value={0}>All Distances</option>
                    <option value={5}>5 km</option>
                    <option value={10}>10 km</option>
                    <option value={25}>25 km</option>
                    <option value={50}>50 km</option>
                  </select>
                  <div className="ngo-view-switch">
                    <button
                      type="button"
                      className={viewMode === 'grid' ? 'active' : ''}
                      onClick={() => setViewMode('grid')}
                    >
                      Grid
                    </button>
                    <button
                      type="button"
                      className={viewMode === 'map' ? 'active' : ''}
                      onClick={() => setViewMode('map')}
                    >
                      Map
                    </button>
                  </div>
                </div>
              </div>

              {viewMode === 'map' ? (
                <FoodMapExplorer
                  donations={filteredDonations}
                  userLocation={userLocation}
                  radiusKm={radiusKm || 25}
                  actionLabel="Accept & Claim"
                  onSelectDonation={(d) => handleAcceptDonation(d)}
                />
              ) : filteredDonations.length === 0 ? (
                <div className="ngo-empty">No available donations match your current filters.</div>
              ) : (
                <div className="ngo-cards-grid">
                  {filteredDonations.map((d) => (
                    <article key={d.id} className="ngo-food-card">
                      <div className="ngo-food-img-wrap">
                        <img src={getFoodImage(d)} alt={d.foodName} />
                        <span className="ngo-food-cat">{d.category}</span>
                        {d.computedDistance != null && (
                          <span className="ngo-food-dist">{d.computedDistance} km</span>
                        )}
                      </div>
                      <div className="ngo-food-body">
                        <h3>{d.foodName}</h3>
                        <strong className="ngo-food-qty">{d.quantity} {d.unit} available</strong>
                        <ExpiryCountdown expiryAt={d.expiryAt} preparedAt={d.preparedAt} />
                        <p className="ngo-food-meta">
                          <i className="bi bi-geo-alt-fill" /> {d.pickupAddress}
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <a
                            href={buildDirectionsUrl(d)}
                            target="_blank"
                            rel="noreferrer"
                            className="ngo-map-link"
                          >
                            <i className="bi bi-sign-turn-right-fill" /> Pickup Directions
                          </a>
                          {d.donorId && (
                            <button
                              type="button"
                              className="ngo-map-link"
                              style={{ border: 'none', background: 'transparent', color: '#b45309', padding: 0 }}
                              onClick={() => setReportTarget({ userId: d.donorId, name: d.donorName || 'Donor' })}
                              title="Report suspicious listing or donor"
                            >
                              <i className="bi bi-flag" /> Report
                            </button>
                          )}
                        </div>
                        <div className="ngo-accept-row">
                          <input
                            type="number"
                            min="0.1"
                            step="0.1"
                            max={d.quantity}
                            value={acceptQtyMap[d.id] ?? d.quantity}
                            onChange={(e) =>
                              setAcceptQtyMap((p) => ({ ...p, [d.id]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="ngo-btn-primary"
                            disabled={busyId === d.id}
                            onClick={() => handleAcceptDonation(d)}
                          >
                            {busyId === d.id ? 'Accepting...' : 'Accept & Claim →'}
                          </button>
                          <button
                            type="button"
                            className="ngo-reject-btn"
                            disabled={busyId === d.id}
                            onClick={() => handleRejectDonation(d)}
                            title="Decline this donation for your NGO"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ALLOCATIONS & DISTRIBUTION */}
          {tab === 'allocations' && (
            <div className="ngo-section-stack">
              {allocations.length === 0 ? (
                <div className="ngo-empty">
                  Accept an available food donation first to coordinate pickup, QR verification, and receiver allocation.
                </div>
              ) : (
                allocations.map((a) => {
                  const formState = assignForm[a.id] || {
                    receiverId: a.receiverId || '',
                    beneficiaryGroup: a.beneficiaryGroup || '',
                    volunteerName: a.assignedVolunteerName || '',
                    volunteerPhone: a.assignedVolunteerPhone || '',
                  };
                  return (
                    <article key={a.id} className="ngo-alloc-card">
                      <div className="ngo-alloc-head">
                        <div>
                          <span className={`ngo-alloc-status status-${String(a.distributionStatus || 'ACCEPTED').toLowerCase()}`}>
                            {a.distributionStatus}
                          </span>
                          <h3>{a.foodName} ({a.allocatedQuantity} {a.unit})</h3>
                          <p>
                            Donor: {a.donorName} · Pickup: {a.pickupAddress}
                          </p>
                        </div>
                        <ExpiryCountdown expiryAt={a.expiryAt} compact />
                      </div>

                      <div className="ngo-alloc-qr-row">
                        {a.pickupQrToken && (
                          <QrTokenCard
                            title="Donor Pickup QR"
                            qr={{
                              token: a.pickupQrToken,
                              stage: 'PICKUP',
                              status: a.pickupQrStatus,
                              foodName: a.foodName,
                              expiresAt: a.expiryAt,
                            }}
                          />
                        )}
                        {a.distributionQrToken && (
                          <QrTokenCard
                            title="Beneficiary Distribution QR"
                            qr={{
                              token: a.distributionQrToken,
                              stage: 'DISTRIBUTION',
                              status: a.distributionQrStatus,
                              foodName: a.foodName,
                              expiresAt: a.expiryAt,
                            }}
                          />
                        )}
                      </div>

                      <div className="ngo-assign-grid">
                        <select
                          value={formState.receiverId}
                          onChange={(e) =>
                            setAssignForm((p) => ({
                              ...p,
                              [a.id]: { ...formState, receiverId: e.target.value },
                            }))
                          }
                        >
                          <option value="">Select Registered Receiver (optional)</option>
                          {receivers.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.displayName} ({r.locality || r.city || 'Area'})
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={formState.beneficiaryGroup}
                          onChange={(e) =>
                            setAssignForm((p) => ({
                              ...p,
                              [a.id]: { ...formState, beneficiaryGroup: e.target.value },
                            }))
                          }
                          placeholder="Or Shelter / Community Group"
                        />

                        <select
                          value={formState.volunteerName}
                          onChange={(e) => {
                            const selected = volunteers.find((v) => v.name === e.target.value);
                            setAssignForm((p) => ({
                              ...p,
                              [a.id]: {
                                ...formState,
                                volunteerName: e.target.value,
                                volunteerPhone: selected ? selected.phone : formState.volunteerPhone,
                              },
                            }));
                          }}
                        >
                          <option value="">Assign Volunteer Team Member</option>
                          {volunteers.map((v) => (
                            <option key={v.id} value={v.name}>
                              {v.name} ({v.vehicleType})
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          className="ngo-btn-primary"
                          disabled={busyId === a.id}
                          onClick={() => handleAssignAllocation(a.id)}
                        >
                          Allocate &amp; Issue Dist QR
                        </button>
                      </div>

                      <div className="ngo-alloc-footer">
                        <button
                          type="button"
                          className="ngo-btn-secondary"
                          disabled={busyId === a.id}
                          onClick={() => handleStatusChange(a.id, 'COLLECTED')}
                        >
                          Mark Collected
                        </button>
                        <button
                          type="button"
                          className="ngo-btn-primary"
                          disabled={busyId === a.id}
                          onClick={() => handleStatusChange(a.id, 'DISTRIBUTED')}
                        >
                          Mark Distributed ✓
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* VOLUNTEER TEAMS */}
          {tab === 'teams' && (
            <div className="ngo-section-stack">
              <form className="ngo-panel ngo-vol-form" onSubmit={handleAddVolunteer}>
                <h2>Add Volunteer / Collection Team Member</h2>
                <div className="ngo-vol-grid">
                  <input
                    required
                    placeholder="Volunteer name"
                    value={newVol.name}
                    onChange={(e) => setNewVol((p) => ({ ...p, name: e.target.value }))}
                  />
                  <input
                    required
                    placeholder="Phone number"
                    value={newVol.phone}
                    onChange={(e) => setNewVol((p) => ({ ...p, phone: e.target.value }))}
                  />
                  <select
                    value={newVol.vehicleType}
                    onChange={(e) => setNewVol((p) => ({ ...p, vehicleType: e.target.value }))}
                  >
                    <option value="Two-Wheeler">Two-Wheeler</option>
                    <option value="Van / Tempo">Van / Tempo</option>
                    <option value="Refrigerated Van">Refrigerated Van</option>
                    <option value="On Foot">On Foot</option>
                  </select>
                  <input
                    placeholder="Assigned zone"
                    value={newVol.assignedZone}
                    onChange={(e) => setNewVol((p) => ({ ...p, assignedZone: e.target.value }))}
                  />
                  <button type="submit" className="ngo-btn-primary">
                    + Add Member
                  </button>
                </div>
              </form>

              <div className="ngo-panel">
                <h2>Collection Roster ({volunteers.length})</h2>
                {volunteers.length === 0 ? (
                  <p className="ngo-muted">No team members added yet.</p>
                ) : (
                  <div className="ngo-team-list">
                    {volunteers.map((v) => (
                      <div key={v.id} className="ngo-team-row">
                        <div>
                          <strong>{v.name}</strong>
                          <span>{v.phone} · {v.vehicleType} · Zone: {v.assignedZone || 'All'}</span>
                        </div>
                        <div className="ngo-team-actions">
                          <button
                            type="button"
                            className={`ngo-avail-badge ${v.available ? 'on' : 'off'}`}
                            onClick={() => handleToggleVolunteer(v.id)}
                          >
                            {v.available ? 'Available' : 'On Duty / Busy'}
                          </button>
                          <button
                            type="button"
                            className="ngo-del-btn"
                            onClick={() => handleDeleteVolunteer(v.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* QR SCANNER */}
          {tab === 'scanner' && (
            <div className="ngo-section-stack">
              <QrScannerPanel
                title="NGO Pickup & Distribution QR Scanner"
                onVerified={() => {
                  loadAll();
                  onRefreshNotifications?.();
                }}
              />
            </div>
          )}

          {/* AI DEMAND & PRIORITY */}
          {tab === 'ai' && (
            <div className="ngo-section-stack">
              <div className="ngo-panel">
                <div className="ngo-panel-head">
                  <div>
                    <h2><i className="bi bi-cpu-fill" /> AI Food Demand Forecast</h2>
                    <p>
                      Source: <strong>{demandForecast?.dataSource || 'BASELINE_ESTIMATE'}</strong>{' '}
                      ({demandForecast?.sampleSize ?? 0} request/allocation records analyzed)
                    </p>
                  </div>
                  <span className="ngo-zone-badge">
                    Hotspot: {demandForecast?.highDemandZone || 'Primary Hub'}
                  </span>
                </div>

                <div className="ngo-ai-bars">
                  {(demandForecast?.topDemandCategories || []).map((c) => (
                    <div key={c.category} className="ngo-ai-bar-row">
                      <span>{c.category}</span>
                      <strong>{c.expectedDemand} units expected</strong>
                    </div>
                  ))}
                </div>

                <p className="ngo-disclaimer">{demandForecast?.safetyDisclaimer}</p>
              </div>
            </div>
          )}

          {/* HISTORY & REPORTS */}
          {tab === 'reports' && (
            <div className="ngo-section-stack">
              <div className="ngo-panel">
                <div className="ngo-panel-head">
                  <div>
                    <h2><i className="bi bi-file-earmark-bar-graph-fill" /> Distribution History &amp; Reports</h2>
                    <p>Audit all accepted, collected, distributed, and declined food operations.</p>
                  </div>
                  <div className="ngo-report-actions">
                    <select
                      value={reportFilter}
                      onChange={(e) => setReportFilter(e.target.value)}
                      className="ngo-report-select"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="ACCEPTED">Accepted</option>
                      <option value="ALLOCATED">Allocated</option>
                      <option value="COLLECTED">Collected</option>
                      <option value="DISTRIBUTED">Distributed</option>
                    </select>
                    <button
                      type="button"
                      className="ngo-btn-secondary"
                      onClick={() =>
                        exportRowsToCsv(
                          'foodbridge-ngo-report.csv',
                          ['Allocation ID', 'Food', 'Quantity', 'Unit', 'Donor', 'Receiver/Group', 'Volunteer', 'Status', 'Allocated At'],
                          allocations.map((a) => [
                            a.id,
                            a.foodName,
                            a.allocatedQuantity,
                            a.unit,
                            a.donorName,
                            a.receiverLabel,
                            a.assignedVolunteerName || '',
                            a.distributionStatus,
                            a.allocatedAt || '',
                          ])
                        )
                      }
                    >
                      <i className="bi bi-download" /> Export CSV
                    </button>
                    <button
                      type="button"
                      className="ngo-btn-primary"
                      onClick={() => window.print()}
                    >
                      <i className="bi bi-printer" /> Print Report
                    </button>
                  </div>
                </div>

                <div className="ngo-table-wrap">
                  <table className="ngo-report-table">
                    <thead>
                      <tr>
                        <th>Food Item</th>
                        <th>Qty</th>
                        <th>Donor</th>
                        <th>Beneficiary / Group</th>
                        <th>Volunteer</th>
                        <th>Status</th>
                        <th>Timeline</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allocations
                        .filter((a) => reportFilter === 'ALL' || a.distributionStatus === reportFilter)
                        .map((a) => (
                          <tr key={a.id}>
                            <td><strong>{a.foodName}</strong><small>{a.category}</small></td>
                            <td>{a.allocatedQuantity} {a.unit}</td>
                            <td>{a.donorName}</td>
                            <td>{a.receiverLabel}</td>
                            <td>{a.assignedVolunteerName || 'Unassigned'}</td>
                            <td>
                              <span className={`ngo-alloc-status status-${String(a.distributionStatus).toLowerCase()}`}>
                                {a.distributionStatus}
                              </span>
                            </td>
                            <td>
                              <small>
                                {a.distributedAt
                                  ? `Distributed ${new Date(a.distributedAt).toLocaleString()}`
                                  : a.collectedAt
                                  ? `Collected ${new Date(a.collectedAt).toLocaleString()}`
                                  : a.allocatedAt
                                  ? `Accepted ${new Date(a.allocatedAt).toLocaleString()}`
                                  : '—'}
                              </small>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {rejections.length > 0 && (
                <div className="ngo-panel">
                  <h2>Declined Donations Log ({rejections.length})</h2>
                  <div className="ngo-team-list">
                    {rejections.map((r) => (
                      <div key={r.id} className="ngo-team-row">
                        <div>
                          <strong>{r.foodName} ({r.quantity} {r.unit})</strong>
                          <span>{r.city || 'Area'} · Reason: {r.reason}</span>
                        </div>
                        <small className="ngo-muted">
                          {r.rejectedAt ? new Date(r.rejectedAt).toLocaleString() : ''}
                        </small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* NGO PROFILE */}
          {tab === 'profile' && (
            <ProfileSettingsPanel
              user={user}
              onProfileSaved={(updated) => {
                onUserUpdate?.(updated);
                if (updated.serviceRadiusKm) setRadiusKm(updated.serviceRadiusKm);
              }}
            />
          )}
        </div>
      </main>

      <ToastStack toasts={toasts} onDismiss={onDismissToast} />
      <ReportUserModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(t) =>
          onShowToast?.({
            title: 'Report Submitted',
            message: `Moderation team notified regarding ${t.name}.`,
            type: 'SYSTEM',
          })
        }
      />
    </div>
  );
}
