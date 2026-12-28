import { useState } from 'react';
import { RefreshCw, Send, Clock, CheckCircle2, XCircle, X } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { COURSE_OPTIONS, extractCourseCode } from '../utils/courses.js';

export default function CourseChangeBox({ initialTickets = [], onSubmitted, compact = false }) {
  const { user, reloadUser } = useAuth();
  const [open, setOpen] = useState(false);
  const currentCode = extractCourseCode(user?.course_track);
  const availableTargets = COURSE_OPTIONS.filter((c) => c.code !== currentCode);
  const [targetCourse, setTargetCourse] = useState(availableTargets[0]?.value || COURSE_OPTIONS[0].value);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  if (!user || user.role === 'admin') return null;

  const courseTickets = (initialTickets || []).filter((t) => t.category === 'COURSE_CHANGE');
  const openTicket = courseTickets.find((t) => t.status === 'OPEN' || t.status === 'IN_REVIEW');
  const currentCourseOpt = COURSE_OPTIONS.find((c) => c.code === currentCode);
  const displayCourse = currentCourseOpt ? currentCourseOpt.label : user.course_track || 'Not Assigned';

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest('/support/course-change-ticket', {
        method: 'POST',
        body: JSON.stringify({
          requestedCourseTrack: targetCourse,
          reason
        })
      });
      setFeedback({ type: 'success', text: res.message });
      setReason('');
      setOpen(false);
      await reloadUser?.();
      onSubmitted?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="card"
      style={{
        padding: compact ? '12px 16px' : '16px 20px',
        marginBottom: 18,
        background: '#FAF5FF',
        border: '1px solid #DDD6FE'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 13.5, color: '#1E293B' }}>
          <span style={{ fontWeight: 700, color: 'var(--nise-purple)' }}>Selected Course:</span>{' '}
          <strong>{displayCourse}</strong>
          <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--nise-muted)' }}>
            (Only resources matching your selected course are shown)
          </span>
        </div>

        {!openTicket ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setFeedback(null);
              if (!availableTargets.some((c) => c.value === targetCourse)) {
                setTargetCourse(availableTargets[0]?.value || COURSE_OPTIONS[0].value);
              }
              setOpen((v) => !v);
            }}
          >
            {open ? <X size={14} /> : <RefreshCw size={14} />}
            {open ? 'Cancel' : 'Selected wrong course? Request Change'}
          </button>
        ) : (
          <span className="badge badge-orange" style={{ fontSize: 12 }}>
            <Clock size={12} /> Course Change Pending ({openTicket.ticket_number}: {openTicket.requested_course_track})
          </span>
        )}
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`} style={{ marginTop: 10, marginBottom: 0 }}>
          {feedback.text}
        </div>
      )}

      {open && !openTicket && (
        <form onSubmit={handleSubmit} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #DDD6FE' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Correct Course to Switch To</label>
              <select className="form-select" value={targetCourse} onChange={(e) => setTargetCourse(e.target.value)} required>
                {availableTargets.map((c) => (
                  <option key={c.code} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Reason for Course Change Request</label>
              <input
                className="form-input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Selected wrong course during registration, enrolled in FR."
                minLength={8}
                required
              />
            </div>
          </div>
          <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm">
              <Send size={13} /> {busy ? 'Submitting...' : 'Submit for Admin Approval'}
            </button>
          </div>
        </form>
      )}

      {!open && courseTickets.length > 0 && !openTicket && (
        <div style={{ marginTop: 8, fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {courseTickets[0].status === 'RESOLVED' ? (
            <CheckCircle2 size={13} color="#15803D" />
          ) : (
            <XCircle size={13} color="#B91C1C" />
          )}
          <span>
            Last request ({courseTickets[0].ticket_number} → {courseTickets[0].requested_course_track}):{' '}
            <strong>{courseTickets[0].status}</strong>
            {courseTickets[0].admin_notes ? ` — ${courseTickets[0].admin_notes}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
