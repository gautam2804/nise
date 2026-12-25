import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileText, RotateCcw, Phone, Mail, MapPin, Clock, TicketCheck, Send, MessageSquare } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

function PolicyShell({ title, badge, Icon, children }) {
  return (
    <div className="container" style={{ paddingTop: 34, maxWidth: 880 }}>
      <div className="card" style={{ padding: 32, borderTop: '5px solid var(--nise-purple)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <Icon size={22} color="#4D0AA4" />
          <span className="badge badge-purple">{badge}</span>
        </div>
        <h1 style={{ margin: '0 0 18px', fontSize: 28, fontWeight: 800 }}>{title}</h1>
        <div style={{ fontSize: 14.5, color: '#334155', lineHeight: 1.8 }}>{children}</div>
        <div style={{ marginTop: 26, paddingTop: 16, borderTop: '1px solid var(--nise-border)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/catalog" className="btn btn-primary btn-sm">Browse Catalog</Link>
          <Link to="/contact" className="btn btn-outline btn-sm">Contact Support</Link>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PolicyShell title="Privacy Policy" badge="NISE Legal & Compliance" Icon={ShieldCheck}>
      <p>
        <strong>National Institute of Skill Education (NISE)</strong> respects your privacy and is committed to protecting the personal data of students, candidates, and corporate learners using the NISE Digital Knowledge Platform.
      </p>
      <h3>1. Information We Collect</h3>
      <ul>
        <li>Account registration details: Full Name, Email Address, Mobile Number, City, and selected Course Track.</li>
        <li>Order & transaction references processed securely via <strong>Razorpay</strong> (we never store raw card numbers, CVV, or UPI PINs on NISE servers).</li>
        <li>Digital Rights Management (DRM) access logs: Active browser session count, license verification timestamps, and dynamic watermark identifiers to prevent unauthorized redistribution.</li>
      </ul>
      <h3>2. How We Use Information</h3>
      <p>
        Your information is used strictly to deliver purchased digital study materials, verify mock test eligibility, enforce single-student DRM licensing, and provide customer support.
      </p>
      <h3>3. Data Security & Contact</h3>
      <p>
        For privacy inquiries or data correction requests, contact us at <strong>info@niseskill.com</strong> or call <strong>+91 9858616158</strong>.
      </p>
    </PolicyShell>
  );
}

export function TermsPage() {
  return (
    <PolicyShell title="Terms & Conditions" badge="NISE User Agreement" Icon={FileText}>
      <p>
        By registering or purchasing digital educational materials or mock tests on the <strong>NISE Digital Knowledge Platform</strong>, you agree to the following terms:
      </p>
      <h3>1. Single-User DRM License</h3>
      <ul>
        <li>All textbooks, handouts, training PPTs, checklists, SOPs, and question banks are licensed for <strong>individual personal study only</strong>.</li>
        <li>Purchased resources are streamed through NISE&apos;s DRM-protected online reader with dynamic student watermarks and device-session limits.</li>
        <li>Copying, screen-recording, printing, sharing login credentials, or redistributing NISE materials in any form is strictly prohibited and may result in license revocation without refund.</li>
      </ul>
      <h3>2. Pricing & Validity</h3>
      <p>
        All prices are listed in Indian Rupees (INR ₹). Each material license remains active for the validity period displayed on its product page (typically 180–365 days).
      </p>
      <h3>3. Governing Law</h3>
      <p>
        These terms are governed by the laws of India, with jurisdiction in Mumbai, Maharashtra.
      </p>
    </PolicyShell>
  );
}

export function RefundPolicyPage() {
  return (
    <PolicyShell title="Refund & Cancellation Policy" badge="NISE Billing Policy" Icon={RotateCcw}>
      <p>
        Because the NISE Digital Knowledge Platform provides instant digital access to DRM-protected study books, training decks, and question banks:
      </p>
      <h3>1. Digital Study Materials</h3>
      <ul>
        <li>Free sample previews are provided before purchase so students can inspect content quality prior to paying.</li>
        <li>Once payment is verified and a digital resource is unlocked in <strong>My Library</strong>, orders are generally <strong>non-refundable and non-cancellable</strong>.</li>
      </ul>
      <h3>2. Duplicate Payments & Technical Failures</h3>
      <ul>
        <li>If an amount is debited from your bank/UPI account due to a network error without unlocking your library, or if you were charged twice for the same order, please email your Order Number and Razorpay Payment ID to <strong>info@niseskill.com</strong> within 48 hours.</li>
        <li>Verified duplicate or failed-unlock payments are refunded to the original payment source within <strong>5–7 business days</strong> via Razorpay.</li>
      </ul>
    </PolicyShell>
  );
}

export function ContactSupportPage() {
  const { user } = useAuth();
  const [formTab, setFormTab] = useState('contact'); // 'contact' | 'unlock'

  const [contactForm, setContactForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    city: '',
    subject: 'Course & Material Enquiry',
    message: ''
  });
  const [unlockForm, setUnlockForm] = useState({
    studentCode: '',
    email: '',
    mobile: '',
    reason: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    if (user) {
      setContactForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.full_name || '',
        email: prev.email || user.email || '',
        mobile: prev.mobile || user.mobile || '',
        city: prev.city || user.city || ''
      }));
      setUnlockForm((prev) => ({
        ...prev,
        studentCode: prev.studentCode || user.student_code || '',
        email: prev.email || user.email || '',
        mobile: prev.mobile || user.mobile || ''
      }));
    }
  }, [user]);

  async function handleContactSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const data = await apiRequest('/support/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm)
      });
      setStatusMsg({ type: 'success', text: data.message });
      setContactForm((prev) => ({
        ...prev,
        subject: 'Course & Material Enquiry',
        message: ''
      }));
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnlockSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const data = await apiRequest('/support/device-unlock-ticket', {
        method: 'POST',
        body: JSON.stringify({
          ...unlockForm,
          category: 'DEVICE_UNLOCK'
        })
      });
      setStatusMsg({ type: 'success', text: data.message });
      setUnlockForm((prev) => ({ ...prev, reason: '' }));
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PolicyShell title="Contact & Student Support" badge="National Institute of Skill Education" Icon={Phone}>
      <p>
        Have questions about study materials, admissions, mock tests, payments, or locked devices? Send a message directly to <strong>info@niseskill.com</strong> or reach our Mumbai support team:
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginTop: 18 }}>
        <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 12, border: '1px solid var(--nise-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--nise-purple)', marginBottom: 6 }}>
            <MapPin size={16} /> Institute Address
          </div>
          <div>National Institute of Skill Education (NISE), Mumbai, Maharashtra, India</div>
        </div>
        <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 12, border: '1px solid var(--nise-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--nise-purple)', marginBottom: 6 }}>
            <Phone size={16} /> Phone &amp; WhatsApp
          </div>
          <div><a href="tel:+919858616158" style={{ color: 'var(--nise-purple)', fontWeight: 600 }}>+91 9858616158</a></div>
          <div><a href="tel:+919930200205" style={{ color: 'var(--nise-purple)', fontWeight: 600 }}>+91 9930200205</a></div>
        </div>
        <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 12, border: '1px solid var(--nise-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--nise-purple)', marginBottom: 6 }}>
            <Mail size={16} /> Support Email
          </div>
          <div>
            <a href="mailto:info@niseskill.com" style={{ color: 'var(--nise-purple)', fontWeight: 600 }}>
              info@niseskill.com
            </a>
          </div>
        </div>
        <div style={{ background: '#F8FAFC', padding: 16, borderRadius: 12, border: '1px solid var(--nise-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--nise-purple)', marginBottom: 6 }}>
            <Clock size={16} /> Support Hours
          </div>
          <div>Mon–Sat: 09:00 AM – 07:00 PM IST</div>
        </div>
      </div>

      <div style={{ marginTop: 26, background: '#F8FAFC', border: '1px solid var(--nise-border)', borderRadius: 14, padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 17, color: '#0F172A' }}>
            {formTab === 'contact' ? <MessageSquare size={19} color="#4D0AA4" /> : <TicketCheck size={19} color="#EA580C" />}
            <span>{formTab === 'contact' ? 'Send Direct Enquiry to info@niseskill.com' : 'Raise Device Unlock Support Ticket'}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => { setFormTab('contact'); setStatusMsg(null); }}
              className={`btn btn-sm ${formTab === 'contact' ? 'btn-primary' : 'btn-ghost'}`}
            >
              Contact Us Form
            </button>
            <button
              type="button"
              onClick={() => { setFormTab('unlock'); setStatusMsg(null); }}
              className={`btn btn-sm ${formTab === 'unlock' ? 'btn-orange' : 'btn-ghost'}`}
            >
              Device Unlock Ticket
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className={`alert ${statusMsg.type === 'success' ? 'alert-success' : 'alert-error'}`}>
            {statusMsg.text}
          </div>
        )}

        {formTab === 'contact' ? (
          <form onSubmit={handleContactSubmit}>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Full Name *</label>
                <input
                  className="form-input"
                  value={contactForm.fullName}
                  onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })}
                  placeholder="Enter your full name"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  className="form-input"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="you@example.com"
                  required
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Mobile / WhatsApp Number *</label>
                <input
                  className="form-input"
                  value={contactForm.mobile}
                  onChange={(e) => setContactForm({ ...contactForm, mobile: e.target.value })}
                  placeholder="10-digit mobile number"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">City</label>
                <input
                  className="form-input"
                  value={contactForm.city}
                  onChange={(e) => setContactForm({ ...contactForm, city: e.target.value })}
                  placeholder="e.g. Mumbai"
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Enquiry Subject *</label>
              <select
                className="form-select"
                value={contactForm.subject}
                onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
              >
                <option value="Course & Material Enquiry">Course &amp; Study Material Enquiry</option>
                <option value="Mock Test Support">MCQ Mock Test Support</option>
                <option value="Payment / Billing Help">Payment / Razorpay Help</option>
                <option value="Corporate / Bulk Licenses">Corporate / Bulk Licenses</option>
                <option value="General Support">General Support</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Message *</label>
              <textarea
                className="form-input"
                rows={4}
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder="Write your question or support request here (delivered directly to info@niseskill.com)..."
                required
              />
            </div>
            <button type="submit" disabled={submitting} className="btn btn-primary btn-sm">
              <Send size={14} /> {submitting ? 'Sending to info@niseskill.com...' : 'Send Message to info@niseskill.com'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleUnlockSubmit}>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--nise-muted)' }}>
              If you logged in on a wrong device by mistake or changed your phone/laptop, verify your registered student details below to notify <strong>info@niseskill.com</strong> and request Admin unlock.
            </p>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Registered Email *</label>
                <input
                  type="email"
                  className="form-input"
                  value={unlockForm.email}
                  onChange={(e) => setUnlockForm({ ...unlockForm, email: e.target.value })}
                  placeholder="student@example.com"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Registered Mobile Number *</label>
                <input
                  className="form-input"
                  value={unlockForm.mobile}
                  onChange={(e) => setUnlockForm({ ...unlockForm, mobile: e.target.value })}
                  placeholder="10-digit mobile"
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Student ID (optional, e.g. NISE-100001)</label>
              <input
                className="form-input"
                value={unlockForm.studentCode}
                onChange={(e) => setUnlockForm({ ...unlockForm, studentCode: e.target.value })}
                placeholder="NISE-XXXXXX"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Reason for Unlock Request *</label>
              <textarea
                className="form-input"
                rows={3}
                value={unlockForm.reason}
                onChange={(e) => setUnlockForm({ ...unlockForm, reason: e.target.value })}
                placeholder="Explain which device was logged in by mistake or why you need a device reset."
                required
              />
            </div>
            <button type="submit" disabled={submitting} className="btn btn-orange btn-sm">
              <Send size={14} /> {submitting ? 'Submitting Ticket...' : 'Submit Device Unlock Ticket'}
            </button>
          </form>
        )}
      </div>
    </PolicyShell>
  );
}
