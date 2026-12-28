import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Lock,
  CalendarClock,
  MonitorSmartphone,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Send,
  TicketCheck,
  Award
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_MATERIALS } from '../data/fallbackData.js';
import { useAuth } from '../context/AuthContext.jsx';
import CourseChangeBox from '../components/CourseChangeBox.jsx';

export default function LibraryPage() {
  const { user, deviceNotice, setDeviceNotice } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'library';
  const [library, setLibrary] = useState([]);
  const [orders, setOrders] = useState([]);
  const [devices, setDevices] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [examAttempts, setExamAttempts] = useState([]);
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);

  const [unlockTargetId, setUnlockTargetId] = useState('');
  const [ticketReason, setTicketReason] = useState('');
  const [ticketMsg, setTicketMsg] = useState(null);
  const [submittingTicket, setSubmittingTicket] = useState(false);

  async function loadData() {
    if (!user) {
      setLoading(false);
      return;
    }
    if (user.isOfflineDemo) {
      setLibrary(
        FALLBACK_MATERIALS.filter((m) => m.isOwned).map((m) => ({
          license_id: m.id,
          license_key: `DEMO-TEST-${m.subject_code}`,
          expires_at: new Date(Date.now() + 365 * 86400000).toISOString(),
          is_revoked: 0,
          days_remaining: 365,
          material_id: m.id,
          title: m.title,
          slug: m.slug,
          material_type: m.material_type,
          page_count: m.page_count,
          category_name: m.category_name,
          category_code: m.category_code
        }))
      );
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [libRes, ordRes, meRes, examRes] = await Promise.all([
        apiRequest('/library'),
        apiRequest('/orders/my'),
        apiRequest('/auth/me'),
        apiRequest('/exams')
      ]);
      setLibrary(libRes.library || []);
      setOrders(ordRes.orders || []);
      setDevices(meRes.devices || []);
      setTickets(meRes.tickets || []);
      setExamAttempts(examRes.myAttempts || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const qTab = searchParams.get('tab');
    if (qTab && ['library', 'results', 'orders', 'devices'].includes(qTab)) {
      setTab(qTab);
    }
  }, [searchParams]);

  useEffect(() => {
    loadData();
  }, [user]);

  function switchTab(nextTab) {
    setTab(nextTab);
    setSearchParams(nextTab === 'library' ? {} : { tab: nextTab });
  }

  async function handleRaiseTicket(e) {
    e.preventDefault();
    setSubmittingTicket(true);
    setTicketMsg(null);
    try {
      const data = await apiRequest('/support/device-unlock-ticket', {
        method: 'POST',
        body: JSON.stringify({
          targetDeviceId: unlockTargetId ? Number(unlockTargetId) : null,
          category: 'DEVICE_UNLOCK',
          reason: ticketReason
        })
      });
      setTicketMsg({ type: 'success', text: data.message });
      setTicketReason('');
      setUnlockTargetId('');
      await loadData();
    } catch (err) {
      setTicketMsg({ type: 'error', text: err.message });
    } finally {
      setSubmittingTicket(false);
    }
  }

  if (!user) {
    return (
      <div className="container" style={{ padding: '48px 20px', maxWidth: 560 }}>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <Lock size={34} color="#4D0AA4" style={{ marginBottom: 10 }} />
          <h2 style={{ margin: '0 0 8px' }}>My Protected Library</h2>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 20 }}>
            Log in with your NISE student account to open unlocked safety books, PPTs &amp; journals in the Protected Reader.
          </p>
          <Link to="/login?redirect=/library" className="btn btn-primary">Student Login</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 32 }}>
      {deviceNotice?.justLockedNewDevice && (
        <div className="alert alert-success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <strong>Device Slot {deviceNotice.slotNumber} of {deviceNotice.maxDevices} Permanently Locked:</strong>{' '}
            <code>{deviceNotice.deviceLabel}</code> is now bound to your Student ID ({user.student_code}). Self-removal is disabled for DRM security.
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeviceNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
        <div>
          <span className="badge badge-purple" style={{ marginBottom: 6 }}>
            Student ID: {user.student_code} • Locked Devices: {devices.length}/{user.max_devices}
          </span>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>My Digital Library</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => switchTab('library')} className={`btn btn-sm ${tab === 'library' ? 'btn-primary' : 'btn-ghost'}`}>
            <BookOpen size={15} /> Licensed Materials ({library.length})
          </button>
          <button type="button" onClick={() => switchTab('results')} className={`btn btn-sm ${tab === 'results' ? 'btn-primary' : 'btn-ghost'}`}>
            <Award size={15} /> Mock Test Summary ({examAttempts.length})
          </button>
          <button type="button" onClick={() => switchTab('orders')} className={`btn btn-sm ${tab === 'orders' ? 'btn-primary' : 'btn-ghost'}`}>
            <Receipt size={15} /> Orders ({orders.length})
          </button>
          <button type="button" onClick={() => switchTab('devices')} className={`btn btn-sm ${tab === 'devices' ? 'btn-primary' : 'btn-ghost'}`}>
            <MonitorSmartphone size={15} /> Locked Devices ({devices.length}/{user.max_devices})
          </button>
        </div>
      </div>

      {user.role !== 'admin' && <CourseChangeBox initialTickets={tickets} onSubmitted={loadData} compact />}

      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>Loading your library...</div>
      ) : tab === 'library' ? (
        library.length === 0 ? (
          <div className="card" style={{ padding: 44, textAlign: 'center' }}>
            <h3 style={{ margin: '0 0 8px' }}>No purchased resources yet</h3>
            <p style={{ color: 'var(--nise-muted)', marginBottom: 20 }}>
              Browse NISE textbooks, handouts, training PPTs, and checklists to unlock them here.
            </p>
            <Link to="/catalog" className="btn btn-orange">Browse Storefront</Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 20 }}>
            {library.map((item) => {
              const expStr = String(item.expires_at || '');
              const expDate = expStr.includes('T') || expStr.endsWith('Z') ? new Date(expStr) : new Date(`${expStr.replace(' ', 'T')}Z`);
              const expired = expDate <= new Date();
              const blocked = Boolean(item.is_revoked) || expired;
              const daysLabel = item.days_remaining > 0 ? `${item.days_remaining} days left` : 'Expires today';
              return (
                <div key={item.license_id} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-purple">{item.category_code} {item.category_name}</span>
                    {item.is_revoked ? (
                      <span className="badge badge-red">Revoked</span>
                    ) : expired ? (
                      <span className="badge badge-red">Expired</span>
                    ) : (
                      <span className="badge badge-green">{daysLabel}</span>
                    )}
                  </div>

                  <h3 style={{ margin: 0, fontSize: 17 }}>{item.title}</h3>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                    {item.material_type} • {item.page_count} Pages
                  </div>

                  <div style={{ background: '#F8FAFC', padding: 10, borderRadius: 8, fontSize: 12, color: '#475569' }}>
                    <div><strong>License:</strong> <code>{item.license_key}</code></div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 4 }}>
                      <CalendarClock size={13} /> Expires: {new Date(item.expires_at).toLocaleDateString()}
                    </div>
                  </div>

                  {blocked ? (
                    <div className="alert alert-error" style={{ margin: 0, padding: 10, fontSize: 12.5 }}>
                      <ShieldAlert size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                      Access locked. Contact NISE Admin to renew or restore license.
                    </div>
                  ) : (
                    <Link to={`/reader/${item.material_id}`} className="btn btn-primary" style={{ marginTop: 'auto' }}>
                      <BookOpen size={16} /> Open in Protected Reader
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : tab === 'results' ? (
        (() => {
          const submitted = examAttempts.filter((a) => a.status === 'SUBMITTED');
          const passedCount = submitted.filter((a) => a.passed).length;
          const sumObtained = submitted.reduce((s, a) => s + Number(a.obtained_marks || 0), 0);
          const sumMax = submitted.reduce((s, a) => s + Number(a.total_marks || 70), 0);
          const overallPct = sumMax > 0 ? ((sumObtained / sumMax) * 100).toFixed(1) : '0.0';
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>Mock Tests Completed</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--nise-purple)', marginTop: 4 }}>{submitted.length} / 18</div>
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>Tests Passed</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#16A34A', marginTop: 4 }}>{passedCount}</div>
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>Total Marks Scored</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--nise-orange-dark)', marginTop: 4 }}>{sumObtained} / {sumMax}</div>
                </div>
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>Overall Average</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#1D4ED8', marginTop: 4 }}>{overallPct}%</div>
                </div>
              </div>

              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>My Mock Test Performance Summary</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                      Single attempt per mock test. Records are retained for 6 months in your profile.
                    </div>
                  </div>
                  <Link to="/mock-test" className="btn btn-primary btn-sm">Go to Mock Test Portal</Link>
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 10 }}>Mock Test</th>
                      <th style={{ padding: 10 }}>Sub Code</th>
                      <th style={{ padding: 10 }}>Date</th>
                      <th style={{ padding: 10 }}>Correct</th>
                      <th style={{ padding: 10 }}>Marks</th>
                      <th style={{ padding: 10 }}>Score %</th>
                      <th style={{ padding: 10 }}>Status</th>
                      <th style={{ padding: 10 }}>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examAttempts.map((a) => (
                      <tr key={a.id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                        <td style={{ padding: 10, fontWeight: 600 }}>{a.exam_title}</td>
                        <td style={{ padding: 10 }}>{a.subject_code}</td>
                        <td style={{ padding: 10 }}>{new Date(a.submitted_at || a.started_at).toLocaleString()}</td>
                        <td style={{ padding: 10 }}>{a.correct_count} / {a.total_questions}</td>
                        <td style={{ padding: 10, fontWeight: 700, color: 'var(--nise-purple)' }}>
                          {a.obtained_marks} / {a.total_marks}
                        </td>
                        <td style={{ padding: 10, fontWeight: 700 }}>{a.score_percent}%</td>
                        <td style={{ padding: 10 }}>
                          {a.status !== 'SUBMITTED' ? (
                            <span className="badge badge-orange">IN PROGRESS</span>
                          ) : a.passed ? (
                            <span className="badge badge-green">PASSED</span>
                          ) : (
                            <span className="badge badge-red">NEEDS IMPROVEMENT</span>
                          )}
                        </td>
                        <td style={{ padding: 10 }}>
                          {a.status === 'SUBMITTED' ? (
                            <Link to={`/mock-test/${a.mock_test_id}/take?attemptId=${a.id}`} className="btn btn-outline btn-sm">
                              View Answers
                            </Link>
                          ) : (
                            <Link to={`/mock-test/${a.mock_test_id}/take`} className="btn btn-orange btn-sm">
                              Resume
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                    {examAttempts.length === 0 && (
                      <tr>
                        <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--nise-muted)' }}>
                          No mock tests attempted yet. Open the Mock Test Portal to attempt your first test!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()
      ) : tab === 'orders' ? (
        <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                <th style={{ padding: 10 }}>Order #</th>
                <th style={{ padding: 10 }}>Date</th>
                <th style={{ padding: 10 }}>Method</th>
                <th style={{ padding: 10 }}>Transaction ID</th>
                <th style={{ padding: 10 }}>Amount</th>
                <th style={{ padding: 10 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                  <td style={{ padding: 10, fontWeight: 700 }}>{o.order_number}</td>
                  <td style={{ padding: 10 }}>{new Date(o.created_at).toLocaleString()}</td>
                  <td style={{ padding: 10 }}>{o.payment_method_detail || o.payment_method}</td>
                  <td style={{ padding: 10 }}><code>{o.gateway_txn_id}</code></td>
                  <td style={{ padding: 10, fontWeight: 700 }}>₹{Number(o.total_amount).toFixed(0)}</td>
                  <td style={{ padding: 10 }}><span className="badge badge-green">{o.payment_status}</span></td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: 'var(--nise-muted)' }}>No orders yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Lock size={18} color="#4D0AA4" />
              <h3 style={{ margin: 0 }}>Permanently Locked DRM Devices ({devices.length}/{user.max_devices})</h3>
            </div>
            <div
              style={{
                background: '#FFF7ED',
                border: '1px solid #FED7AA',
                borderRadius: 10,
                padding: '12px 14px',
                fontSize: 13,
                color: '#9A3412',
                marginBottom: 16,
                lineHeight: 1.55
              }}
            >
              <strong>Device Security Policy:</strong> Only your first <strong>{user.max_devices}</strong> devices (recommended: <strong>1 Personal Phone + 1 Personal Desktop/Laptop</strong>) are permanently bound to your account to prevent password sharing. Logging out of this browser does <strong>not</strong> free a device slot, and students cannot remove locked devices.
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {devices.length === 0 ? (
                <div style={{ padding: 16, color: 'var(--nise-muted)', fontSize: 13.5 }}>
                  No devices bound yet.
                </div>
              ) : (
                devices.map((d) => (
                  <div
                    key={d.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                      padding: 14,
                      borderRadius: 10,
                      border: '1px solid var(--nise-border)',
                      background: d.is_current ? '#FAF5FF' : '#fff'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="badge badge-purple">Slot {d.slot_number}</span>
                        <span>{d.device_label}</span>
                        <span className="badge" style={{ background: '#E2E8F0', color: '#334155' }}>{d.device_type}</span>
                        {d.is_current ? <span className="badge badge-green">Current Device</span> : null}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--nise-muted)', marginTop: 4 }}>
                        Locked on: {new Date(d.locked_at).toLocaleString()} • Last active: {new Date(d.last_seen_at).toLocaleString()}
                      </div>
                    </div>
                    <span className="badge" style={{ background: '#FEF2F2', color: '#991B1B', border: '1px solid #FECACA', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Lock size={12} /> Locked • Cannot Self-Remove
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <TicketCheck size={18} color="#EA580C" />
              <h3 style={{ margin: 0 }}>Logged in from the wrong device by mistake? Raise Unlock Ticket</h3>
            </div>
            <p style={{ fontSize: 13, color: 'var(--nise-muted)', margin: '0 0 14px' }}>
              Submit a Device Unlock Request to NISE Support. Once Admin unlocks the mistaken slot, you can log in again on your original Phone or Desktop.
            </p>

            {ticketMsg && (
              <div className={`alert ${ticketMsg.type === 'success' ? 'alert-success' : 'alert-error'}`}>
                {ticketMsg.text}
              </div>
            )}

            <form onSubmit={handleRaiseTicket}>
              <div className="form-group">
                <label className="form-label">Select Device to Unlock</label>
                <select className="form-select" value={unlockTargetId} onChange={(e) => setUnlockTargetId(e.target.value)}>
                  <option value="">Unlock All Locked Devices (Reset Both Slots)</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      Slot {d.slot_number} Only — {d.device_label} ({d.device_type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Explain Reason for Device Reset</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="e.g. Accidentally logged in on a shared/lab computer. Please unlock Slot 2 so I can use my personal laptop."
                  value={ticketReason}
                  onChange={(e) => setTicketReason(e.target.value)}
                  required
                />
              </div>
              <button type="submit" disabled={submittingTicket} className="btn btn-orange btn-sm">
                <Send size={14} /> {submittingTicket ? 'Submitting...' : 'Submit Unlock Request'}
              </button>
            </form>

            {tickets.length > 0 && (
              <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--nise-border)' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>Your Support & Unlock Tickets</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {tickets.map((t) => (
                    <div key={t.id} style={{ padding: 12, borderRadius: 8, background: '#F8FAFC', border: '1px solid var(--nise-border)', fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                        <strong>
                          <code>{t.ticket_number}</code> •{' '}
                          {t.category === 'COURSE_CHANGE'
                            ? `Course Change → ${t.requested_course_track}`
                            : 'Device Unlock'}{' '}
                          • {new Date(t.created_at).toLocaleString()}
                        </strong>
                        <span
                          className={`badge ${
                            t.status === 'RESOLVED' ? 'badge-green' : t.status === 'REJECTED' ? 'badge-red' : 'badge-orange'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <div style={{ color: '#334155' }}>{t.reason}</div>
                      {t.admin_notes && (
                        <div style={{ marginTop: 6, fontSize: 12, color: '#4D0AA4', fontWeight: 600 }}>
                          <ShieldCheck size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                          Admin Note: {t.admin_notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
