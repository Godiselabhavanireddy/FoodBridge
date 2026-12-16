import { useEffect, useState } from 'react';
import LocationPicker from './LocationPicker';
import './ProfileSettingsPanel.css';

export default function ProfileSettingsPanel({ user, onProfileSaved }) {
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    city: user?.city || '',
    locality: user?.locality || '',
    latitude: user?.latitude ?? 12.9784,
    longitude: user?.longitude ?? 77.6408,
    serviceRadiusKm: user?.serviceRadiusKm ?? 10,
    organizationName: user?.organizationName || '',
    registrationNumber: user?.registrationNumber || '',
    volunteerCapacity: user?.volunteerCapacity ?? 5,
    notificationsEnabled: user?.notificationsEnabled ?? true,
    pushEnabled: user?.pushEnabled ?? true,
  });
  const [verified, setVerified] = useState(user?.verified ?? false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const token = localStorage.getItem('foodbridgeToken');
        const res = await fetch('/api/user/profile', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        setForm({
          fullName: data.fullName || '',
          phone: data.phone || '',
          city: data.city || '',
          locality: data.locality || '',
          latitude: data.latitude ?? 12.9784,
          longitude: data.longitude ?? 77.6408,
          serviceRadiusKm: data.serviceRadiusKm ?? 10,
          organizationName: data.organizationName || '',
          registrationNumber: data.registrationNumber || '',
          volunteerCapacity: data.volunteerCapacity ?? 5,
          notificationsEnabled: data.notificationsEnabled ?? true,
          pushEnabled: data.pushEnabled ?? true,
        });
        setVerified(Boolean(data.verified));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      const token = localStorage.getItem('foodbridgeToken');
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...form,
          serviceRadiusKm: Number(form.serviceRadiusKm) || 10,
          volunteerCapacity: Number(form.volunteerCapacity) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update profile');
      }
      setStatusMsg('Profile, location, and notification preferences saved!');
      onProfileSaved?.(data);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const isNgo = user?.role === 'NGO';

  return (
    <form className="fb-profile-panel" onSubmit={handleSave}>
      <div className="fb-profile-header">
        <div>
          <span className="fb-profile-eyebrow">ACCOUNT &amp; PREFERENCES</span>
          <h2>Profile, Location &amp; Alert Settings</h2>
          <p>Manage your contact details, service radius, and real-time notification settings.</p>
        </div>
        {isNgo && (
          <span className={`fb-verify-pill ${verified ? 'is-verified' : 'is-pending'}`}>
            <i className={`bi ${verified ? 'bi-patch-check-fill' : 'bi-hourglass-split'}`} />
            {verified ? 'Verified NGO' : 'Pending Admin Verification'}
          </span>
        )}
      </div>

      {loading ? (
        <p className="fb-profile-loading">Loading profile...</p>
      ) : (
        <>
          <div className="fb-profile-grid">
            <div className="fb-prof-field">
              <label>Full Name</label>
              <input
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                required
              />
            </div>

            <div className="fb-prof-field">
              <label>Phone Number</label>
              <input
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>

            <div className="fb-prof-field">
              <label>Notification Service Radius (km)</label>
              <select
                value={form.serviceRadiusKm}
                onChange={(e) =>
                  setForm((p) => ({ ...p, serviceRadiusKm: Number(e.target.value) }))
                }
              >
                <option value={2}>2 km (Hyper-local)</option>
                <option value={5}>5 km</option>
                <option value={10}>10 km (Recommended)</option>
                <option value={25}>25 km</option>
                <option value={50}>50 km (Metro-wide)</option>
              </select>
            </div>

            {isNgo && (
              <>
                <div className="fb-prof-field">
                  <label>NGO / Organization Name</label>
                  <input
                    value={form.organizationName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, organizationName: e.target.value }))
                    }
                    placeholder="e.g. Hope Meals Foundation"
                  />
                </div>
                <div className="fb-prof-field">
                  <label>NGO Registration Number</label>
                  <input
                    value={form.registrationNumber}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, registrationNumber: e.target.value }))
                    }
                    placeholder="Trust / 80G / Society Reg #"
                  />
                </div>
                <div className="fb-prof-field">
                  <label>Available Volunteer Capacity</label>
                  <input
                    type="number"
                    min="0"
                    value={form.volunteerCapacity}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, volunteerCapacity: Number(e.target.value) }))
                    }
                  />
                </div>
              </>
            )}
          </div>

          <LocationPicker
            label="Saved Home / Organization Location (used for nearby notifications)"
            value={form}
            onChange={(loc) => setForm((p) => ({ ...p, ...loc }))}
          />

          <div className="fb-pref-toggles">
            <label className="fb-toggle-item">
              <input
                type="checkbox"
                checked={form.notificationsEnabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, notificationsEnabled: e.target.checked }))
                }
              />
              <span>Receive nearby food availability &amp; status notifications</span>
            </label>

            <label className="fb-toggle-item">
              <input
                type="checkbox"
                checked={form.pushEnabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, pushEnabled: e.target.checked }))
                }
              />
              <span>Enable browser push alerts when tab is open</span>
            </label>
          </div>

          {statusMsg && <div className="fb-profile-status">{statusMsg}</div>}

          <div className="fb-profile-actions">
            <button type="submit" className="fb-profile-save-btn" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile & Preferences'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
