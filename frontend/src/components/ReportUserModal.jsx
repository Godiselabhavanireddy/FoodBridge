import { useState } from 'react';
import { apiJson } from '../services/api';
import './ReportUserModal.css';

export default function ReportUserModal({ target, onClose, onSubmitted }) {
  const [reason, setReason] = useState('');
  const [preset, setPreset] = useState('Food quality or safety concern');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!target || !target.userId) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const finalReason = reason.trim() ? `${preset}: ${reason.trim()}` : preset;
    setSubmitting(true);
    setError('');
    try {
      await apiJson('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          reportedUserId: target.userId,
          reason: finalReason,
        }),
      });
      onSubmitted?.(target);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fb-report-backdrop" role="dialog" aria-modal="true" aria-label="Report account">
      <div className="fb-report-modal">
        <div className="fb-report-head">
          <div>
            <span className="fb-report-eyebrow">TRUST &amp; SAFETY</span>
            <h3>Report {target.name || 'Account'}</h3>
          </div>
          <button type="button" className="fb-report-close" onClick={onClose} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="fb-report-form">
          <p className="fb-report-sub">
            Flag suspicious activity, misleading food details, or unfulfilled pickups for Admin review.
          </p>

          <label>Issue Category</label>
          <select value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="Food quality or safety concern">Food quality or safety concern</option>
            <option value="Incorrect pickup location or no-show">Incorrect pickup location or no-show</option>
            <option value="Misleading quantity or expiry details">Misleading quantity or expiry details</option>
            <option value="Spam or suspicious account behavior">Spam or suspicious account behavior</option>
          </select>

          <label>Additional Details (optional)</label>
          <textarea
            rows="3"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Share specific details for our moderation team..."
          />

          {error && <div className="fb-report-error" role="alert">{error}</div>}

          <div className="fb-report-actions">
            <button type="button" className="fb-report-cancel" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="fb-report-submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
