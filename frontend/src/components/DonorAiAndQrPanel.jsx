import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiJson } from '../services/api';
import { QrScannerPanel, QrTokenCard } from './QrCodeModal';
import './DonorAiAndQrPanel.css';

export function DonorAiInsights({ donations = [] }) {
  const [prediction, setPrediction] = useState(null);
  const [selectedDonationId, setSelectedDonationId] = useState('');
  const [ngoMatches, setNgoMatches] = useState([]);
  const [loadingPred, setLoadingPred] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(false);

  const activeDonations = useMemo(
    () => donations.filter((d) => d.status === 'AVAILABLE'),
    [donations]
  );

  const loadPrediction = useCallback(async () => {
    setLoadingPred(true);
    try {
      const data = await apiJson('/api/ai/surplus-prediction');
      setPrediction(data);
    } catch {
      setPrediction(null);
    } finally {
      setLoadingPred(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      loadPrediction();
    }, 0);
    return () => clearTimeout(id);
  }, [loadPrediction, donations.length]);

  const targetDonationId = selectedDonationId || activeDonations[0]?.id || '';

  useEffect(() => {
    let active = true;
    const id = setTimeout(async () => {
      if (!targetDonationId) {
        if (active) setNgoMatches([]);
        return;
      }
      if (active) setLoadingMatches(true);
      try {
        const list = await apiJson(`/api/ai/match-ngos/${targetDonationId}`);
        if (active) setNgoMatches(Array.isArray(list) ? list : []);
      } catch {
        if (active) setNgoMatches([]);
      } finally {
        if (active) setLoadingMatches(false);
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [targetDonationId]);

  const isHistorical = prediction?.dataSource === 'HISTORICAL_DATA';

  return (
    <div className="donor-ai-stack">
      <div className="panel donor-ai-card">
        <div className="donor-ai-head">
          <div>
            <span className="eyebrow">AI SURPLUS PREDICTION</span>
            <h2>Weekly Surplus &amp; Category Forecast</h2>
            <p>
              Statistical prediction computed from your donation history ({prediction?.sampleSize ?? 0} records).
            </p>
          </div>
          <span className={`donor-ai-source ${isHistorical ? 'is-real' : 'is-base'}`}>
            <i className={`bi ${isHistorical ? 'bi-database-check' : 'bi-sliders'}`} />
            {isHistorical ? 'Actual Historical Data' : 'Baseline Sample Estimate (< 3 donations)'}
          </span>
        </div>

        {loadingPred ? (
          <p className="muted">Computing surplus forecast...</p>
        ) : prediction ? (
          <>
            <div className="donor-ai-kpis">
              <div className="donor-ai-kpi">
                <span>Predicted Weekly Surplus</span>
                <strong>{prediction.predictedWeeklySurplusKg} kg / units</strong>
              </div>
              <div className="donor-ai-kpi">
                <span>Average Per Donation</span>
                <strong>{prediction.averageDonationUnits} units</strong>
              </div>
              <div className="donor-ai-kpi">
                <span>Peak Surplus Window</span>
                <strong>{prediction.peakSurplusWindow}</strong>
              </div>
            </div>

            <div className="donor-ai-cats">
              {(prediction.categoryForecast || []).map((item) => (
                <div key={item.category} className="donor-ai-cat-chip">
                  <div>
                    <strong>{item.category}</strong>
                    <small>{item.confidence}</small>
                  </div>
                  <span>{item.predictedQty} units</span>
                </div>
              ))}
            </div>

            <div className="donor-ai-disclaimer">
              <i className="bi bi-shield-exclamation" />
              <span>{prediction.safetyDisclaimer}</span>
            </div>
          </>
        ) : (
          <p className="muted">Surplus prediction unavailable right now.</p>
        )}
      </div>

      <div className="panel donor-ai-card">
        <div className="donor-ai-head">
          <div>
            <span className="eyebrow">SMART NGO MATCHING</span>
            <h2>Top Nearby NGOs for Active Donations</h2>
            <p>Ranked by Haversine distance, volunteer capacity, verification, and deadline urgency.</p>
          </div>
          {activeDonations.length > 0 && (
            <select
              className="donor-ai-select"
              value={selectedDonationId || activeDonations[0]?.id || ''}
              onChange={(e) => setSelectedDonationId(e.target.value)}
            >
              {activeDonations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.foodName} ({d.quantity} {d.unit})
                </option>
              ))}
            </select>
          )}
        </div>

        {activeDonations.length === 0 ? (
          <p className="muted">Publish an active food donation to see AI-ranked NGO matches.</p>
        ) : loadingMatches ? (
          <p className="muted">Matching nearby NGOs...</p>
        ) : ngoMatches.length === 0 ? (
          <p className="muted">No registered NGOs found yet.</p>
        ) : (
          <div className="donor-match-list">
            {ngoMatches.slice(0, 5).map((m, idx) => (
              <div key={m.ngoId} className="donor-match-row">
                <div className="donor-match-rank">#{idx + 1}</div>
                <div className="donor-match-info">
                  <strong>
                    {m.ngoName}{' '}
                    {m.verified && (
                      <span className="donor-verified-pill">
                        <i className="bi bi-patch-check-fill" /> Verified
                      </span>
                    )}
                  </strong>
                  <small>
                    {m.locality || m.city || 'Area'} ·{' '}
                    {m.distanceKm != null ? `${m.distanceKm} km away` : 'Same hub'} ·{' '}
                    Capacity: {m.volunteerCapacity} volunteers
                  </small>
                </div>
                <div className="donor-match-score">
                  <strong>{m.matchScore}%</strong>
                  <small>Match</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function DonorQrHub({
  donations = [],
  requests = [],
  allocations = [],
  onRefresh,
}) {
  const [qrHistory, setQrHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState(null);
  const [msg, setMsg] = useState('');

  const loadQrHistory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiJson('/api/qr/donor-history');
      setQrHistory(Array.isArray(data) ? data : []);
    } catch {
      setQrHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      loadQrHistory();
    }, 0);
    return () => clearTimeout(id);
  }, [loadQrHistory, donations.length, requests.length, allocations.length]);

  const handleGenerateQr = async ({ donationId, requestId, allocationId }) => {
    setGeneratingId(requestId || allocationId || donationId);
    setMsg('');
    try {
      const qr = await apiJson('/api/qr/generate', {
        method: 'POST',
        body: JSON.stringify({
          donationId,
          requestId: requestId || null,
          allocationId: allocationId || null,
          stage: 'PICKUP',
        }),
      });
      setMsg(`Pickup QR ready: ${qr.token}`);
      await loadQrHistory();
      onRefresh?.();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setGeneratingId(null);
    }
  };

  const confirmedRequests = requests.filter((r) =>
    ['APPROVED', 'COLLECTED', 'DISTRIBUTED', 'COMPLETED'].includes(r.status)
  );

  return (
    <div className="donor-qr-stack">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>Confirmed Pickups &amp; NGO Allocations (QR Passes)</h2>
            <p>Show the secure PICKUP QR code to the NGO or receiver team at handover.</p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              loadQrHistory();
              onRefresh?.();
            }}
          >
            ↻ Refresh QR Passes
          </button>
        </div>

        {msg && <div className="notice">{msg}</div>}

        {allocations.length === 0 && confirmedRequests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <i className="bi bi-qr-code" />
            </div>
            <strong>No confirmed donations yet</strong>
            <p>Once an NGO accepts your food or you approve a request, a unique Pickup QR pass is generated here.</p>
          </div>
        ) : (
          <div className="donor-qr-grid">
            {allocations.map((a) => (
              <div key={`alloc-${a.id}`} className="donor-qr-box">
                <div className="donor-qr-box-head">
                  <div>
                    <span className="donor-qr-tag ngo">NGO ALLOCATION</span>
                    <h3>{a.foodName}</h3>
                    <small>
                      {a.ngoName} · {a.allocatedQuantity} {a.unit} · Status: <strong>{a.distributionStatus}</strong>
                    </small>
                  </div>
                </div>
                {a.pickupQrToken ? (
                  <QrTokenCard
                    title="Donor Pickup QR"
                    qr={{
                      token: a.pickupQrToken,
                      stage: 'PICKUP',
                      status: a.pickupQrStatus,
                      foodName: a.foodName,
                      expiresAt: a.expiryAt,
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={generatingId === a.id}
                    onClick={() =>
                      handleGenerateQr({ donationId: a.donationId, allocationId: a.id })
                    }
                  >
                    Generate Pickup QR
                  </button>
                )}
              </div>
            ))}

            {confirmedRequests.map((r) => (
              <div key={`req-${r.id}`} className="donor-qr-box">
                <div className="donor-qr-box-head">
                  <div>
                    <span className="donor-qr-tag req">{r.receiverRole || 'RECEIVER'} REQUEST</span>
                    <h3>{r.foodName}</h3>
                    <small>
                      {r.receiverName} · {r.requestedQuantity} {r.unit} · Status: <strong>{r.status}</strong>
                    </small>
                  </div>
                </div>
                {r.pickupQrToken ? (
                  <QrTokenCard
                    title="Approved Pickup QR"
                    qr={{
                      token: r.pickupQrToken,
                      stage: 'PICKUP',
                      status: r.pickupQrStatus,
                      foodName: r.foodName,
                      expiresAt: r.expiryAt,
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="primary-button"
                    disabled={generatingId === r.id}
                    onClick={() =>
                      handleGenerateQr({ donationId: r.donationId, requestId: r.id })
                    }
                  >
                    {generatingId === r.id ? 'Generating...' : 'Generate Pickup QR'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <QrScannerPanel
        title="Verify Pickup QR Code (Optional Donor Confirmation)"
        onVerified={() => {
          loadQrHistory();
          onRefresh?.();
        }}
      />

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h2>QR Verification Audit History</h2>
            <p>Complete timestamped log of generated and verified QR codes for your donations.</p>
          </div>
        </div>
        {loading ? (
          <p className="muted">Loading verification history...</p>
        ) : qrHistory.length === 0 ? (
          <p className="muted">No QR codes generated yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="donation-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Food Item</th>
                  <th>Stage</th>
                  <th>Status</th>
                  <th>Verified By</th>
                  <th>Verified At</th>
                </tr>
              </thead>
              <tbody>
                {qrHistory.map((q) => (
                  <tr key={q.id}>
                    <td><code>{q.token}</code></td>
                    <td>{q.foodName}</td>
                    <td>{q.stage}</td>
                    <td>
                      <span className={`fb-qr-status ${String(q.status || '').toLowerCase()}`}>
                        {q.status}
                      </span>
                    </td>
                    <td>{q.verifiedByName ? `${q.verifiedByName} (${q.verifiedByRole})` : '—'}</td>
                    <td>{q.verifiedAt ? new Date(q.verifiedAt).toLocaleString() : 'Pending scan'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
