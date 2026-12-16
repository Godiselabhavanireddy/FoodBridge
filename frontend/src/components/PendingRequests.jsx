import { useMemo, useState } from 'react';
import { buildDirectionsUrl, formatRelativeTime } from '../utils/foodMedia';
import ExpiryCountdown from './ExpiryCountdown';
import './PendingRequests.css';

export default function PendingRequests({
  requests = [],
  loading = false,
  error = '',
  actionLoadingId = null,
  onRefresh = () => {},
  onApprove = () => {},
  onReject = () => {},
  onComplete = () => {},
}) {
  const [filter, setFilter] = useState('ALL');

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === 'PENDING').length,
      approved: requests.filter((r) => r.status === 'APPROVED').length,
      completed: requests.filter((r) => r.status === 'COMPLETED').length,
      rejected: requests.filter((r) => r.status === 'REJECTED').length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filter === 'ALL') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  return (
    <section className="requests-page">
      <div className="requests-heading">
        <div>
          <span className="requests-eyebrow">FOODBRIDGE / DONOR REQUESTS</span>
          <h1>Receiver &amp; NGO Requests</h1>
          <p>
            Review incoming food requests, check expiry urgency, and approve safe pickups.
          </p>
        </div>

        <button
          type="button"
          className="requests-refresh"
          onClick={onRefresh}
          disabled={loading}
        >
          <i className={`bi ${loading ? 'bi-arrow-repeat' : 'bi-arrow-clockwise'}`} />{' '}
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      <div className="request-summary-grid">
        <button
          type="button"
          className={`request-summary-card blue ${filter === 'ALL' ? 'is-active' : ''}`}
          onClick={() => setFilter('ALL')}
        >
          <span>Total requests</span>
          <strong>{counts.all}</strong>
        </button>

        <button
          type="button"
          className={`request-summary-card orange ${filter === 'PENDING' ? 'is-active' : ''}`}
          onClick={() => setFilter('PENDING')}
        >
          <span>Pending review</span>
          <strong>{counts.pending}</strong>
        </button>

        <button
          type="button"
          className={`request-summary-card green ${filter === 'APPROVED' ? 'is-active' : ''}`}
          onClick={() => setFilter('APPROVED')}
        >
          <span>Approved pickups</span>
          <strong>{counts.approved}</strong>
        </button>

        <button
          type="button"
          className={`request-summary-card purple ${filter === 'COMPLETED' ? 'is-active' : ''}`}
          onClick={() => setFilter('COMPLETED')}
        >
          <span>Completed handovers</span>
          <strong>{counts.completed}</strong>
        </button>
      </div>

      <div className="requests-panel">
        <div className="requests-panel-heading">
          <div>
            <h2>Incoming Requests Queue</h2>
            <p>
              Approving a request automatically deducts quantity and notifies the receiver.
            </p>
          </div>
          <span className="requests-pending-count">
            {counts.pending} Pending
          </span>
        </div>

        {error && (
          <div className="requests-error" role="alert">
            <i className="bi bi-exclamation-triangle-fill" /> {error}
          </div>
        )}

        {loading ? (
          <div className="requests-empty">Loading receiver requests...</div>
        ) : filteredRequests.length === 0 ? (
          <div className="requests-empty">
            <div className="requests-empty-icon">
              <i className="bi bi-inbox" />
            </div>
            <h3>No {filter === 'ALL' ? '' : filter.toLowerCase() + ' '}requests found</h3>
            <p>
              Incoming requests from receivers and NGOs for your surplus food will appear here.
            </p>
          </div>
        ) : (
          <div className="requests-table-wrap">
            <table className="requests-table">
              <thead>
                <tr>
                  <th>Food Item</th>
                  <th>Requester</th>
                  <th>Quantity</th>
                  <th>Expiry Countdown</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map((request) => {
                  const isBusy = actionLoadingId === request.id;
                  return (
                    <tr key={request.id}>
                      <td>
                        <strong>{request.foodName || 'Food donation'}</strong>
                        <span className="request-subtext">
                          {request.category || 'Food'}
                          {request.requestedAt ? ` · ${formatRelativeTime(request.requestedAt)}` : ''}
                        </span>
                        {request.message && (
                          <span className="request-note">“{request.message}”</span>
                        )}
                      </td>

                      <td>
                        <strong>{request.receiverName || 'Receiver'}</strong>
                        <span className="request-subtext">
                          {request.receiverRole || 'RECEIVER'}
                          {request.receiverPhone ? ` · ${request.receiverPhone}` : ''}
                        </span>
                      </td>

                      <td>
                        <strong>
                          {request.requestedQuantity ?? '—'} {request.unit || ''}
                        </strong>
                        {request.pickupAddress && (
                          <a
                            href={buildDirectionsUrl(request)}
                            target="_blank"
                            rel="noreferrer"
                            className="request-loc-link"
                          >
                            <i className="bi bi-geo-alt-fill" />{' '}
                            {request.locality || request.city || 'Pickup Map'}
                          </a>
                        )}
                      </td>

                      <td>
                        <ExpiryCountdown expiryAt={request.expiryAt} compact />
                      </td>

                      <td>
                        <span
                          className={`request-status ${String(
                            request.status || 'PENDING'
                          ).toLowerCase()}`}
                        >
                          {request.status || 'PENDING'}
                        </span>
                      </td>

                      <td>
                        {request.status === 'PENDING' ? (
                          <div className="request-action-buttons">
                            <button
                              type="button"
                              className="request-approve"
                              disabled={isBusy}
                              onClick={() => onApprove(request.id)}
                            >
                              {isBusy ? '...' : 'Approve'}
                            </button>

                            <button
                              type="button"
                              className="request-reject"
                              disabled={isBusy}
                              onClick={() => onReject(request.id)}
                            >
                              Reject
                            </button>
                          </div>
                        ) : request.status === 'APPROVED' ? (
                          <button
                            type="button"
                            className="request-complete"
                            disabled={isBusy}
                            onClick={() => onComplete(request.id)}
                          >
                            <i className="bi bi-check2-circle" /> Confirm Handover
                          </button>
                        ) : (
                          <span className="request-subtext">No action required</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
