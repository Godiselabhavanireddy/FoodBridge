import { useState } from 'react';
import { LOCATION_HUBS } from '../utils/foodMedia';
import './LocationPicker.css';

export default function LocationPicker({
  value = {},
  onChange,
  compact = false,
  label = 'Location & Coordinates',
}) {
  const [detecting, setDetecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const updateFields = (patch) => {
    onChange?.({
      ...value,
      ...patch,
    });
  };

  const detectGps = () => {
    if (!navigator.geolocation) {
      setStatusMsg('Geolocation is not supported in this browser. Pick a hub below.');
      return;
    }

    setDetecting(true);
    setStatusMsg('Detecting GPS coordinates...');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let city = value.city || '';
        let locality = value.locality || '';
        let pickupAddress = value.pickupAddress || '';

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
          );
          if (res.ok) {
            const geo = await res.json();
            const addr = geo.address || {};
            city = addr.city || addr.town || addr.state_district || city;
            locality =
              addr.suburb || addr.neighbourhood || addr.road || locality;
            if (!pickupAddress && geo.display_name) {
              pickupAddress = geo.display_name;
            }
          }
        } catch {
          // Offline or rate-limited: keep raw coordinates cleanly
        }

        updateFields({
          latitude: lat,
          longitude: lng,
          city,
          locality,
          pickupAddress:
            pickupAddress ||
            `${locality || 'Current GPS Area'}${city ? `, ${city}` : ''}`,
        });
        setStatusMsg(`GPS locked (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        setDetecting(false);
      },
      () => {
        setStatusMsg(
          'Location permission denied or unavailable. Choose a neighborhood hub below.'
        );
        setDetecting(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const applyHub = (hub) => {
    updateFields({
      latitude: hub.latitude,
      longitude: hub.longitude,
      city: hub.city,
      locality: hub.locality,
      pickupAddress: value.pickupAddress || `${hub.locality}, ${hub.city}`,
    });
    setStatusMsg(`Selected ${hub.name}`);
  };

  return (
    <div className={`fb-loc-picker ${compact ? 'is-compact' : ''}`}>
      <div className="fb-loc-top">
        <div className="fb-loc-title">
          <i className="bi bi-geo-alt-fill" />
          <span>{label}</span>
        </div>

        <button
          type="button"
          className="fb-loc-gps-btn"
          onClick={detectGps}
          disabled={detecting}
        >
          <i className={`bi ${detecting ? 'bi-hourglass-split' : 'bi-crosshair'}`} />
          {detecting ? 'Locating...' : 'Detect My Location'}
        </button>
      </div>

      <div className="fb-loc-hubs">
        <span className="fb-loc-hub-label">Quick Hubs:</span>
        {LOCATION_HUBS.map((hub) => {
          const active =
            Number(value.latitude) === hub.latitude &&
            Number(value.longitude) === hub.longitude;
          return (
            <button
              key={hub.name}
              type="button"
              className={`fb-loc-hub-pill ${active ? 'active' : ''}`}
              onClick={() => applyHub(hub)}
            >
              {hub.locality}
            </button>
          );
        })}
      </div>

      {!compact && (
        <div className="fb-loc-grid">
          <div className="fb-loc-field">
            <label>City</label>
            <input
              type="text"
              value={value.city || ''}
              onChange={(e) => updateFields({ city: e.target.value })}
              placeholder="e.g. Bengaluru"
            />
          </div>

          <div className="fb-loc-field">
            <label>Locality / Area</label>
            <input
              type="text"
              value={value.locality || ''}
              onChange={(e) => updateFields({ locality: e.target.value })}
              placeholder="e.g. Indiranagar"
            />
          </div>

          <div className="fb-loc-field">
            <label>Latitude</label>
            <input
              type="number"
              step="0.000001"
              value={value.latitude ?? ''}
              onChange={(e) =>
                updateFields({
                  latitude: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="12.9784"
            />
          </div>

          <div className="fb-loc-field">
            <label>Longitude</label>
            <input
              type="number"
              step="0.000001"
              value={value.longitude ?? ''}
              onChange={(e) =>
                updateFields({
                  longitude: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="77.6408"
            />
          </div>
        </div>
      )}

      {(statusMsg || (value.latitude != null && value.longitude != null)) && (
        <div className="fb-loc-status">
          <i className="bi bi-pin-map-fill" />
          <span>
            {statusMsg ||
              `Active coordinates: ${Number(value.latitude).toFixed(4)}, ${Number(
                value.longitude
              ).toFixed(4)}`}
          </span>
        </div>
      )}
    </div>
  );
}
