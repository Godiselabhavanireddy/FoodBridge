import { useEffect, useMemo, useState } from 'react';
import { getFoodImage } from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import './DonorOverview.css';

function DonorOverview({
  user,
  donations = [],
  requests = [],
  stats = {},
  loading = false,
  onNavigate,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const displayName = useMemo(() => {
    const name = String(user?.fullName || '').trim();
    return name || 'Food Donor';
  }, [user]);

  const urgentDonations = useMemo(() => {
    return donations
      .filter((d) => d.status === 'AVAILABLE' && d.expiryAt)
      .filter((d) => new Date(d.expiryAt).getTime() > nowMs)
      .sort((a, b) => new Date(a.expiryAt) - new Date(b.expiryAt))
      .slice(0, 3);
  }, [donations, nowMs]);

  const pendingRequestCount = useMemo(
    () => requests.filter((r) => r.status === 'PENDING').length,
    [requests]
  );

  const monthlyActivity = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: date.toLocaleString('en-IN', { month: 'short' }),
        count: 0,
      };
    });

    donations.forEach((donation) => {
      const refDate = donation.preparedAt || donation.createdAt;
      if (!refDate) return;
      const date = new Date(refDate);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const month = months.find((item) => item.key === key);
      if (month) month.count += 1;
    });

    return months;
  }, [donations]);

  const maximumActivity = Math.max(
    1,
    ...monthlyActivity.map((month) => month.count)
  );

  const statCards = [
    {
      label: 'Total donations',
      value: stats.total ?? 0,
      detail: 'All submitted listings',
      icon: 'bi-box-seam-fill',
      color: 'green',
    },
    {
      label: 'Active & available',
      value: stats.available ?? 0,
      detail: 'Live for nearby rescue',
      icon: 'bi-broadcast',
      color: 'orange',
    },
    {
      label: 'Pending requests',
      value: pendingRequestCount,
      detail: 'Awaiting your approval',
      icon: 'bi-inbox-fill',
      color: 'blue',
    },
    {
      label: 'Surplus rescued',
      value: stats.foodSaved ?? 0,
      detail: 'Total units contributed',
      icon: 'bi-heart-pulse-fill',
      color: 'purple',
    },
  ];

  return (
    <main className="donor-overview">
      {/* HERO SECTION WITH REAL EDITORIAL IMAGE */}
      <section className="overview-hero">
        <div className="overview-hero-copy">
          <div className="overview-eyebrow">
            <span className="overview-eyebrow-dot" />
            FOODBRIDGE / DONOR COMMAND CENTER
          </div>

          <h1>
            Welcome back, <span>{displayName}</span>
          </h1>

          <p>
            Publish surplus food with GPS pickup coordinates, track live expiry
            countdowns, and approve requests from verified NGOs and neighbors.
          </p>

          <div className="overview-hero-actions">
            <button
              type="button"
              className="overview-create-button"
              onClick={() => onNavigate?.('add-donation')}
            >
              <i className="bi bi-plus-circle-fill" />
              Donate Surplus Food
              <span className="button-arrow">→</span>
            </button>

            <button
              type="button"
              className="overview-secondary-button"
              onClick={() => onNavigate?.('requests')}
            >
              <i className="bi bi-inbox-fill" />
              Review Requests ({pendingRequestCount})
            </button>
          </div>
        </div>

        <div className="overview-hero-media">
          <div className="overview-photo-frame">
            <img
              src="/images/hero-community.jpg"
              alt="FoodBridge community surplus sharing"
              className="overview-hero-photo"
            />
            <div className="overview-photo-badge">
              <i className="bi bi-shield-check" />
              <div>
                <strong>Real-Time Rescue</strong>
                <small>Expiry &amp; Geo-matched drops</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* STATISTICS */}
      <section className="overview-stats-grid">
        {statCards.map((card) => (
          <article className="overview-stat-card" key={card.label}>
            <div className="overview-stat-top">
              <span className="overview-stat-label">{card.label}</span>
              <span className={`overview-stat-icon ${card.color}`}>
                <i className={`bi ${card.icon}`} />
              </span>
            </div>
            <strong className="overview-stat-value">{card.value}</strong>
            <span className="overview-stat-detail">{card.detail}</span>
            <div className="overview-stat-decoration" />
          </article>
        ))}
      </section>

      {/* LIVE EXPIRY COUNTDOWN SPOTLIGHT */}
      <section className="overview-urgent-section">
        <div className="overview-activity-header">
          <div>
            <div className="overview-section-eyebrow">LIVE EXPIRY WATCH</div>
            <h2>Active food countdowns</h2>
            <p>
              Donations approaching expiry are automatically prioritized to nearby receivers.
            </p>
          </div>
          <button
            type="button"
            className="overview-link-btn"
            onClick={() => onNavigate?.('my-donations')}
          >
            View all donations <i className="bi bi-arrow-right" />
          </button>
        </div>

        {urgentDonations.length === 0 ? (
          <div className="overview-urgent-empty">
            <i className="bi bi-clock-history" />
            <div>
              <strong>No active countdowns right now</strong>
              <p>Add a surplus food donation with an expiry time to see live countdown tracking.</p>
            </div>
            <button
              type="button"
              className="overview-create-button"
              onClick={() => onNavigate?.('add-donation')}
            >
              Add Donation
            </button>
          </div>
        ) : (
          <div className="overview-urgent-grid">
            {urgentDonations.map((item) => (
              <article className="overview-urgent-card" key={item.id}>
                <div className="overview-urgent-top">
                  <img
                    src={getFoodImage(item)}
                    alt={item.foodName}
                    className="overview-urgent-thumb"
                  />
                  <div>
                    <span className="overview-urgent-cat">{item.category}</span>
                    <h3>{item.foodName}</h3>
                    <small>
                      {item.quantity} {item.unit} · {item.locality || item.city || item.pickupAddress}
                    </small>
                  </div>
                </div>
                <ExpiryCountdown
                  expiryAt={item.expiryAt}
                  preparedAt={item.preparedAt}
                  createdAt={item.createdAt}
                />
              </article>
            ))}
          </div>
        )}
      </section>

      {/* DONATION ACTIVITY */}
      <section className="overview-activity-card">
        <div className="overview-activity-header">
          <div>
            <div className="overview-section-eyebrow">PERFORMANCE</div>
            <h2>Donation activity</h2>
            <p>Your donation submissions over the last six months.</p>
          </div>
          <span className="overview-period-pill">LAST 6 MONTHS</span>
        </div>

        {loading ? (
          <div className="overview-chart-message">Loading donation activity...</div>
        ) : (
          <div className="overview-chart">
            <div className="overview-chart-grid">
              <div className="overview-chart-line line-one" />
              <div className="overview-chart-line line-two" />
              <div className="overview-chart-line line-three" />
            </div>

            <div className="overview-chart-bars">
              {monthlyActivity.map((month) => {
                const height =
                  month.count === 0
                    ? 6
                    : Math.max(14, (month.count / maximumActivity) * 100);

                return (
                  <div className="overview-chart-column" key={month.key}>
                    <strong className="overview-chart-count">{month.count}</strong>
                    <div className="overview-chart-bar-area">
                      <div
                        className={`overview-chart-bar ${
                          month.count > 0 ? 'has-data' : ''
                        }`}
                        style={{ height: `${height}%` }}
                        title={`${month.count} donation(s)`}
                      />
                    </div>
                    <span className="overview-chart-month">{month.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* QUICK ACTIONS */}
      <section className="overview-quick-actions">
        <div className="overview-quick-actions-header">
          <div>
            <span className="overview-section-eyebrow">QUICK ACTIONS</span>
            <h2>What would you like to do?</h2>
            <p>Coordinate pickups, view redistribution status, and track community impact.</p>
          </div>
        </div>

        <div className="overview-quick-actions-grid">
          <button
            type="button"
            className="overview-quick-action-card"
            onClick={() => onNavigate?.('add-donation')}
          >
            <span className="overview-quick-action-icon">
              <i className="bi bi-plus-square-fill" />
            </span>
            <span className="overview-quick-action-content">
              <strong>Add Surplus Donation</strong>
              <small>Include food photo, GPS coordinates, and expiry countdown.</small>
            </span>
            <span className="overview-quick-action-arrow">→</span>
          </button>

          <button
            type="button"
            className="overview-quick-action-card"
            onClick={() => onNavigate?.('redistribution')}
          >
            <span className="overview-quick-action-icon">
              <i className="bi bi-arrow-left-right" />
            </span>
            <span className="overview-quick-action-content">
              <strong>Live Redistribution Pipeline</strong>
              <small>Track requested, approved, and completed meal handovers.</small>
            </span>
            <span className="overview-quick-action-arrow">→</span>
          </button>
        </div>
      </section>
    </main>
  );
}

export default DonorOverview;
