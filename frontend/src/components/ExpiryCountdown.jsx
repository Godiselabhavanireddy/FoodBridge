import { useEffect, useMemo, useState } from 'react';
import './ExpiryCountdown.css';

function computeCountdown(expiryAt, preparedAt, createdAt, nowMs) {
  if (!expiryAt) {
    return {
      expired: false,
      tier: 'unknown',
      label: 'No expiry set',
      compact: '—',
      progress: 100,
      remainingMs: null,
    };
  }

  const endMs = new Date(expiryAt).getTime();
  if (Number.isNaN(endMs)) {
    return {
      expired: false,
      tier: 'unknown',
      label: 'Invalid date',
      compact: '—',
      progress: 100,
      remainingMs: null,
    };
  }

  const remainingMs = endMs - nowMs;
  if (remainingMs <= 0) {
    return {
      expired: true,
      tier: 'expired',
      label: 'Expired',
      compact: 'EXPIRED',
      progress: 0,
      remainingMs: 0,
    };
  }

  const totalSec = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n) => String(n).padStart(2, '0');
  const formatted =
    days > 0
      ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
      : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;

  const remainingHours = remainingMs / 3600000;
  let tier = 'fresh';
  let statusText = 'Fresh';
  if (remainingHours <= 1) {
    tier = 'critical';
    statusText = 'Rescue Now';
  } else if (remainingHours <= 6) {
    tier = 'soon';
    statusText = 'Expiring Soon';
  }

  const startRef = preparedAt || createdAt;
  let progress = 65;
  if (startRef) {
    const startMs = new Date(startRef).getTime();
    if (!Number.isNaN(startMs) && endMs > startMs) {
      progress = Math.max(
        4,
        Math.min(100, ((endMs - nowMs) / (endMs - startMs)) * 100)
      );
    }
  } else {
    progress = Math.max(5, Math.min(100, (remainingHours / 24) * 100));
  }

  return {
    expired: false,
    tier,
    label: statusText,
    compact: formatted,
    progress: Math.round(progress),
    remainingMs,
    days,
    hours,
    minutes,
    seconds,
  };
}

export default function ExpiryCountdown({
  expiryAt,
  preparedAt,
  createdAt,
  compact = false,
  onExpire,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const info = useMemo(
    () => computeCountdown(expiryAt, preparedAt, createdAt, nowMs),
    [expiryAt, preparedAt, createdAt, nowMs]
  );

  useEffect(() => {
    if (info.expired && onExpire) {
      onExpire();
    }
  }, [info.expired, onExpire]);

  if (compact) {
    return (
      <span className={`expiry-pill expiry-${info.tier}`} title={`Expiry: ${expiryAt || ''}`}>
        <i className={`bi ${info.expired ? 'bi-x-octagon-fill' : 'bi-stopwatch-fill'}`} />
        <span className="expiry-mono">{info.compact}</span>
      </span>
    );
  }

  return (
    <div className={`expiry-box expiry-${info.tier}`}>
      <div className="expiry-box-top">
        <span className="expiry-status-label">
          <span className="expiry-dot" />
          <i className="bi bi-hourglass-split" />
          {info.label}
        </span>
        <strong className="expiry-timer-readout">{info.compact}</strong>
      </div>
      <div className="expiry-bar-track" aria-hidden="true">
        <div
          className="expiry-bar-fill"
          style={{ width: `${info.progress}%` }}
        />
      </div>
    </div>
  );
}
