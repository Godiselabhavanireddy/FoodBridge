import { useEffect, useMemo, useState } from 'react';
import {
  buildDirectionsUrl,
  calculateDistanceKm,
  getFoodImage,
} from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import './FoodMapExplorer.css';

function getUrgencyTier(expiryAt, nowMs) {
  if (!expiryAt) return 'fresh';
  const hours = (new Date(expiryAt).getTime() - nowMs) / 3600000;
  if (hours <= 0) return 'expired';
  if (hours <= 1) return 'critical';
  if (hours <= 6) return 'soon';
  return 'fresh';
}

export default function FoodMapExplorer({
  donations = [],
  userLocation = { latitude: 12.9784, longitude: 77.6408, locality: 'Indiranagar' },
  radiusKm = 15,
  onSelectDonation,
  actionLabel = 'Request Food',
}) {
  const [selectedId, setSelectedId] = useState(
    () => (donations.length > 0 ? donations[0].id : null)
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const effectiveRadius = radiusKm > 0 ? radiusKm : 25;

  const plottedDonations = useMemo(() => {
    const baseLat = userLocation?.latitude ?? 12.9784;
    const baseLng = userLocation?.longitude ?? 77.6408;

    return donations.map((donation, idx) => {
      const dist =
        donation.distanceKm ??
        calculateDistanceKm(
          baseLat,
          baseLng,
          donation.latitude,
          donation.longitude
        );

      const hasCoords =
        donation.latitude != null && donation.longitude != null;

      let xPercent;
      let yPercent;

      if (hasCoords) {
        const dLatKm = (donation.latitude - baseLat) * 111.0;
        const dLngKm =
          (donation.longitude - baseLng) *
          111.0 *
          Math.cos((baseLat * Math.PI) / 180);

        const maxScaleKm = effectiveRadius * 1.1;
        const normX = Math.max(-0.85, Math.min(0.85, dLngKm / maxScaleKm));
        const normY = Math.max(-0.85, Math.min(0.85, -dLatKm / maxScaleKm));

        xPercent = 50 + normX * 42;
        yPercent = 50 + normY * 42;
      } else {
        const angle = (idx * 137.5 * Math.PI) / 180;
        const ring = 26 + (idx % 3) * 8;
        xPercent = 50 + Math.cos(angle) * ring;
        yPercent = 50 + Math.sin(angle) * ring;
      }

      return {
        ...donation,
        computedDistance: dist,
        xPercent,
        yPercent,
        hasCoords,
        urgency: getUrgencyTier(donation.expiryAt, nowMs),
      };
    });
  }, [donations, userLocation, effectiveRadius, nowMs]);

  const activeDonation =
    plottedDonations.find((d) => d.id === selectedId) ||
    plottedDonations[0] ||
    null;

  return (
    <div className="fb-map-explorer">
      <div className="fb-radar-stage">
        <div className="fb-radar-hud-top">
          <span className="fb-radar-chip">
            <i className="bi bi-broadcast-pin" />
            Radius: {radiusKm > 0 ? `${radiusKm} km` : 'All Areas'}
          </span>
          <span className="fb-radar-chip">
            <i className="bi bi-pin-map-fill" />
            {plottedDonations.length} Active Drop{plottedDonations.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="fb-radar-canvas">
          {/* Grid lines & concentric distance rings */}
          <div className="fb-radar-grid" />
          <div className="fb-radar-ring ring-outer">
            <span>{Math.round(effectiveRadius)} km</span>
          </div>
          <div className="fb-radar-ring ring-mid">
            <span>{Math.round(effectiveRadius * 0.6)} km</span>
          </div>
          <div className="fb-radar-ring ring-inner">
            <span>{Math.max(1, Math.round(effectiveRadius * 0.3))} km</span>
          </div>

          {/* Center User Marker */}
          <div
            className="fb-radar-you"
            title={`Your Location (${userLocation?.locality || 'Current Position'})`}
          >
            <span className="fb-radar-you-pulse" />
            <span className="fb-radar-you-dot">
              <i className="bi bi-person-fill" />
            </span>
            <small>You</small>
          </div>

          {/* Donation Pins */}
          {plottedDonations.map((item) => {
            const isSelected = activeDonation?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`fb-radar-pin pin-${item.urgency} ${isSelected ? 'is-selected' : ''}`}
                style={{
                  left: `${item.xPercent}%`,
                  top: `${item.yPercent}%`,
                }}
                onClick={() => setSelectedId(item.id)}
                title={`${item.foodName} (${item.computedDistance != null ? `${item.computedDistance} km` : 'Area'})`}
              >
                <i className="bi bi-bag-heart-fill" />
                <span className="fb-pin-tag">
                  {item.foodName}
                  {item.computedDistance != null ? ` · ${item.computedDistance} km` : ''}
                </span>
              </button>
            );
          })}
        </div>

        <div className="fb-radar-legend">
          <span><i className="dot fresh" /> Fresh (&gt;6h)</span>
          <span><i className="dot soon" /> Expiring Soon (1–6h)</span>
          <span><i className="dot critical" /> Critical (&lt;1h)</span>
        </div>
      </div>

      {/* Side Inspector Panel */}
      <aside className="fb-map-inspector">
        {!activeDonation ? (
          <div className="fb-map-empty">
            <i className="bi bi-map" />
            <h3>No active food drops nearby</h3>
            <p>Expand your radius filter or refresh to discover new surplus food donations.</p>
          </div>
        ) : (
          <div className="fb-map-detail-card">
            <div className="fb-map-detail-img-wrap">
              <img
                src={getFoodImage(activeDonation)}
                alt={activeDonation.foodName}
              />
              <span className="fb-map-cat-badge">{activeDonation.category}</span>
              {activeDonation.computedDistance != null && (
                <span className="fb-map-dist-badge">
                  <i className="bi bi-geo-alt-fill" /> {activeDonation.computedDistance} km away
                </span>
              )}
            </div>

            <div className="fb-map-detail-body">
              <h3>{activeDonation.foodName}</h3>
              <div className="fb-map-qty">
                {activeDonation.quantity} {activeDonation.unit} available
              </div>

              <ExpiryCountdown
                expiryAt={activeDonation.expiryAt}
                preparedAt={activeDonation.preparedAt}
                createdAt={activeDonation.createdAt}
              />

              <div className="fb-map-meta-list">
                <div>
                  <i className="bi bi-person-badge" />
                  <span>Donor: <strong>{activeDonation.donorName || 'Donor'}</strong></span>
                </div>
                <div>
                  <i className="bi bi-geo-alt" />
                  <span>
                    {activeDonation.pickupAddress}
                    {activeDonation.city ? ` · ${activeDonation.city}` : ''}
                  </span>
                </div>
              </div>

              <div className="fb-map-actions">
                <a
                  href={buildDirectionsUrl(activeDonation)}
                  target="_blank"
                  rel="noreferrer"
                  className="fb-map-dir-btn"
                >
                  <i className="bi bi-sign-turn-right-fill" /> Directions
                </a>
                {onSelectDonation && (
                  <button
                    type="button"
                    className="fb-map-req-btn"
                    onClick={() => onSelectDonation(activeDonation)}
                  >
                    {actionLabel} <i className="bi bi-arrow-right" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
