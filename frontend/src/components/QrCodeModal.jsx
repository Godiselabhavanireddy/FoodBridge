import { useEffect, useId, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import './QrCodeModal.css';

export function QrTokenCard({ qr, title = 'Collection QR Pass' }) {
  if (!qr || !qr.token) return null;

  return (
    <div className={`fb-qr-card status-${String(qr.status || 'ACTIVE').toLowerCase()}`}>
      <div className="fb-qr-visual">
        <QRCodeSVG
          value={qr.token}
          size={132}
          bgColor="#ffffff"
          fgColor="#153e2e"
          level="M"
        />
      </div>
      <div className="fb-qr-details">
        <div className="fb-qr-badges">
          <span className="fb-qr-stage">{qr.stage || 'PICKUP'}</span>
          <span className={`fb-qr-status ${String(qr.status || 'ACTIVE').toLowerCase()}`}>
            {qr.status || 'ACTIVE'}
          </span>
        </div>
        <h4>{title}</h4>
        <code className="fb-qr-token">{qr.token}</code>
        {qr.foodName && (
          <p className="fb-qr-meta">
            <strong>{qr.foodName}</strong>
            {qr.expiresAt ? ` · Valid until ${new Date(qr.expiresAt).toLocaleString()}` : ''}
          </p>
        )}
        {qr.verifiedAt && (
          <p className="fb-qr-verified">
            <i className="bi bi-patch-check-fill" /> Verified by {qr.verifiedByName || 'Authorized User'} ({qr.verifiedByRole}) at{' '}
            {new Date(qr.verifiedAt).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}

export function QrScannerPanel({ onVerified, title = 'Scan & Verify Collection QR' }) {
  const [manualToken, setManualToken] = useState('');
  const [notes, setNotes] = useState('');
  const [scanning, setScanning] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const scannerRef = useRef(null);
  const reactId = useId().replace(/:/g, '');
  const readerId = `fb-qr-camera-reader-${reactId}`;

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore stop errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => {
          try {
            scannerRef.current?.clear();
          } catch {
            // Ignore cleanup errors
          }
          scannerRef.current = null;
        });
      }
    };
  }, []);

  const verifyToken = async (tokenValue) => {
    const cleaned = String(tokenValue || '').trim();
    if (!cleaned) {
      setErrorMsg('Please enter or scan a QR token.');
      return;
    }

    setVerifying(true);
    setErrorMsg('');
    setResultMsg('');

    try {
      const token = localStorage.getItem('foodbridgeToken');
      const res = await fetch('/api/qr/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          token: cleaned,
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || 'QR verification failed');
      }
      setResultMsg(data.message || `Verified ${data.token} successfully!`);
      setManualToken('');
      setNotes('');
      onVerified?.(data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const startCamera = async () => {
    setErrorMsg('');
    setResultMsg('');
    setScanning(true);
    try {
      const html5QrCode = new Html5Qrcode(readerId);
      scannerRef.current = html5QrCode;
      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await stopCamera();
          setManualToken(decodedText);
          await verifyToken(decodedText);
        },
        () => {}
      );
    } catch {
      scannerRef.current = null;
      setScanning(false);
      setErrorMsg('Camera unavailable or permission denied. Enter the QR token manually below.');
    }
  };

  return (
    <div className="fb-qr-scanner-panel">
      <div className="fb-qr-scanner-head">
        <div>
          <h3><i className="bi bi-qr-code-scan" /> {title}</h3>
          <p>Validate secure single-use FoodBridge QR tokens against the backend.</p>
        </div>
        {!scanning ? (
          <button type="button" className="fb-qr-cam-btn" onClick={startCamera}>
            <i className="bi bi-camera-fill" /> Start Camera Scan
          </button>
        ) : (
          <button type="button" className="fb-qr-stop-btn" onClick={stopCamera}>
            <i className="bi bi-stop-circle-fill" /> Stop Camera
          </button>
        )}
      </div>

      <div
        id={readerId}
        className="fb-qr-reader-box"
        style={{ display: scanning ? 'block' : 'none' }}
      />

      <div className="fb-qr-manual-form">
        <div className="fb-qr-input-group">
          <label>QR Token Code</label>
          <input
            type="text"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="e.g. FB-9A4B2C1D..."
          />
        </div>
        <div className="fb-qr-input-group">
          <label>Verification Note (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Seal intact, temperature checked"
          />
        </div>
        <button
          type="button"
          className="fb-qr-verify-btn"
          disabled={verifying}
          onClick={() => verifyToken(manualToken)}
        >
          {verifying ? 'Validating...' : 'Verify QR Token ✓'}
        </button>
      </div>

      {resultMsg && (
        <div className="fb-qr-alert success" role="status">
          <i className="bi bi-check-circle-fill" /> {resultMsg}
        </div>
      )}
      {errorMsg && (
        <div className="fb-qr-alert error" role="alert">
          <i className="bi bi-exclamation-octagon-fill" /> {errorMsg}
        </div>
      )}
    </div>
  );
}
