import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiJson, exportRowsToCsv } from '../services/api';
import NotificationCenter, { ToastStack } from './NotificationCenter';
import ProfileSettingsPanel from './ProfileSettingsPanel';
import TopbarProfileMenu from './TopbarProfileMenu';
import './AdminDashboard.css';

const ADMIN_TABS = [
  { id: 'overview', icon: 'bi-speedometer', label: 'Analytics & Waste Report' },
  { id: 'users', icon: 'bi-people-fill', label: 'Users & NGO Verification' },
  { id: 'donations', icon: 'bi-box-seam-fill', label: 'Donations Monitor' },
  { id: 'requests', icon: 'bi-arrow-left-right', label: 'Requests & Allocations' },
  { id: 'reports', icon: 'bi-shield-exclamation', label: 'Reported Accounts' },
  { id: 'notifications', icon: 'bi-bell-fill', label: 'Notifications & QR Audit' },
  { id: 'profile', icon: 'bi-person-gear', label: 'Admin Profile' },
];

export default function AdminDashboard({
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
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState({});
  const [users, setUsers] = useState([]);
  const [donations, setDonations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [notifLogs, setNotifLogs] = useState([]);
  const [reports, setReports] = useState([]);
  const [qrLogs, setQrLogs] = useState([]);
  const [demandForecast, setDemandForecast] = useState(null);

  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userSearch, setUserSearch] = useState('');
  const [donationFilter, setDonationFilter] = useState('ALL');
  const [requestFilter, setRequestFilter] = useState('ALL');
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        ovData,
        usersData,
        donData,
        reqData,
        allocData,
        notifData,
        repData,
        qrData,
        demData,
      ] = await Promise.all([
        apiJson('/api/admin/overview'),
        apiJson('/api/admin/users'),
        apiJson('/api/admin/donations'),
        apiJson('/api/admin/requests'),
        apiJson('/api/admin/allocations'),
        apiJson('/api/admin/notifications'),
        apiJson('/api/admin/reports'),
        apiJson('/api/qr/all'),
        apiJson('/api/ai/demand-prediction'),
      ]);
      setOverview(ovData || {});
      setUsers(Array.isArray(usersData) ? usersData : []);
      setDonations(Array.isArray(donData) ? donData : []);
      setRequests(Array.isArray(reqData) ? reqData : []);
      setAllocations(Array.isArray(allocData) ? allocData : []);
      setNotifLogs(Array.isArray(notifData) ? notifData : []);
      setReports(Array.isArray(repData) ? repData : []);
      setQrLogs(Array.isArray(qrData) ? qrData : []);
      setDemandForecast(demData || null);
    } catch (err) {
      onShowToast?.({
        title: 'Admin Sync Error',
        message: err.message || 'Unable to load admin datasets.',
        type: 'REQUEST_REJECTED',
      });
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll, liveSignal]);

  const handleVerifyNgo = async (targetUser) => {
    setBusyId(`verify-${targetUser.userId}`);
    try {
      await apiJson(`/api/admin/users/${targetUser.userId}/verify-ngo`, {
        method: 'PUT',
        body: JSON.stringify({ verified: !targetUser.verified }),
      });
      onShowToast?.({
        title: !targetUser.verified ? 'NGO Verified' : 'Verification Revoked',
        message: `${targetUser.organizationName || targetUser.fullName} updated.`,
        type: 'REQUEST_APPROVED',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserStatus = async (targetUser) => {
    setBusyId(`toggle-${targetUser.userId}`);
    try {
      await apiJson(`/api/admin/users/${targetUser.userId}/toggle-status`, {
        method: 'PUT',
      });
      onShowToast?.({
        title: 'Account Status Updated',
        message: `${targetUser.fullName} account toggled.`,
        type: 'SYSTEM',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (reportId, status, disableAccount = false) => {
    setBusyId(`rep-${reportId}`);
    try {
      await apiJson(`/api/admin/reports/${reportId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, disableAccount }),
      });
      onShowToast?.({
        title: `Report ${status}`,
        message: disableAccount ? 'Reported account has been disabled.' : 'Moderation log updated.',
        type: 'PICKUP_COMPLETED',
      });
      await loadAll();
    } catch (err) {
      onShowToast?.({ title: 'Error', message: err.message, type: 'REQUEST_REJECTED' });
    } finally {
      setBusyId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        String(u.fullName || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.organizationName || '').toLowerCase().includes(q) ||
        String(u.city || '').toLowerCase().includes(q)
      );
    });
  }, [users, userRoleFilter, userSearch]);

  const filteredDonations = useMemo(() => {
    if (donationFilter === 'ALL') return donations;
    return donations.filter((d) => d.status === donationFilter);
  }, [donations, donationFilter]);

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === requestFilter);
  }, [requests, requestFilter]);

  const categoryBreakdown = useMemo(() => {
    const counts = {};
    donations.forEach((d) => {
      const cat = d.category || 'OTHER';
      counts[cat] = (counts[cat] || 0) + (Number(d.quantity) || 0);
    });
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    return entries.map(([cat, qty]) => ({
      cat,
      qty: Math.round(qty * 10) / 10,
      pct: Math.round((qty / maxVal) * 100),
    }));
  }, [donations]);

  const exportAdminSummaryCsv = () => {
    exportRowsToCsv(
      'foodbridge-admin-waste-report.csv',
      ['Metric', 'Value'],
      [
        ['Total Donors', overview.totalDonors ?? 0],
        ['Total NGOs', overview.totalNgos ?? 0],
        ['Total Receivers', overview.totalReceivers ?? 0],
        ['Total Volunteers', overview.totalVolunteers ?? 0],
        ['Pending NGO Verifications', overview.pendingNgoVerifications ?? 0],
        ['Total Donations', overview.totalDonations ?? 0],
        ['Available Donations', overview.availableDonations ?? 0],
        ['Completed Donations', overview.completedDonations ?? 0],
        ['Approved Requests', overview.approvedRequests ?? 0],
        ['Rejected Requests', overview.rejectedRequests ?? 0],
        ['Total Allocations', overview.totalAllocations ?? 0],
        ['Distributed Allocations', overview.distributedAllocations ?? 0],
        ['Total Food Volume (units)', overview.totalFoodVolume ?? 0],
        ['Estimated Meals Saved', overview.estimatedMealsSaved ?? 0],
        ['CO2 Avoided (kg)', overview.co2AvoidedKg ?? 0],
        ['Total Notifications', overview.totalNotifications ?? 0],
        ['WebSocket Delivered', overview.wsDeliveredNotifications ?? 0],
        ['Read Notifications', overview.readNotifications ?? 0],
      ]
    );
  };

  return (
    <div className="adm-layout">
      {mobileOpen && (
        <div className="adm-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      <aside className={`adm-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="adm-brand">
          <div className="adm-logo">F</div>
          <div>
            <strong>FoodBridge</strong>
            <span>Admin Governance</span>
          </div>
        </div>

        <nav className="adm-nav">
          {ADMIN_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`adm-nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => {
                setTab(item.id);
                setMobileOpen(false);
              }}
            >
              <i className={`bi ${item.icon}`} />
              <span>{item.label}</span>
              {item.id === 'users' && (overview.pendingNgoVerifications ?? 0) > 0 && (
                <span className="adm-pill">{overview.pendingNgoVerifications}</span>
              )}
              {item.id === 'reports' && (overview.openReports ?? 0) > 0 && (
                <span className="adm-pill danger">{overview.openReports}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <div className="adm-health-box">
            <span>Network Health</span>
            <strong>{overview.wsDeliveredNotifications ?? 0} live alerts sent</strong>
            <small>{overview.openReports ?? 0} open moderation report(s)</small>
          </div>
        </div>
      </aside>

      <main className="adm-main">
        <header className="adm-topbar">
          <div className="adm-topbar-left">
            <button
              type="button"
              className="adm-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              <i className="bi bi-list" />
            </button>
            <div>
              <span className="adm-eyebrow">FOODBRIDGE / ADMIN COMMAND</span>
              <h1>{ADMIN_TABS.find((t) => t.id === tab)?.label}</h1>
            </div>
          </div>

          <div className="adm-topbar-right">
            <NotificationCenter
              notifications={notifications}
              unreadCount={unreadCount}
              loading={notifLoading}
              onRefresh={onRefreshNotifications}
              onMarkRead={onMarkRead}
              onMarkAllRead={onMarkAllRead}
            />
            <button
              type="button"
              className="adm-btn-outline"
              onClick={loadAll}
              disabled={loading}
            >
              <i className="bi bi-arrow-clockwise" /> {loading ? 'Syncing...' : 'Refresh'}
            </button>
            <TopbarProfileMenu
              user={user}
              onOpenProfile={() => setTab('profile')}
              onLogout={onLogout}
            />
          </div>
        </header>

        <div className="adm-content">
          {/* OVERVIEW & WASTE REDUCTION REPORTS */}
          {tab === 'overview' && (
            <div className="adm-stack">
              <div className="adm-report-bar">
                <div>
                  <h2>Platform Impact &amp; Food Waste Reduction</h2>
                  <p>Real-time aggregation across MySQL donors, NGOs, receivers, and deliveries.</p>
                </div>
                <div className="adm-report-btns">
                  <button type="button" className="adm-btn-outline" onClick={exportAdminSummaryCsv}>
                    <i className="bi bi-file-earmark-spreadsheet" /> Export Summary CSV
                  </button>
                  <button type="button" className="adm-btn-primary" onClick={() => window.print()}>
                    <i className="bi bi-printer" /> Print Admin Report
                  </button>
                </div>
              </div>

              <div className="adm-kpi-grid">
                <div className="adm-kpi">
                  <span>Registered Donors</span>
                  <strong>{overview.totalDonors ?? 0}</strong>
                  <small>Hotels, restaurants, events</small>
                </div>
                <div className="adm-kpi">
                  <span>Registered NGOs</span>
                  <strong>{overview.totalNgos ?? 0}</strong>
                  <small>{overview.pendingNgoVerifications ?? 0} pending verification</small>
                </div>
                <div className="adm-kpi">
                  <span>Registered Receivers</span>
                  <strong>{overview.totalReceivers ?? 0}</strong>
                  <small>{overview.totalVolunteers ?? 0} volunteers active</small>
                </div>
                <div className="adm-kpi highlight">
                  <span>Est. Meals Rescued</span>
                  <strong>{overview.estimatedMealsSaved ?? 0}</strong>
                  <small>{overview.co2AvoidedKg ?? 0} kg CO₂ prevented</small>
                </div>
              </div>

              <div className="adm-two-col">
                <section className="adm-panel">
                  <h3>Food Volume by Category</h3>
                  {categoryBreakdown.length === 0 ? (
                    <p className="adm-muted">No donation volume data yet.</p>
                  ) : (
                    <div className="adm-bars">
                      {categoryBreakdown.map((row) => (
                        <div key={row.cat} className="adm-bar-item">
                          <div className="adm-bar-label">
                            <strong>{row.cat}</strong>
                            <span>{row.qty} units</span>
                          </div>
                          <div className="adm-bar-track">
                            <div className="adm-bar-fill" style={{ width: `${row.pct}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="adm-panel">
                  <h3>Redistribution &amp; AI Demand Snapshot</h3>
                  <div className="adm-stat-list">
                    <div>
                      <span>Total Donations Listed</span>
                      <strong>{overview.totalDonations ?? 0}</strong>
                    </div>
                    <div>
                      <span>Currently Available</span>
                      <strong>{overview.availableDonations ?? 0}</strong>
                    </div>
                    <div>
                      <span>Requests Approved / Rejected</span>
                      <strong>{overview.approvedRequests ?? 0} / {overview.rejectedRequests ?? 0}</strong>
                    </div>
                    <div>
                      <span>NGO Allocations Distributed</span>
                      <strong>{overview.distributedAllocations ?? 0} / {overview.totalAllocations ?? 0}</strong>
                    </div>
                    <div>
                      <span>Notification Read Rate</span>
                      <strong>
                        {overview.totalNotifications
                          ? `${Math.round(((overview.readNotifications ?? 0) / overview.totalNotifications) * 100)}%`
                          : '0%'}
                      </strong>
                    </div>
                    <div>
                      <span>AI High-Demand Hotspot ({demandForecast?.dataSource || 'BASELINE'})</span>
                      <strong>{demandForecast?.highDemandZone || 'Primary Hub'}</strong>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* USERS & NGO VERIFICATION */}
          {tab === 'users' && (
            <div className="adm-panel">
              <div className="adm-panel-head">
                <div>
                  <h2>User Accounts &amp; NGO Verification</h2>
                  <p>Verify NGOs for priority food alerts and enable/disable user accounts.</p>
                </div>
                <div className="adm-filters">
                  <input
                    type="text"
                    placeholder="Search name, email, city..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                  <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                    <option value="ALL">All Roles</option>
                    <option value="NGO">NGOs</option>
                    <option value="DONOR">Donors</option>
                    <option value="RECEIVER">Receivers</option>
                    <option value="VOLUNTEER">Volunteers</option>
                    <option value="ADMIN">Admins</option>
                  </select>
                </div>
              </div>

              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>User / Organization</th>
                      <th>Role</th>
                      <th>City / Radius</th>
                      <th>Verification</th>
                      <th>Account</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.userId}>
                        <td>
                          <strong>{u.organizationName || u.fullName}</strong>
                          <small>{u.email} {u.registrationNumber ? `· Reg: ${u.registrationNumber}` : ''}</small>
                        </td>
                        <td><span className="adm-role-badge">{u.role}</span></td>
                        <td>{u.city || '—'} · {u.serviceRadiusKm ?? 10} km</td>
                        <td>
                          <span className={`adm-pill-sm ${u.verified ? 'ok' : 'warn'}`}>
                            {u.verified ? 'Verified' : 'Unverified'}
                          </span>
                        </td>
                        <td>
                          <span className={`adm-pill-sm ${u.enabled ? 'ok' : 'bad'}`}>
                            {u.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <div className="adm-actions">
                            {u.role === 'NGO' && (
                              <button
                                type="button"
                                className="adm-btn-sm green"
                                disabled={busyId === `verify-${u.userId}`}
                                onClick={() => handleVerifyNgo(u)}
                              >
                                {u.verified ? 'Revoke' : 'Verify NGO'}
                              </button>
                            )}
                            {u.role !== 'ADMIN' && (
                              <button
                                type="button"
                                className="adm-btn-sm red"
                                disabled={busyId === `toggle-${u.userId}`}
                                onClick={() => handleToggleUserStatus(u)}
                              >
                                {u.enabled ? 'Disable' : 'Enable'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DONATIONS MONITOR */}
          {tab === 'donations' && (
            <div className="adm-panel">
              <div className="adm-panel-head">
                <div>
                  <h2>All Food Donations ({filteredDonations.length})</h2>
                  <p>Live oversight of all donor listings, quantities, and expiry statuses.</p>
                </div>
                <div className="adm-filters">
                  <select value={donationFilter} onChange={(e) => setDonationFilter(e.target.value)}>
                    <option value="ALL">All Statuses</option>
                    <option value="AVAILABLE">Available</option>
                    <option value="RESERVED">Reserved</option>
                    <option value="COLLECTED">Collected</option>
                    <option value="DISTRIBUTED">Distributed</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="UNAVAILABLE">Unavailable</option>
                  </select>
                  <button
                    type="button"
                    className="adm-btn-outline"
                    onClick={() =>
                      exportRowsToCsv(
                        'foodbridge-donations-audit.csv',
                        ['ID', 'Food', 'Category', 'Qty', 'Unit', 'Donor', 'City', 'Status', 'Expiry'],
                        filteredDonations.map((d) => [
                          d.id, d.foodName, d.category, d.quantity, d.unit, d.donorName, d.city || '', d.status, d.expiryAt || '',
                        ])
                      )
                    }
                  >
                    <i className="bi bi-download" /> CSV
                  </button>
                </div>
              </div>

              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Food Item</th>
                      <th>Quantity</th>
                      <th>Donor</th>
                      <th>Location</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDonations.map((d) => (
                      <tr key={d.id}>
                        <td>#{d.id}</td>
                        <td><strong>{d.foodName}</strong><small>{d.category}</small></td>
                        <td>{d.quantity} {d.unit}</td>
                        <td>{d.donorName}</td>
                        <td>{d.city || d.pickupAddress}</td>
                        <td><span className="adm-role-badge">{d.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* REQUESTS & ALLOCATIONS */}
          {tab === 'requests' && (
            <div className="adm-stack">
              <div className="adm-panel">
                <div className="adm-panel-head">
                  <div>
                    <h2>Receiver &amp; NGO Requests ({filteredRequests.length})</h2>
                    <p>Monitor accepted, pending, and rejected requests.</p>
                  </div>
                  <select value={requestFilter} onChange={(e) => setRequestFilter(e.target.value)}>
                    <option value="ALL">All</option>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="COLLECTED">Collected</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Food</th>
                        <th>Donor</th>
                        <th>Requester</th>
                        <th>Qty</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequests.map((r) => (
                        <tr key={r.id}>
                          <td><strong>{r.foodName}</strong></td>
                          <td>{r.donorName}</td>
                          <td>{r.receiverName} ({r.receiverRole})</td>
                          <td>{r.requestedQuantity} {r.unit}</td>
                          <td><span className="adm-role-badge">{r.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="adm-panel">
                <h2>NGO Collection &amp; Distribution Pipeline ({allocations.length})</h2>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Food</th>
                        <th>NGO</th>
                        <th>Beneficiary / Group</th>
                        <th>Volunteer</th>
                        <th>Qty</th>
                        <th>Stage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allocations.map((a) => (
                        <tr key={a.id}>
                          <td><strong>{a.foodName}</strong></td>
                          <td>{a.ngoName}</td>
                          <td>{a.receiverLabel}</td>
                          <td>{a.assignedVolunteerName || 'Unassigned'}</td>
                          <td>{a.allocatedQuantity} {a.unit}</td>
                          <td><span className="adm-role-badge">{a.distributionStatus}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORTED ACCOUNTS */}
          {tab === 'reports' && (
            <div className="adm-panel">
              <div className="adm-panel-head">
                <div>
                  <h2>Reported &amp; Suspicious Accounts ({reports.length})</h2>
                  <p>Review flagged accounts and disable malicious or non-compliant users.</p>
                </div>
              </div>
              {reports.length === 0 ? (
                <p className="adm-muted">No account reports submitted.</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Reported Account</th>
                        <th>Reporter</th>
                        <th>Reason</th>
                        <th>Status</th>
                        <th>Moderation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((rep) => (
                        <tr key={rep.id}>
                          <td>
                            <strong>{rep.reportedUserName} ({rep.reportedUserRole})</strong>
                            <small>{rep.reportedUserEmail}</small>
                          </td>
                          <td>{rep.reporterName}</td>
                          <td>{rep.reason}</td>
                          <td><span className="adm-role-badge">{rep.status}</span></td>
                          <td>
                            {rep.status === 'OPEN' ? (
                              <div className="adm-actions">
                                <button
                                  type="button"
                                  className="adm-btn-sm red"
                                  disabled={busyId === `rep-${rep.id}`}
                                  onClick={() => handleResolveReport(rep.id, 'RESOLVED', true)}
                                >
                                  Disable Account
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn-sm green"
                                  disabled={busyId === `rep-${rep.id}`}
                                  onClick={() => handleResolveReport(rep.id, 'DISMISSED', false)}
                                >
                                  Dismiss
                                </button>
                              </div>
                            ) : (
                              <small className="adm-muted">Handled</small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* NOTIFICATIONS & QR AUDIT */}
          {tab === 'notifications' && (
            <div className="adm-stack">
              <div className="adm-panel">
                <h2>Notification Delivery Log (Latest {notifLogs.length})</h2>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Recipient</th>
                        <th>Title</th>
                        <th>Type / Priority</th>
                        <th>WebSocket</th>
                        <th>Read</th>
                      </tr>
                    </thead>
                    <tbody>
                      {notifLogs.map((n) => (
                        <tr key={n.id}>
                          <td><strong>{n.recipient}</strong><small>{n.recipientRole}</small></td>
                          <td>{n.title}</td>
                          <td>{n.type} · {n.priority}</td>
                          <td>{n.deliveredViaWebSocket ? 'Delivered' : 'Stored'}</td>
                          <td>{n.read ? 'Read' : 'Unread'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="adm-panel">
                <h2>QR Code Verification Audit ({qrLogs.length})</h2>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Token</th>
                        <th>Food</th>
                        <th>Stage</th>
                        <th>Status</th>
                        <th>Verified By</th>
                        <th>Verified At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {qrLogs.map((q) => (
                        <tr key={q.id}>
                          <td><code>{q.token}</code></td>
                          <td>{q.foodName}</td>
                          <td>{q.stage}</td>
                          <td><span className="adm-role-badge">{q.status}</span></td>
                          <td>{q.verifiedByName ? `${q.verifiedByName} (${q.verifiedByRole})` : '—'}</td>
                          <td>{q.verifiedAt ? new Date(q.verifiedAt).toLocaleString() : 'Pending'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN PROFILE */}
          {tab === 'profile' && (
            <ProfileSettingsPanel
              user={user}
              onProfileSaved={(updated) => onUserUpdate?.(updated)}
            />
          )}
        </div>
      </main>

      <ToastStack toasts={toasts} onDismiss={onDismissToast} />
    </div>
  );
}
