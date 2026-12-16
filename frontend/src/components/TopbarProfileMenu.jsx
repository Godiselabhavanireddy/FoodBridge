import { useEffect, useRef, useState } from 'react';
import './TopbarProfileMenu.css';

export default function TopbarProfileMenu({
  user,
  onOpenProfile,
  onLogout,
  variant = 'light',
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const initials = String(user?.fullName || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const roleLabel =
    {
      DONOR: 'Food Donor',
      NGO: 'NGO Partner',
      RECEIVER: 'Beneficiary / Receiver',
      VOLUNTEER: 'Volunteer',
      ADMIN: 'System Admin',
    }[user?.role] || user?.role || 'Member';

  return (
    <div className={`fb-prof-menu-wrap variant-${variant}`} ref={wrapRef}>
      <button
        type="button"
        className="fb-prof-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Account menu"
      >
        <span className="fb-prof-avatar">{initials}</span>
        <span className="fb-prof-summary">
          <strong>{user?.organizationName || user?.fullName || 'Account'}</strong>
          <small>{roleLabel}</small>
        </span>
        <i className={`bi bi-chevron-${open ? 'up' : 'down'}`} />
      </button>

      {open && (
        <div className="fb-prof-dropdown" role="menu">
          <div className="fb-prof-dd-head">
            <div className="fb-prof-avatar lg">{initials}</div>
            <div>
              <strong>{user?.fullName || 'FoodBridge User'}</strong>
              <span>{user?.email}</span>
              <div className="fb-prof-badges">
                <span className="fb-prof-role-tag">{roleLabel}</span>
                {user?.role === 'NGO' && (
                  <span className={`fb-prof-ver ${user?.verified ? 'ok' : 'wait'}`}>
                    {user?.verified ? 'Verified' : 'Pending'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="fb-prof-dd-meta">
            <div>
              <i className="bi bi-geo-alt" />
              <span>
                {user?.locality || user?.city
                  ? `${user?.locality ? `${user.locality}, ` : ''}${user?.city || ''}`
                  : 'Location not set'}
              </span>
            </div>
            <div>
              <i className="bi bi-broadcast" />
              <span>Alert radius: {user?.serviceRadiusKm ?? 10} km</span>
            </div>
          </div>

          <div className="fb-prof-dd-actions">
            {onOpenProfile && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenProfile();
                }}
              >
                <i className="bi bi-person-gear" /> Profile &amp; Alert Settings
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="is-danger"
              onClick={() => {
                setOpen(false);
                onLogout?.();
              }}
            >
              <i className="bi bi-box-arrow-right" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
