import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import AdminDashboard from './components/AdminDashboard';
import AvailableFoodBoard from './components/AvailableFoodBoard';
import { DonorAiInsights, DonorQrHub } from './components/DonorAiAndQrPanel';
import NgoDashboard from './components/NgoDashboard';
import ReceiverDashboard from './components/ReceiverDashboard';
import DonorOverview from './components/DonorOverview';
import PendingRequests from './components/PendingRequests';
import VolunteerDashboard from './components/VolunteerDashboard';
import ExpiryCountdown from './components/ExpiryCountdown';
import LocationPicker from './components/LocationPicker';
import NotificationCenter, { ToastStack } from './components/NotificationCenter';
import ProfileSettingsPanel from './components/ProfileSettingsPanel';
import TopbarProfileMenu from './components/TopbarProfileMenu';
import { apiJson, uploadFoodImage } from './services/api';
import { connectFoodBridgeSocket } from './utils/realtimeSocket';
import {
  buildDirectionsUrl,
  formatRelativeTime,
  getFoodImage,
} from './utils/foodMedia';

import './App.css';
import './components/DonorOverview.css';

const API = '';

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createInitialDonation() {
  const now = new Date();
  const sixHoursLater = new Date(now.getTime() + 6 * 3600 * 1000);
  return {
    foodName: '',
    category: 'Cooked Food',
    quantity: '',
    unit: 'kg',
    preparedAt: toLocalDateTimeInput(now),
    expiryAt: toLocalDateTimeInput(sixHoursLater),
    pickupAddress: '',
    city: 'Bengaluru',
    locality: 'Indiranagar',
    latitude: 12.9784,
    longitude: 77.6408,
    imageUrl: '',
    description: '',
  };
}

function App() {
  // ---------------- AUTHENTICATION ----------------
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('foodbridgeUser');
      const savedToken = localStorage.getItem('foodbridgeToken');
      if (!savedUser || !savedToken) return null;
      return JSON.parse(savedUser);
    } catch {
      return null;
    }
  });

  const [page, setPage] = useState('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');

  const [authForm, setAuthForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'DONOR',
    organizationName: '',
    registrationNumber: '',
    volunteerCapacity: 5,
    city: '',
  });

  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // ---------------- NOTIFICATIONS, WEBSOCKET & TOASTS ----------------
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [liveSignal, setLiveSignal] = useState(0);
  const seenExpiringRef = useRef(new Set());
  const seenNotifIdsRef = useRef(new Set());

  const handleUserUpdate = useCallback((updated) => {
    if (!updated) return;
    setUser((prev) => {
      const merged = {
        ...(prev || {}),
        ...updated,
        id: updated.userId ?? updated.id ?? prev?.id,
      };
      localStorage.setItem('foodbridgeUser', JSON.stringify(merged));
      return merged;
    });
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);

      if (
        user?.pushEnabled !== false &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        toast.title
      ) {
        try {
          new Notification(toast.title, { body: toast.message });
        } catch {
          // Ignore notification constructor errors
        }
      }

      setTimeout(() => {
        dismissToast(id);
      }, 6000);
    },
    [dismissToast, user?.pushEnabled]
  );

  const loadNotifications = useCallback(async () => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;

    setNotifLoading(true);
    try {
      const res = await fetch(`${API}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data)) return;

      // Surface brand-new unread notifications as floating toasts after initial load
      if (seenNotifIdsRef.current.size > 0) {
        data
          .filter((n) => !n.read && !seenNotifIdsRef.current.has(n.id))
          .slice(0, 2)
          .forEach((n) => {
            showToast({ title: n.title, message: n.message, type: n.type });
          });
      }
      data.forEach((n) => seenNotifIdsRef.current.add(n.id));

      setNotifications(data);
    } catch {
      // Ignore transient polling failures
    } finally {
      setNotifLoading(false);
    }
  }, [showToast]);

  const markNotificationRead = useCallback(async (id) => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    try {
      await fetch(`${API}/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await fetch(`${API}/api/notifications/read-all`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore
    }
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    apiJson('/api/user/profile')
      .then((profile) => {
        if (active && profile) handleUserUpdate(profile);
      })
      .catch(() => {});

    const initTimer = setTimeout(() => {
      loadNotifications();
    }, 0);
    const interval = setInterval(loadNotifications, 30000);

    const disconnectSocket = connectFoodBridgeSocket({
      userId: user.id,
      onStatusChange: (connected) => {
        if (active) setWsConnected(connected);
      },
      onNotification: (incoming) => {
        if (!active || !incoming) return;
        setNotifications((prev) => {
          if (incoming.id && prev.some((item) => item.id === incoming.id)) {
            return prev;
          }
          return [incoming, ...prev];
        });
        if (incoming.id) seenNotifIdsRef.current.add(incoming.id);
        showToast({
          title: incoming.title,
          message: incoming.message,
          type: incoming.type,
        });
        setLiveSignal((s) => s + 1);
      },
      onAvailabilityChange: () => {
        if (active) setLiveSignal((s) => s + 1);
      },
    });

    return () => {
      active = false;
      clearTimeout(initTimer);
      clearInterval(interval);
      disconnectSocket();
      setWsConnected(false);
    };
  }, [user?.id, loadNotifications, handleUserUpdate, showToast]);

  // ---------------- DONATION & REQUEST STATE (DONOR) ----------------
  const [donations, setDonations] = useState([]);
  const [donorAllocations, setDonorAllocations] = useState([]);
  const [donationForm, setDonationForm] = useState(createInitialDonation);
  const [donationMessage, setDonationMessage] = useState('');
  const [donationLoading, setDonationLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [loadingDonations, setLoadingDonations] = useState(false);

  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const navItems = [
    { id: 'overview', icon: 'bi-grid-1x2-fill', label: 'Dashboard' },
    { id: 'add-donation', icon: 'bi-plus-circle-fill', label: 'Add Surplus Food' },
    { id: 'my-donations', icon: 'bi-box-seam-fill', label: 'My Donations' },
    { id: 'requests', icon: 'bi-inbox-fill', label: 'Requests' },
    { id: 'redistribution', icon: 'bi-arrow-left-right', label: 'Redistribution' },
    { id: 'qr-hub', icon: 'bi-qr-code', label: 'QR & Verification' },
    { id: 'ai-insights', icon: 'bi-cpu-fill', label: 'AI Surplus & NGOs' },
    { id: 'available-feed', icon: 'bi-basket2-fill', label: 'Live Food Feed' },
    { id: 'impact', icon: 'bi-graph-up-arrow', label: 'Impact Reports' },
    { id: 'profile', icon: 'bi-person-gear', label: 'Profile & Settings' },
  ];

  const loadDonations = useCallback(async () => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) {
      setDonations([]);
      return;
    }

    setLoadingDonations(true);
    setDonationMessage('');
    try {
      const response = await fetch(`${API}/api/donations/my-donations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || `Unable to load donations (${response.status}).`
        );
      }
      if (!Array.isArray(data)) {
        throw new Error('Invalid donation response from backend.');
      }
      setDonations(data);
    } catch (error) {
      setDonationMessage(error.message || 'Unable to load donations.');
    } finally {
      setLoadingDonations(false);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;

    setLoadingRequests(true);
    setRequestMessage('');
    try {
      const response = await fetch(`${API}/api/food-requests/donor-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || `Unable to load requests (${response.status}).`
        );
      }
      setRequests(Array.isArray(data) ? data : []);
    } catch (error) {
      setRequestMessage(error.message || 'Unable to load receiver requests.');
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  const loadDonorAllocations = useCallback(async () => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;
    try {
      const data = await apiJson('/api/donations/my-allocations');
      setDonorAllocations(Array.isArray(data) ? data : []);
    } catch {
      setDonorAllocations([]);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'DONOR') {
      const id = setTimeout(() => {
        loadDonations();
        loadRequests();
        loadDonorAllocations();
      }, 0);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [user?.role, loadDonations, loadRequests, loadDonorAllocations, liveSignal]);

  // Client-side urgent expiry toast monitor (< 60 minutes left)
  useEffect(() => {
    if (!donations.length) return;
    const now = Date.now();
    donations.forEach((d) => {
      if (d.status !== 'AVAILABLE' || !d.expiryAt) return;
      const minsLeft = (new Date(d.expiryAt).getTime() - now) / 60000;
      if (minsLeft > 0 && minsLeft <= 60 && !seenExpiringRef.current.has(d.id)) {
        seenExpiringRef.current.add(d.id);
        showToast({
          title: `Urgent Expiry: ${d.foodName}`,
          message: `Only ${Math.ceil(minsLeft)} minute(s) left before expiry!`,
          type: 'EXPIRY_WARNING',
        });
      }
    });
  }, [donations, showToast]);

  const handleRequestAction = async (requestId, action) => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;
    setActionLoadingId(requestId);
    setRequestMessage('');

    try {
      const res = await fetch(`${API}/api/food-requests/${requestId}/${action}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || `Unable to ${action} request.`);
      }

      const phoneSuffix = data.receiverPhoneNotified
        ? ` SMS alert sent to ${data.receiverPhoneMasked || 'receiver phone'}.`
        : '';

      const toastMeta = {
        approve: {
          title: 'Request Accepted',
          message: `Quantity updated and receiver notified with pickup address.${phoneSuffix}`,
          type: 'REQUEST_APPROVED',
        },
        reject: {
          title: 'Request Rejected',
          message: `Receiver has been notified.${phoneSuffix}`,
          type: 'REQUEST_REJECTED',
        },
        complete: {
          title: 'Handover Completed!',
          message: 'Surplus food rescue recorded in your impact stats.',
          type: 'PICKUP_COMPLETED',
        },
      }[action];

      if (toastMeta) showToast(toastMeta);
      await Promise.all([loadRequests(), loadDonations(), loadNotifications()]);
    } catch (err) {
      setRequestMessage(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDonationStatusUpdate = async (donationId, action) => {
    const token = localStorage.getItem('foodbridgeToken');
    if (!token) return;
    try {
      const res = await fetch(`${API}/api/donations/${donationId}/${action}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || err.error || 'Unable to update donation status.');
      }
      showToast({
        title: action === 'complete' ? 'Donation Completed' : 'Donation Closed',
        message: 'Listing status updated.',
        type: 'PICKUP_COMPLETED',
      });
      await loadDonations();
    } catch (err) {
      setDonationMessage(err.message);
    }
  };

  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // ---------------- STATISTICS ----------------
  const stats = useMemo(() => {
    const total = donations.length;
    const available = donations.filter(
      (item) =>
        item.status === 'AVAILABLE' &&
        (!item.expiryAt || new Date(item.expiryAt).getTime() > nowTick)
    ).length;
    const completed = donations.filter((item) =>
      ['COMPLETED', 'COLLECTED', 'DISTRIBUTED'].includes(item.status)
    ).length;
    const foodSaved = donations.reduce((sum, item) => {
      const original = Number(item.initialQuantity ?? item.quantity) || 0;
      const remaining = Number(item.quantity) || 0;
      return sum + Math.max(original, remaining);
    }, 0);
    const pendingRequests = requests.filter((r) => r.status === 'PENDING').length;
    const approvedRequests = requests.filter((r) => r.status === 'APPROVED').length;
    const completedRequests = requests.filter((r) => r.status === 'COMPLETED').length;

    return {
      total,
      available,
      completed,
      foodSaved: Number(foodSaved.toFixed(2)),
      estimatedMeals: Math.round(foodSaved * 2.5),
      co2SavedKg: Number((foodSaved * 2.5).toFixed(1)),
      pendingRequests,
      approvedRequests,
      completedRequests,
    };
  }, [donations, requests, nowTick]);

  const categoryBreakdown = useMemo(() => {
    const map = {};
    donations.forEach((d) => {
      const cat = d.category || 'OTHER';
      map[cat] = (map[cat] || 0) + 1;
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [donations]);

  // ---------------- AUTH HANDLERS ----------------
  const handleAuthChange = (event) => {
    const { name, value } = event.target;
    setAuthForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthMessage('');

    if (authMode === 'register') {
      if (authForm.password !== authForm.confirmPassword) {
        setAuthMessage('Passwords do not match.');
        return;
      }
      if (authForm.password.length < 8) {
        setAuthMessage('Password must contain at least 8 characters.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const endpoint =
        authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        authMode === 'login'
          ? { email: authForm.email, password: authForm.password }
          : {
              fullName: authForm.fullName,
              email: authForm.email,
              phone: authForm.phone,
              password: authForm.password,
              role: authForm.role,
              city: authForm.city || undefined,
              ...(authForm.role === 'NGO'
                ? {
                    organizationName: authForm.organizationName || authForm.fullName,
                    registrationNumber: authForm.registrationNumber || undefined,
                    volunteerCapacity: Number(authForm.volunteerCapacity) || 5,
                  }
                : {}),
            };

      const response = await fetch(`${API}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message || data.error || `Authentication failed (${response.status}).`
        );
      }

      if (authMode === 'register') {
        setAuthMessage('Registration successful! Please sign in.');
        setAuthMode('login');
        setAuthForm((prev) => ({ ...prev, password: '', confirmPassword: '' }));
        return;
      }

      if (!data.token) {
        throw new Error('Login response did not contain an authentication token.');
      }

      const loggedInUser = {
        ...data,
        id: data.userId,
        fullName: data.fullName,
        email: data.email,
        role: data.role,
      };
      delete loggedInUser.token;
      delete loggedInUser.message;

      localStorage.setItem('foodbridgeToken', data.token);
      localStorage.setItem('foodbridgeUser', JSON.stringify(loggedInUser));
      seenNotifIdsRef.current = new Set();
      seenExpiringRef.current = new Set();

      setUser(loggedInUser);
      setPage('overview');
      setAuthMessage('');
    } catch (error) {
      setAuthMessage(error.message || 'Unable to connect to the server.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = useCallback(() => {
    localStorage.removeItem('foodbridgeToken');
    localStorage.removeItem('foodbridgeUser');
    seenNotifIdsRef.current = new Set();
    seenExpiringRef.current = new Set();
    setUser(null);
    setDonations([]);
    setDonorAllocations([]);
    setRequests([]);
    setNotifications([]);
    setToasts([]);
    setDonationForm(createInitialDonation());
    setPage('overview');
    setAuthMode('login');
  }, []);

  useEffect(() => {
    const onAuthExpired = () => {
      handleLogout();
      setAuthMessage('Your session expired. Please sign in again.');
    };
    window.addEventListener('foodbridge:auth-expired', onAuthExpired);
    return () => window.removeEventListener('foodbridge:auth-expired', onAuthExpired);
  }, [handleLogout]);

  // ---------------- DONATION FORM HANDLERS ----------------
  const handleDonationChange = (event) => {
    const { name, value } = event.target;
    setDonationForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFoodImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageUploading(true);
    setDonationMessage('');
    try {
      const res = await uploadFoodImage(file);
      setDonationForm((prev) => ({ ...prev, imageUrl: res.imageUrl || '' }));
      showToast({
        title: 'Image Uploaded',
        message: 'Food photo attached to your donation listing.',
        type: 'DONATION_POSTED',
      });
    } catch (err) {
      setDonationMessage(err.message || 'Unable to upload food image.');
    } finally {
      setImageUploading(false);
    }
  };

  const applyExpiryPreset = (hoursFromNow) => {
    const base = donationForm.preparedAt
      ? new Date(donationForm.preparedAt)
      : new Date();
    const currentNow = new Date().getTime();
    const target = new Date(
      Math.max(currentNow, base.getTime()) + hoursFromNow * 3600 * 1000
    );
    setDonationForm((prev) => ({
      ...prev,
      expiryAt: toLocalDateTimeInput(target),
    }));
  };

  const handleDonationSubmit = async (event) => {
    event.preventDefault();
    setDonationMessage('');

    if (
      !donationForm.foodName.trim() ||
      !donationForm.pickupAddress.trim() ||
      !donationForm.quantity
    ) {
      setDonationMessage('Please complete all required fields.');
      return;
    }

    if (
      Number(donationForm.quantity) <= 0 ||
      !Number.isFinite(Number(donationForm.quantity))
    ) {
      setDonationMessage('Please enter a valid donation quantity.');
      return;
    }

    if (
      !donationForm.preparedAt ||
      !donationForm.expiryAt ||
      new Date(donationForm.expiryAt) <= new Date(donationForm.preparedAt)
    ) {
      setDonationMessage('Expiry time must be after preparation time.');
      return;
    }

    if (new Date(donationForm.expiryAt) <= new Date()) {
      setDonationMessage('Expiry time must be in the future.');
      return;
    }

    setDonationLoading(true);
    try {
      const token = localStorage.getItem('foodbridgeToken');
      if (!token) {
        throw new Error('Your session has expired. Please log in again.');
      }

      const response = await fetch(`${API}/api/donations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...donationForm,
          quantity: Number(donationForm.quantity),
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message || data.error || `Donation submission failed (${response.status}).`
        );
      }

      showToast({
        title: 'Surplus Food Published!',
        message: `${donationForm.foodName} is now live with expiry countdown & GPS pin.`,
        type: 'DONATION_POSTED',
      });

      setDonationForm(createInitialDonation());
      await Promise.all([loadDonations(), loadNotifications()]);
      setPage('my-donations');
    } catch (error) {
      setDonationMessage(error.message || 'Unable to submit donation.');
    } finally {
      setDonationLoading(false);
    }
  };

  // ---------------- AUTH PAGE ----------------
  if (!user) {
    return (
      <div className="auth-page">
        <div className="auth-layout">
          {/* LEFT BRANDING & REAL EDITORIAL PHOTO */}
          <section className="auth-visual">
            <div className="auth-visual-brand">
              <div className="brand-mark">F</div>
              <span>FoodBridge</span>
            </div>

            <div className="auth-visual-content">
              <div className="auth-kicker">
                <span className="auth-kicker-dot" />
                SMART SURPLUS FOOD REDISTRIBUTION
              </div>

              <h1>
                Rescue food.
                <br />
                <span>Nourish lives.</span>
              </h1>

              <p>
                Connect restaurants, kitchens, and households with nearby NGOs,
                volunteers, and receivers using live expiry countdowns and GPS pickup matching.
              </p>

              <div className="auth-hero-card">
                <img
                  src="/images/hero-community.jpg"
                  alt="Volunteers packing fresh surplus food at a community table"
                  className="auth-hero-img"
                />
                <div className="auth-hero-overlay">
                  <div className="auth-feature-pills">
                    <span>
                      <i className="bi bi-stopwatch-fill" /> Live Expiry Countdowns
                    </span>
                    <span>
                      <i className="bi bi-geo-alt-fill" /> Geo-Radius Radar
                    </span>
                    <span>
                      <i className="bi bi-bell-fill" /> Instant Pickup Alerts
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="auth-visual-footer">
              <span>Zero Food Waste Network</span>
              <span>© FoodBridge 2026</span>
            </div>
          </section>

          {/* RIGHT LOGIN / REGISTRATION FORM */}
          <section className="auth-form-panel">
            <div className="auth-form-top">
              <div className="auth-mobile-brand">
                <div className="auth-mobile-logo">F</div>
                <span>FoodBridge</span>
              </div>

              <div className="auth-secure-label">
                <span /> SECURE ACCESS
              </div>
            </div>

            <div className="auth-form-content">
              <div className="auth-form-heading">
                <div className="eyebrow">FOODBRIDGE COMMUNITY</div>
                <h1>
                  {authMode === 'login' ? 'Welcome back' : 'Create your account'}
                </h1>
                <p className="muted">
                  {authMode === 'login'
                    ? 'Sign in to coordinate surplus food rescues.'
                    : 'Join FoodBridge as a Donor, Receiver, NGO, or Volunteer.'}
                </p>
              </div>

              <form onSubmit={handleAuthSubmit} className="auth-form">
                {authMode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="fullName">Full name / Organization</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-icon">
                        <i className="bi bi-person" />
                      </span>
                      <input
                        id="fullName"
                        name="fullName"
                        type="text"
                        value={authForm.fullName}
                        onChange={handleAuthChange}
                        required
                        placeholder="Enter your name or organization"
                        autoComplete="name"
                      />
                    </div>
                  </div>
                )}

                {authMode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="phone">Phone number</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-icon">
                        <i className="bi bi-telephone" />
                      </span>
                      <input
                        id="phone"
                        type="tel"
                        name="phone"
                        value={authForm.phone}
                        onChange={handleAuthChange}
                        required
                        placeholder="Enter contact number"
                        autoComplete="tel"
                      />
                    </div>
                  </div>
                )}

                {authMode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="role">Account role</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-icon">
                        <i className="bi bi-award" />
                      </span>
                      <select
                        id="role"
                        name="role"
                        value={authForm.role}
                        onChange={handleAuthChange}
                      >
                        <option value="DONOR">Donor (Restaurant / Event / Home)</option>
                        <option value="RECEIVER">Receiver (Community / Individual)</option>
                        <option value="NGO">NGO / Food Bank</option>
                        <option value="VOLUNTEER">Volunteer (Pickup &amp; Delivery)</option>
                      </select>
                    </div>
                  </div>
                )}

                {authMode === 'register' && authForm.role === 'NGO' && (
                  <>
                    <div className="auth-field">
                      <label htmlFor="organizationName">NGO / Organization Name</label>
                      <div className="auth-input-wrap">
                        <span className="auth-input-icon">
                          <i className="bi bi-building" />
                        </span>
                        <input
                          id="organizationName"
                          name="organizationName"
                          type="text"
                          value={authForm.organizationName}
                          onChange={handleAuthChange}
                          placeholder="e.g. Hope Meals Foundation"
                        />
                      </div>
                    </div>

                    <div className="auth-field">
                      <label htmlFor="registrationNumber">NGO Registration Number</label>
                      <div className="auth-input-wrap">
                        <span className="auth-input-icon">
                          <i className="bi bi-file-earmark-check" />
                        </span>
                        <input
                          id="registrationNumber"
                          name="registrationNumber"
                          type="text"
                          value={authForm.registrationNumber}
                          onChange={handleAuthChange}
                          placeholder="Trust / Society / 80G Reg #"
                        />
                      </div>
                    </div>
                  </>
                )}

                {authMode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="city">City (optional)</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-icon">
                        <i className="bi bi-geo-alt" />
                      </span>
                      <input
                        id="city"
                        name="city"
                        type="text"
                        value={authForm.city}
                        onChange={handleAuthChange}
                        placeholder="e.g. Warangal, Bengaluru, Hyderabad"
                      />
                    </div>
                  </div>
                )}

                <div className="auth-field">
                  <label htmlFor="email">Email address</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon">
                      <i className="bi bi-envelope" />
                    </span>
                    <input
                      id="email"
                      type="email"
                      name="email"
                      value={authForm.email}
                      onChange={handleAuthChange}
                      required
                      placeholder="you@example.com"
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="password">Password</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon">
                      <i className="bi bi-lock" />
                    </span>
                    <input
                      id="password"
                      type="password"
                      name="password"
                      value={authForm.password}
                      onChange={handleAuthChange}
                      required
                      placeholder="Enter your password"
                      autoComplete={
                        authMode === 'login' ? 'current-password' : 'new-password'
                      }
                    />
                  </div>
                </div>

                {authMode === 'register' && (
                  <div className="auth-field">
                    <label htmlFor="confirmPassword">Confirm password</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-icon">
                        <i className="bi bi-shield-lock" />
                      </span>
                      <input
                        id="confirmPassword"
                        type="password"
                        name="confirmPassword"
                        value={authForm.confirmPassword}
                        onChange={handleAuthChange}
                        required
                        placeholder="Confirm your password"
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                )}

                {authMessage && (
                  <div className="auth-notice" role="alert">
                    <i className="bi bi-info-circle-fill" />
                    <div>{authMessage}</div>
                  </div>
                )}

                <button
                  type="submit"
                  className="auth-submit-button"
                  disabled={authLoading}
                >
                  {authLoading
                    ? 'Please wait...'
                    : authMode === 'login'
                    ? 'Sign in to FoodBridge'
                    : 'Create my account'}
                  {!authLoading && <i className="bi bi-arrow-right" />}
                </button>
              </form>

              <p className="auth-switch">
                {authMode === 'login' ? 'New to FoodBridge?' : 'Already have an account?'}
                <button
                  type="button"
                  className="auth-switch-button"
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                    setAuthMessage('');
                  }}
                >
                  {authMode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>

              <div className="auth-bottom-note">
                <i className="bi bi-heart-fill" />
                Together for a hunger-free, zero-waste community.
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ---------------- NGO WORKSPACE ----------------
  if (user.role === 'NGO') {
    return (
      <NgoDashboard
        user={user}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
        notifications={notifications}
        unreadCount={unreadCount}
        notifLoading={notifLoading}
        onRefreshNotifications={loadNotifications}
        onMarkRead={markNotificationRead}
        onMarkAllRead={markAllNotificationsRead}
        toasts={toasts}
        onDismissToast={dismissToast}
        onShowToast={showToast}
        liveSignal={liveSignal}
      />
    );
  }

  // ---------------- RECEIVER WORKSPACE ----------------
  if (user.role === 'RECEIVER') {
    return (
      <ReceiverDashboard
        user={user}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
        notifications={notifications}
        unreadCount={unreadCount}
        notifLoading={notifLoading}
        onRefreshNotifications={loadNotifications}
        onMarkRead={markNotificationRead}
        onMarkAllRead={markAllNotificationsRead}
        toasts={toasts}
        onDismissToast={dismissToast}
        onShowToast={showToast}
        liveSignal={liveSignal}
      />
    );
  }

  // ---------------- VOLUNTEER WORKSPACE ----------------
  if (user.role === 'VOLUNTEER') {
    return (
      <VolunteerDashboard
        user={user}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
        notifications={notifications}
        unreadCount={unreadCount}
        notifLoading={notifLoading}
        onRefreshNotifications={loadNotifications}
        onMarkRead={markNotificationRead}
        onMarkAllRead={markAllNotificationsRead}
        toasts={toasts}
        onDismissToast={dismissToast}
        onShowToast={showToast}
        liveSignal={liveSignal}
      />
    );
  }

  // ---------------- ADMIN WORKSPACE ----------------
  if (user.role === 'ADMIN') {
    return (
      <AdminDashboard
        user={user}
        onLogout={handleLogout}
        onUserUpdate={handleUserUpdate}
        notifications={notifications}
        unreadCount={unreadCount}
        notifLoading={notifLoading}
        onRefreshNotifications={loadNotifications}
        onMarkRead={markNotificationRead}
        onMarkAllRead={markAllNotificationsRead}
        toasts={toasts}
        onDismissToast={dismissToast}
        onShowToast={showToast}
        liveSignal={liveSignal}
      />
    );
  }

  // ---------------- DONOR WORKSPACE ----------------
  return (
    <div className="dashboard-layout">
      {/* MOBILE OVERLAY */}
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR */}
      <aside className={`sidebar ${mobileNavOpen ? 'is-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">F</div>
          <span>FoodBridge</span>
        </div>

        <div className="side-label">WORKSPACE</div>

        <nav className="side-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-link ${page === item.id ? 'active' : ''}`}
              onClick={() => {
                setPage(item.id);
                setMobileNavOpen(false);
                setDonationMessage('');

                if (item.id === 'my-donations' || item.id === 'overview') {
                  loadDonations();
                }
                if (item.id === 'requests' || item.id === 'redistribution' || item.id === 'qr-hub') {
                  loadRequests();
                  loadDonations();
                  loadDonorAllocations();
                }
              }}
            >
              <span className="nav-icon">
                <i className={`bi ${item.icon}`} />
              </span>
              <span>{item.label}</span>
              {item.id === 'requests' && stats.pendingRequests > 0 && (
                <span className="nav-badge">{stats.pendingRequests}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-icon">
              <i className="bi bi-heart-fill" />
            </span>
            <strong>Every meal matters.</strong>
            <p>
              Real-time countdowns alert nearby receivers before food expires.
            </p>
          </div>

          <div className="profile-mini">
            <div className="avatar">
              {(user.fullName || 'D').charAt(0).toUpperCase()}
            </div>
            <div className="profile-text">
              <strong>{user.fullName || 'Donor'}</strong>
              <span>{user.role === 'ADMIN' ? 'Administrator' : 'Food Donor'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="dashboard-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              <i className="bi bi-list" />
            </button>

            <div>
              <span className="topbar-label">FOODBRIDGE / DONOR PORTAL</span>
              <div className="topbar-title">
                {navItems.find((item) => item.id === page)?.label || 'Donor Workspace'}
              </div>
            </div>
          </div>

          <div className="topbar-actions">
            <NotificationCenter
              notifications={notifications}
              unreadCount={unreadCount}
              loading={notifLoading}
              onRefresh={loadNotifications}
              onMarkRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
              onNotificationClick={(notif) => {
                if (notif.type === 'REQUEST_RECEIVED') {
                  setPage('requests');
                  loadRequests();
                } else if (notif.type === 'EXPIRY_WARNING') {
                  setPage('my-donations');
                  loadDonations();
                }
              }}
            />

            <span className="status-pill">
              <span />
              {wsConnected ? 'Live WS' : 'Auto Sync'}
            </span>

            <TopbarProfileMenu
              user={user}
              onOpenProfile={() => setPage('profile')}
              onLogout={handleLogout}
            />
          </div>
        </header>

        <div className="dashboard-content">
          {/* OVERVIEW */}
          {page === 'overview' && (
            <DonorOverview
              user={user}
              donations={donations}
              requests={requests}
              stats={stats}
              loading={loadingDonations}
              onNavigate={setPage}
            />
          )}

          {/* PENDING REQUESTS */}
          {page === 'requests' && (
            <PendingRequests
              requests={requests}
              loading={loadingRequests}
              error={requestMessage}
              actionLoadingId={actionLoadingId}
              onRefresh={loadRequests}
              onApprove={(id) => handleRequestAction(id, 'approve')}
              onReject={(id) => handleRequestAction(id, 'reject')}
              onComplete={(id) => handleRequestAction(id, 'complete')}
            />
          )}

          {/* REDISTRIBUTION PIPELINE */}
          {page === 'redistribution' && (
            <section className="page-section">
              <div className="eyebrow">FOODBRIDGE / REDISTRIBUTION PIPELINE</div>
              <h1>Live Food Redistribution</h1>
              <p className="muted">
                Track surplus food from listing through receiver approval and final handover.
              </p>

              <div className="pipeline-grid">
                <div className="pipeline-step">
                  <span className="pipeline-num">01</span>
                  <strong>Available Drops</strong>
                  <h3>{stats.available}</h3>
                  <small>Active listings open to claim</small>
                </div>
                <div className="pipeline-step">
                  <span className="pipeline-num">02</span>
                  <strong>Pending Approval</strong>
                  <h3>{stats.pendingRequests}</h3>
                  <small>Waiting for donor confirmation</small>
                </div>
                <div className="pipeline-step">
                  <span className="pipeline-num">03</span>
                  <strong>Approved Pickups</strong>
                  <h3>{stats.approvedRequests}</h3>
                  <small>In transit / awaiting handover</small>
                </div>
                <div className="pipeline-step is-done">
                  <span className="pipeline-num">04</span>
                  <strong>Completed Handovers</strong>
                  <h3>{stats.completedRequests}</h3>
                  <small>Meals successfully rescued</small>
                </div>
              </div>

              <div className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Active Approved Pickups</h2>
                    <p>Confirm handover once the receiver or volunteer collects the food.</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setPage('requests')}
                  >
                    Manage All Requests →
                  </button>
                </div>

                {requests.filter((r) => r.status === 'APPROVED').length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <i className="bi bi-truck" />
                    </div>
                    <strong>No pickups currently in progress</strong>
                    <p>Approved receiver or NGO requests will appear here for handover tracking.</p>
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="donation-table">
                      <thead>
                        <tr>
                          <th>Food</th>
                          <th>Receiver / NGO</th>
                          <th>Quantity</th>
                          <th>Expiry Countdown</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requests
                          .filter((r) => r.status === 'APPROVED')
                          .map((r) => (
                            <tr key={r.id}>
                              <td>
                                <strong>{r.foodName}</strong>
                                <span className="table-subtext">{r.pickupAddress}</span>
                              </td>
                              <td>
                                <strong>{r.receiverName}</strong>
                                <span className="table-subtext">
                                  {r.receiverRole} {r.receiverPhone ? `· ${r.receiverPhone}` : ''}
                                </span>
                              </td>
                              <td>
                                {r.requestedQuantity} {r.unit}
                              </td>
                              <td>
                                <ExpiryCountdown expiryAt={r.expiryAt} compact />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="primary-button"
                                  style={{ padding: '8px 14px', fontSize: '12px' }}
                                  disabled={actionLoadingId === r.id}
                                  onClick={() => handleRequestAction(r.id, 'complete')}
                                >
                                  Confirm Handover ✓
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="panel" style={{ marginTop: '20px' }}>
                <div className="panel-heading">
                  <div>
                    <h2>NGO Responses &amp; Allocations ({donorAllocations.length})</h2>
                    <p>Track NGOs that accepted your surplus food, assigned volunteers, and QR stages.</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setPage('qr-hub')}
                  >
                    Open QR Passes →
                  </button>
                </div>

                {donorAllocations.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <i className="bi bi-building-check" />
                    </div>
                    <strong>No NGO allocations yet</strong>
                    <p>When a nearby verified NGO accepts your donation, their dispatch status appears here.</p>
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="donation-table">
                      <thead>
                        <tr>
                          <th>Food</th>
                          <th>NGO Partner</th>
                          <th>Volunteer</th>
                          <th>Quantity</th>
                          <th>Stage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {donorAllocations.map((a) => (
                          <tr key={a.id}>
                            <td><strong>{a.foodName}</strong></td>
                            <td>{a.ngoName}</td>
                            <td>{a.assignedVolunteerName || 'Assigning team'}</td>
                            <td>{a.allocatedQuantity} {a.unit}</td>
                            <td>
                              <span className={`donation-status ${String(a.distributionStatus || '').toLowerCase()}`}>
                                {a.distributionStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* QR & VERIFICATION HUB */}
          {page === 'qr-hub' && (
            <section className="page-section">
              <div className="eyebrow">SECURE PICKUP HANDOVER</div>
              <h1>QR Code Generation &amp; Verification</h1>
              <p className="muted">
                Display pickup QR passes for NGOs and receivers, or verify collection handovers.
              </p>
              <DonorQrHub
                donations={donations}
                requests={requests}
                allocations={donorAllocations}
                onRefresh={() => {
                  loadDonations();
                  loadRequests();
                  loadDonorAllocations();
                }}
              />
            </section>
          )}

          {/* AI SURPLUS & SMART NGO MATCH */}
          {page === 'ai-insights' && (
            <section className="page-section">
              <div className="eyebrow">AI DECISION SUPPORT</div>
              <h1>Surplus Predictions &amp; Smart NGO Matching</h1>
              <p className="muted">
                Forecast weekly surplus trends and inspect top AI-ranked NGOs for your active listings.
              </p>
              <DonorAiInsights donations={donations} />
            </section>
          )}

          {/* COMMON AVAILABLE FOOD FEED */}
          {page === 'available-feed' && (
            <AvailableFoodBoard
              user={user}
              liveSignal={liveSignal}
              readOnly
              title="Common Food Available Feed"
              subtitle="Live view of all active surplus food available across the FoodBridge network."
            />
          )}

          {/* DONOR PROFILE & NOTIFICATION PREFERENCES */}
          {page === 'profile' && (
            <section className="page-section">
              <ProfileSettingsPanel
                user={user}
                onProfileSaved={handleUserUpdate}
              />
            </section>
          )}

          {/* ADD DONATION */}
          {page === 'add-donation' && (
            <section className="page-section">
              <div className="eyebrow">CONTRIBUTE TO YOUR COMMUNITY</div>
              <h1>Publish Surplus Food</h1>
              <p className="muted">
                Add food details, expiry window, and GPS location so nearby NGOs and receivers can rescue it in time.
              </p>

              <form className="panel donation-form" onSubmit={handleDonationSubmit}>
                <div className="donation-preview-banner">
                  <img
                    src={getFoodImage(donationForm)}
                    alt="Selected category preview"
                    className="donation-preview-thumb"
                  />
                  <div>
                    <span className="donation-preview-badge">AUTO VISUAL MATCH</span>
                    <strong>
                      {donationForm.foodName.trim() || 'Your Surplus Food Listing'}
                    </strong>
                    <p>
                      FoodBridge automatically assigns studio food imagery based on your food name &amp; category.
                    </p>
                  </div>
                </div>

                <div className="form-section-title">1. Food Information</div>

                <div className="form-grid">
                  <div className="field">
                    <label>Food name *</label>
                    <input
                      name="foodName"
                      value={donationForm.foodName}
                      onChange={handleDonationChange}
                      required
                      placeholder="e.g. Vegetable Biryani, Fresh Fruits, Sourdough"
                    />
                  </div>

                  <div className="field">
                    <label>Category *</label>
                    <select
                      name="category"
                      value={donationForm.category}
                      onChange={handleDonationChange}
                    >
                      <option value="Cooked Food">Cooked Food</option>
                      <option value="Fruits">Fruits</option>
                      <option value="Vegetables">Vegetables</option>
                      <option value="Bakery">Bakery</option>
                      <option value="Packaged Food">Packaged Food</option>
                      <option value="Groceries">Groceries</option>
                      <option value="Sweets">Sweets</option>
                      <option value="Beverages">Beverages</option>
                    </select>
                  </div>

                  <div className="field">
                    <label>Quantity *</label>
                    <input
                      type="number"
                      min="0.1"
                      step="0.1"
                      name="quantity"
                      value={donationForm.quantity}
                      onChange={handleDonationChange}
                      required
                      placeholder="e.g. 12"
                    />
                  </div>

                  <div className="field">
                    <label>Unit *</label>
                    <select
                      name="unit"
                      value={donationForm.unit}
                      onChange={handleDonationChange}
                    >
                      <option value="kg">Kilograms (kg)</option>
                      <option value="packets">Packets</option>
                      <option value="plates">Plates / Meals</option>
                      <option value="litres">Litres</option>
                      <option value="boxes">Boxes</option>
                    </select>
                  </div>

                  <div className="field">
                    <label>Prepared date and time *</label>
                    <input
                      type="datetime-local"
                      name="preparedAt"
                      value={donationForm.preparedAt}
                      onChange={handleDonationChange}
                      required
                    />
                  </div>

                  <div className="field">
                    <label>Expiry date and time *</label>
                    <input
                      type="datetime-local"
                      name="expiryAt"
                      value={donationForm.expiryAt}
                      onChange={handleDonationChange}
                      required
                    />
                    <div className="expiry-preset-row">
                      <span>Quick presets:</span>
                      {[2, 4, 6, 12, 24, 48].map((hrs) => (
                        <button
                          key={hrs}
                          type="button"
                          onClick={() => applyExpiryPreset(hrs)}
                        >
                          +{hrs}h
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="form-section-title" style={{ marginTop: '24px' }}>
                  2. Pickup Location &amp; Coordinates
                </div>

                <div className="form-grid">
                  <div className="field field-full">
                    <LocationPicker
                      value={donationForm}
                      onChange={(loc) =>
                        setDonationForm((prev) => ({
                          ...prev,
                          ...loc,
                        }))
                      }
                    />
                  </div>

                  <div className="field field-full">
                    <label>Complete pickup address *</label>
                    <input
                      name="pickupAddress"
                      value={donationForm.pickupAddress}
                      onChange={handleDonationChange}
                      required
                      placeholder="Building, street, landmark for quick pickup"
                    />
                  </div>

                  <div className="field field-full">
                    <label>Upload food photo (JPG, PNG, WebP — max 5 MB)</label>
                    <div className="food-upload-row">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFoodImageUpload}
                        disabled={imageUploading}
                      />
                      {imageUploading && <span className="muted">Uploading image...</span>}
                      {donationForm.imageUrl && (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() =>
                            setDonationForm((prev) => ({ ...prev, imageUrl: '' }))
                          }
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="field field-full">
                    <label>Food notes &amp; allergens (optional)</label>
                    <textarea
                      name="description"
                      value={donationForm.description}
                      onChange={handleDonationChange}
                      rows="3"
                      placeholder="Vegetarian/non-veg, packaging type, storage instructions..."
                    />
                  </div>
                </div>

                {donationMessage && (
                  <div className="notice" role="alert">
                    {donationMessage}
                  </div>
                )}

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setDonationForm(createInitialDonation());
                      setDonationMessage('');
                    }}
                  >
                    Reset form
                  </button>

                  <button
                    type="submit"
                    className="primary-button"
                    disabled={donationLoading}
                  >
                    {donationLoading ? 'Publishing...' : 'Publish Donation →'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* MY DONATIONS */}
          {page === 'my-donations' && (
            <section className="page-section">
              <div className="eyebrow">YOUR CONTRIBUTIONS</div>
              <h1>My Donations</h1>
              <p className="muted">
                Monitor live expiry countdowns, pickup locations, and status of your listings.
              </p>

              <div className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Donation history</h2>
                    <p>{donations.length} donation(s) recorded</p>
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => setPage('add-donation')}
                    >
                      + Add Donation
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={loadDonations}
                      disabled={loadingDonations}
                    >
                      {loadingDonations ? 'Refreshing...' : '↻ Refresh'}
                    </button>
                  </div>
                </div>

                <DonationTable
                  donations={donations}
                  loading={loadingDonations}
                  onComplete={(id) => handleDonationStatusUpdate(id, 'complete')}
                  onCancel={(id) => handleDonationStatusUpdate(id, 'cancel')}
                />

                {donationMessage && (
                  <div className="notice" role="alert">
                    {donationMessage}
                  </div>
                )}
              </div>

              <div className="panel" style={{ marginTop: '20px' }}>
                <div className="panel-heading">
                  <div>
                    <h2>NGO Responses &amp; Allocations ({donorAllocations.length})</h2>
                    <p>Track NGOs that accepted your surplus food, assigned volunteers, and QR stages.</p>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setPage('qr-hub')}
                  >
                    Open QR Passes →
                  </button>
                </div>

                {donorAllocations.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <i className="bi bi-building-check" />
                    </div>
                    <strong>No NGO allocations yet</strong>
                    <p>When a nearby verified NGO accepts your donation, their dispatch status appears here.</p>
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="donation-table">
                      <thead>
                        <tr>
                          <th>Food</th>
                          <th>NGO Partner</th>
                          <th>Volunteer</th>
                          <th>Quantity</th>
                          <th>Stage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {donorAllocations.map((a) => (
                          <tr key={a.id}>
                            <td><strong>{a.foodName}</strong></td>
                            <td>{a.ngoName}</td>
                            <td>{a.assignedVolunteerName || 'Assigning team'}</td>
                            <td>{a.allocatedQuantity} {a.unit}</td>
                            <td>
                              <span className={`donation-status ${String(a.distributionStatus || '').toLowerCase()}`}>
                                {a.distributionStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* QR & VERIFICATION HUB */}
          {page === 'qr-hub' && (
            <section className="page-section">
              <div className="eyebrow">SECURE PICKUP HANDOVER</div>
              <h1>QR Code Generation &amp; Verification</h1>
              <p className="muted">
                Display pickup QR passes for NGOs and receivers, or verify collection handovers.
              </p>
              <DonorQrHub
                donations={donations}
                requests={requests}
                allocations={donorAllocations}
                onRefresh={() => {
                  loadDonations();
                  loadRequests();
                  loadDonorAllocations();
                }}
              />
            </section>
          )}

          {/* AI SURPLUS & SMART NGO MATCH */}
          {page === 'ai-insights' && (
            <section className="page-section">
              <div className="eyebrow">AI DECISION SUPPORT</div>
              <h1>Surplus Predictions &amp; Smart NGO Matching</h1>
              <p className="muted">
                Forecast weekly surplus trends and inspect top AI-ranked NGOs for your active listings.
              </p>
              <DonorAiInsights donations={donations} />
            </section>
          )}

          {/* COMMON AVAILABLE FOOD FEED */}
          {page === 'available-feed' && (
            <AvailableFoodBoard
              user={user}
              liveSignal={liveSignal}
              readOnly
              title="Common Food Available Feed"
              subtitle="Live view of all active surplus food available across the FoodBridge network."
            />
          )}

          {/* DONOR PROFILE & NOTIFICATION PREFERENCES */}
          {page === 'profile' && (
            <section className="page-section">
              <ProfileSettingsPanel
                user={user}
                onProfileSaved={handleUserUpdate}
              />
            </section>
          )}

          {/* IMPACT REPORTS */}
          {page === 'impact' && (
            <section className="page-section">
              <div className="eyebrow">ENVIRONMENTAL &amp; SOCIAL IMPACT</div>
              <h1>Impact &amp; Analytics Report</h1>
              <p className="muted">
                Live metrics of surplus meals redistributed and landfill emissions prevented.
              </p>

              <div className="stats-grid">
                <StatCard
                  label="Total Donations"
                  value={stats.total}
                  detail="All surplus listings"
                  icon="bi-box-seam-fill"
                />
                <StatCard
                  label="Surplus Units Shared"
                  value={stats.foodSaved}
                  detail="Cumulative food weight/packs"
                  icon="bi-heart-fill"
                />
                <StatCard
                  label="Est. Meals Served"
                  value={stats.estimatedMeals}
                  detail="~2.5 meals per unit"
                  icon="bi-people-fill"
                />
                <StatCard
                  label="CO₂ Prevented (kg)"
                  value={stats.co2SavedKg}
                  detail="Avoided food waste emissions"
                  icon="bi-tree-fill"
                />
              </div>

              <div className="panel" style={{ marginBottom: '22px' }}>
                <div className="panel-heading">
                  <div>
                    <h2>Category Breakdown</h2>
                    <p>Distribution of your donated food across categories.</p>
                  </div>
                </div>

                {categoryBreakdown.length === 0 ? (
                  <p className="muted">Publish donations to see category analytics.</p>
                ) : (
                  <div className="impact-category-bars">
                    {categoryBreakdown.map(([cat, count]) => {
                      const pct = Math.round((count / Math.max(1, stats.total)) * 100);
                      return (
                        <div className="impact-cat-row" key={cat}>
                          <div className="impact-cat-meta">
                            <strong>{cat}</strong>
                            <span>
                              {count} listing{count === 1 ? '' : 's'} ({pct}%)
                            </span>
                          </div>
                          <div className="impact-cat-track">
                            <div
                              className="impact-cat-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="panel impact-message">
                <div className="impact-symbol">
                  <i className="bi bi-award-fill" />
                </div>
                <h2>Every rescued meal builds a stronger community.</h2>
                <p className="muted">
                  Keep sharing safe surplus food with live expiry timers and location tags.
                </p>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setPage('add-donation')}
                >
                  Add another donation
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function StatCard({ label, value, detail, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">
          <i className={`bi ${icon}`} />
        </span>
      </div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-detail">{detail}</span>
    </div>
  );
}

function DonationTable({ donations, loading, onComplete, onCancel }) {
  if (loading) {
    return <div className="empty-state">Loading your donations...</div>;
  }

  if (!donations.length) {
    return (
      <div className="empty-state">
        <div className="empty-icon">
          <i className="bi bi-basket2" />
        </div>
        <strong>No donations yet</strong>
        <p>Your submitted food donations will appear here with live countdowns.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="donation-table">
        <thead>
          <tr>
            <th>Food</th>
            <th>Quantity</th>
            <th>Location</th>
            <th>Live Countdown</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {donations.map((item, index) => (
            <tr key={item.id ?? index}>
              <td>
                <div className="table-food-cell">
                  <img
                    src={getFoodImage(item)}
                    alt={item.foodName}
                    className="table-food-thumb"
                  />
                  <div>
                    <strong>{item.foodName || 'Food donation'}</strong>
                    <span className="table-subtext">
                      {item.category || 'Food'}
                      {item.createdAt ? ` · ${formatRelativeTime(item.createdAt)}` : ''}
                    </span>
                  </div>
                </div>
              </td>

              <td>
                <strong>
                  {item.quantity ?? '-'} {item.unit || ''}
                </strong>
              </td>

              <td>
                <span className="table-loc-text">
                  {item.locality || item.city || item.pickupAddress || '—'}
                </span>
                {item.pickupAddress && (
                  <a
                    href={buildDirectionsUrl(item)}
                    target="_blank"
                    rel="noreferrer"
                    className="table-map-link"
                  >
                    <i className="bi bi-geo-alt-fill" /> Map
                  </a>
                )}
              </td>

              <td>
                <ExpiryCountdown expiryAt={item.expiryAt} compact />
              </td>

              <td>
                <span
                  className={`donation-status ${String(
                    item.status || 'AVAILABLE'
                  ).toLowerCase()}`}
                >
                  {item.status || 'AVAILABLE'}
                </span>
              </td>

              <td>
                {item.status === 'AVAILABLE' ? (
                  <div className="table-action-row">
                    <button
                      type="button"
                      className="table-btn-complete"
                      onClick={() => onComplete?.(item.id)}
                    >
                      Complete
                    </button>
                    <button
                      type="button"
                      className="table-btn-close"
                      onClick={() => onCancel?.(item.id)}
                    >
                      Close
                    </button>
                  </div>
                ) : (
                  <span className="table-subtext">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;
