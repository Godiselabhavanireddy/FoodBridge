import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiJson } from '../services/api';
import {
  buildDirectionsUrl,
  calculateDistanceKm,
  getFoodImage,
} from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import FoodMapExplorer from './FoodMapExplorer';
import LocationPicker from './LocationPicker';
import './AvailableFoodBoard.css';

const CATEGORIES = [
  'ALL',
  'COOKED FOOD',
  'FRUITS',
  'VEGETABLES',
  'BAKERY',
  'PACKAGED FOOD',
  'GROCERIES',
  'SWEETS',
  'BEVERAGES',
];

export default function AvailableFoodBoard({
  user,
  liveSignal = 0,
  readOnly = true,
  title = 'Common Food Available Feed',
  subtitle = 'Real-time surplus food published across the FoodBridge network.',
}) {
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [radiusKm, setRadiusKm] = useState(0);
  const [sortBy, setSortBy] = useState('EXPIRING_SOON');
  const [viewMode, setViewMode] = useState('grid');
  const [location, setLocation] = useState({
    latitude: user?.latitude ?? 12.9784,
    longitude: user?.longitude ?? 77.6408,
    city: user?.city || 'Bengaluru',
    locality: user?.locality || 'Indiranagar',
  });

  const loadAvailable = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (location.latitude != null && location.longitude != null) {
        params.set('lat', String(location.latitude));
        params.set('lng', String(location.longitude));
      }
      if (radiusKm > 0) params.set('radiusKm', String(radiusKm));
      if (category !== 'ALL') params.set('category', category);
      params.set('sortBy', sortBy);

      const data = await apiJson(`/api/donations/available?${params.toString()}`);
      setDonations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Unable to load available food listings.');
    } finally {
      setLoading(false);
    }
  }, [location.latitude, location.longitude, radiusKm, category, sortBy]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadAvailable();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAvailable, liveSignal]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return donations
      .map((d) => ({
        ...d,
        computedDistance:
          d.distanceKm ??
          calculateDistanceKm(
            location.latitude,
            location.longitude,
            d.latitude,
            d.longitude
          ),
      }))
      .filter((d) => {
        if (!q) return true;
        return (
          String(d.foodName || '').toLowerCase().includes(q) ||
          String(d.category || '').toLowerCase().includes(q) ||
          String(d.city || '').toLowerCase().includes(q) ||
          String(d.locality || '').toLowerCase().includes(q) ||
          String(d.pickupAddress || '').toLowerCase().includes(q)
        );
      });
  }, [donations, search, location.latitude, location.longitude]);

  return (
    <section className="fb-avail-board">
      <div className="fb-avail-head">
        <div>
          <span className="fb-avail-eyebrow">LIVE NETWORK AVAILABILITY</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <div className="fb-avail-head-actions">
          <div className="fb-avail-view-toggle">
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
              <i className="bi bi-geo-alt-fill" /> Map
            </button>
          </div>
          <button
            type="button"
            className="fb-avail-refresh"
            onClick={loadAvailable}
            disabled={loading}
          >
            <i className="bi bi-arrow-clockwise" /> {loading ? 'Syncing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="fb-avail-filters">
        <LocationPicker
          compact
          label="Reference Location"
          value={location}
          onChange={setLocation}
        />

        <div className="fb-avail-controls">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search food name, category, city, locality..."
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
          >
            <option value={0}>All Distances</option>
            <option value={5}>Within 5 km</option>
            <option value={10}>Within 10 km</option>
            <option value={25}>Within 25 km</option>
            <option value={50}>Within 50 km</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="EXPIRING_SOON">Expiring Soonest</option>
            <option value="NEAREST">Nearest First</option>
            <option value="NEWEST">Newest First</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="fb-avail-error" role="alert">
          <i className="bi bi-exclamation-triangle-fill" /> {error}
        </div>
      )}

      {loading ? (
        <div className="fb-avail-empty">Loading live food listings...</div>
      ) : viewMode === 'map' ? (
        <FoodMapExplorer
          donations={filtered}
          userLocation={location}
          radiusKm={radiusKm || 25}
        />
      ) : filtered.length === 0 ? (
        <div className="fb-avail-empty">
          <i className="bi bi-basket2" />
          <h3>No active food donations matching filters</h3>
          <p>New donations published by donors appear here automatically in real time.</p>
        </div>
      ) : (
        <div className="fb-avail-grid">
          {filtered.map((d) => (
            <article key={d.id} className="fb-avail-card">
              <div className="fb-avail-img-wrap">
                <img src={getFoodImage(d)} alt={d.foodName} />
                <span className="fb-avail-cat">{d.category}</span>
                {d.computedDistance != null && (
                  <span className="fb-avail-dist">{d.computedDistance} km</span>
                )}
              </div>
              <div className="fb-avail-body">
                <div className="fb-avail-status-row">
                  <span className="fb-avail-badge">{d.status || 'AVAILABLE'}</span>
                  <strong className="fb-avail-qty">
                    {d.quantity} {d.unit}
                  </strong>
                </div>
                <h3>{d.foodName}</h3>
                <ExpiryCountdown
                  expiryAt={d.expiryAt}
                  preparedAt={d.preparedAt}
                  createdAt={d.createdAt}
                />
                <p className="fb-avail-loc">
                  <i className="bi bi-geo-alt-fill" />{' '}
                  {d.locality || d.city || d.pickupAddress}
                </p>
                {d.description && (
                  <p className="fb-avail-desc">{d.description}</p>
                )}
                <div className="fb-avail-card-foot">
                  <a
                    href={buildDirectionsUrl(d)}
                    target="_blank"
                    rel="noreferrer"
                    className="fb-avail-map-link"
                  >
                    <i className="bi bi-sign-turn-right-fill" /> Directions
                  </a>
                  {readOnly && (
                    <span className="fb-avail-ro-note">
                      Donor: {d.donorName || 'Verified Donor'}
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
