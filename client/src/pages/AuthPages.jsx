import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, UserPlus, ShieldAlert, Eye, EyeOff, Send, CheckCircle2, Info } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const redirect = searchParams.get('redirect') || '';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [deviceConflict, setDeviceConflict] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Inline Device Unlock Support Ticket state when blocked on 3rd device
  const [targetDeviceId, setTargetDeviceId] = useState('');
  const [ticketReason, setTicketReason] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketResult, setTicketResult] = useState(null);
  const [ticketError, setTicketError] = useState('');

  async function submitLogin() {
    setSubmitting(true);
    setError('');
    setDeviceConflict(null);
    setTicketResult(null);
    setTicketError('');
    try {
      const user = await login({ identifier, password });
      if (redirect) navigate(redirect);
      else if (user.role === 'admin') navigate('/admin');
      else navigate('/library');
    } catch (err) {
      if (err.data?.code === 'DEVICE_LOCKED_LIMIT_REACHED' || err.data?.code === 'DEVICE_SIGNATURE_MISMATCH') {
        setDeviceConflict(err.data);
      } else {
        setError(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRaiseUnlockTicket(e) {
    e.preventDefault();
    if (!deviceConflict?.unlockTicketAuthToken) return;
    setTicketSubmitting(true);
    setTicketError('');
    try {
      const data = await apiRequest('/support/device-unlock-ticket', {
        method: 'POST',
        body: JSON.stringify({
          unlockTicketAuthToken: deviceConflict.unlockTicketAuthToken,
          targetDeviceId: targetDeviceId ? Number(targetDeviceId) : null,
          attemptedDeviceLabel: deviceConflict.attemptedDeviceLabel || '',
          category: 'DEVICE_UNLOCK',
          reason: ticketReason
        })
      });
      setTicketResult(data);
      setTicketReason('');
    } catch (err) {
      setTicketError(err.message);
    } finally {
      setTicketSubmitting(false);
    }
  }

  return (
    <div className="container" style={{ padding: '42px 14px', maxWidth: 520 }}>
      <div className="card" style={{ padding: 28, borderTop: '5px solid var(--nise-purple)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Lock size={22} color="#4D0AA4" />
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>NISE Platform Login</h1>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--nise-muted)' }}>
          One unified account for purchasing resources, My Library, and MCQ Mock Tests.
        </p>

        <div
          style={{
            background: '#FFF7ED',
            border: '1px solid #FED7AA',
            borderRadius: 10,
            padding: '10px 12px',
            marginBottom: 18,
            fontSize: 12.5,
            color: '#9A3412',
            lineHeight: 1.5
          }}
        >
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <Info size={14} /> 2-Device Permanent Lock Guideline
          </div>
          Only your <strong>first 2 normal browser logins</strong> (recommended: <strong>1 Personal Phone + 1 Personal Desktop/Laptop</strong>) are permanently locked to your Student ID. Avoid Incognito mode or shared PCs. Self-removal is disabled.
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {deviceConflict && (
          <div
            style={{
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              borderRadius: 12,
              padding: 16,
              marginBottom: 18
            }}
          >
            <div style={{ fontWeight: 800, color: '#991B1B', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldAlert size={18} /> Login Blocked — 2 Devices Permanently Locked
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: '#7F1D1D', lineHeight: 1.5 }}>{deviceConflict.error}</p>

            {deviceConflict.lockedDevices?.length > 0 && (
              <div style={{ background: '#fff', borderRadius: 8, padding: 10, border: '1px solid #FECACA', marginBottom: 12 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748B', marginBottom: 6 }}>
                  REGISTERED LOCKED DEVICES ON THIS ACCOUNT:
                </div>
                {deviceConflict.lockedDevices.map((d) => (
                  <div key={d.id} style={{ fontSize: 12.5, padding: '4px 0', borderTop: '1px solid #F1F5F9', color: '#0F172A' }}>
                    <strong>Slot {d.slot_number}:</strong> {d.device_label} ({d.device_type}) — Locked {new Date(d.locked_at).toLocaleDateString()}
                  </div>
                ))}
              </div>
            )}

            {ticketResult ? (
              <div className="alert alert-success" style={{ margin: 0, fontSize: 13 }}>
                <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <CheckCircle2 size={16} /> Ticket Submitted: {ticketResult.ticket?.ticket_number}
                </div>
                {ticketResult.message} Once Admin unlocks your mistaken device, you can log back in from your original device.
              </div>
            ) : (
              <form onSubmit={handleRaiseUnlockTicket} style={{ borderTop: '1px solid #FECACA', paddingTop: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A', marginBottom: 8 }}>
                  Logged in on a wrong device by mistake? Raise Unlock Ticket:
                </div>
                {ticketError && <div className="alert alert-error" style={{ fontSize: 12.5, padding: 8 }}>{ticketError}</div>}
                {deviceConflict.lockedDevices?.length > 0 && (
                  <div className="form-group" style={{ marginBottom: 8 }}>
                    <label className="form-label" style={{ fontSize: 12 }}>Which locked device should Admin unlock?</label>
                    <select className="form-select" value={targetDeviceId} onChange={(e) => setTargetDeviceId(e.target.value)}>
                      <option value="">Unlock All Devices (Reset Both Slots)</option>
                      {deviceConflict.lockedDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          Unlock Slot {d.slot_number} Only — {d.device_label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label className="form-label" style={{ fontSize: 12 }}>Reason for Unlock Request</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="e.g. Logged in from college PC / friend's phone by mistake. Please unlock so I can bind my personal phone."
                    value={ticketReason}
                    onChange={(e) => setTicketReason(e.target.value)}
                    required
                  />
                </div>
                <button type="submit" disabled={ticketSubmitting} className="btn btn-orange btn-sm" style={{ width: '100%' }}>
                  <Send size={14} /> {ticketSubmitting ? 'Submitting Ticket...' : 'Submit Device Unlock Ticket to Admin'}
                </button>
                <div style={{ marginTop: 8, fontSize: 11.5, color: '#7F1D1D', textAlign: 'center' }}>
                  Urgent support: Call <strong>+91 9858616158</strong> or email <strong>info@niseskill.com</strong>
                </div>
              </form>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitLogin();
          }}
        >
          <div className="form-group">
            <label className="form-label">Email, Mobile, Username, or Student ID</label>
            <input
              className="form-input"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter email, mobile, or username"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                style={{ paddingRight: 40 }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Toggle password visibility"
                style={{ position: 'absolute', right: 10, top: 10, background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
              >
                {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn btn-primary" style={{ width: '100%', marginTop: 6 }}>
            {submitting ? 'Verifying Device & Signing In...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13.5, color: 'var(--nise-muted)' }}>
          New student?{' '}
          <Link
            to={redirect ? `/register?redirect=${encodeURIComponent(redirect)}` : '/register'}
            style={{ color: 'var(--nise-purple)', fontWeight: 700 }}
          >
            Create Student Account
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const redirect = searchParams.get('redirect') || '';

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    courseTrack: 'ADIS - Diploma in Industrial Safety (Sem II)',
    city: '',
    password: ''
  });
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await register({ ...form, context: 'storefront' });
      navigate(redirect || '/library');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container" style={{ padding: '42px 14px', maxWidth: 540 }}>
      <div className="card" style={{ padding: 28, borderTop: '5px solid var(--nise-orange)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <UserPlus size={22} color="#F97316" />
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Student Registration</h1>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 13.5, color: 'var(--nise-muted)' }}>
          Register once to access safety materials, DRM-protected reader, and MCQ Mock Tests.
        </p>

        <div
          style={{
            background: '#FFF7ED',
            border: '1px solid #FED7AA',
            borderRadius: 10,
            padding: '10px 12px',
            marginBottom: 16,
            fontSize: 12.5,
            color: '#9A3412',
            lineHeight: 1.5
          }}
        >
          <strong>Important:</strong> The device and normal browser you register from right now will be <strong>permanently locked as Device 1 of 2</strong>. Please register using your own personal Phone or Desktop (avoid Incognito mode).
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              className="form-input"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g. Rahul Patil"
              required
            />
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="form-input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Mobile Number</label>
              <input
                className="form-input"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="10-digit mobile"
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Course / Track</label>
              <select
                className="form-select"
                value={form.courseTrack}
                onChange={(e) => setForm({ ...form, courseTrack: e.target.value })}
              >
                <option value="ADIS - Diploma in Industrial Safety (Sem II)">ADIS — Diploma in Industrial Safety</option>
                <option value="FR - Fire & Safety">FR — Fire & Safety</option>
                <option value="FS - Industrial Safety">FS — Industrial Safety</option>
                <option value="EZ - Environmental Engineering">EZ — Environmental Engineering</option>
                <option value="Industry Safety Professional">Industry Safety Professional</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">City</label>
              <input
                className="form-input"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="e.g. Mumbai"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Password (min 6 characters)</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                className="form-input"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                style={{ paddingRight: 40 }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Toggle password visibility"
                style={{ position: 'absolute', right: 10, top: 10, background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
              >
                {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn btn-orange" style={{ width: '100%' }}>
            {submitting ? 'Creating Account & Locking Device 1...' : 'Create Account'}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13.5, color: 'var(--nise-muted)' }}>
          Already registered?{' '}
          <Link
            to={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'}
            style={{ color: 'var(--nise-purple)', fontWeight: 700 }}
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
