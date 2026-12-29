import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderTree,
  BookOpen,
  ShoppingBag,
  Users,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShieldOff,
  CalendarPlus,
  Pencil,
  Check,
  X,
  TicketCheck,
  Unlock,
  Lock,
  Award,
  Trash2,
  Database,
  Download
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ADIS_SUBJECTS, SEMESTER_OPTIONS, formatSubjectOption } from '../utils/courses.js';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [section, setSection] = useState('dashboard');
  const [dash, setDash] = useState(null);
  const [categories, setCategories] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderMethodFilter, setOrderMethodFilter] = useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState('ALL');
  const [customers, setCustomers] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [ticketNotes, setTicketNotes] = useState({});
  const [exams, setExams] = useState([]);
  const [examPerformance, setExamPerformance] = useState(null);
  const [perfSearch, setPerfSearch] = useState('');
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [examQuestions, setExamQuestions] = useState([]);
  const [statusMsg, setStatusMsg] = useState(null);

  const [newMat, setNewMat] = useState({
    category_id: '',
    title: '',
    short_description: '',
    pillar: 'BOTH',
    msbte_course: 'ADIS',
    semester: 'Semester II',
    subject_code: '',
    material_type: 'PDF Book',
    price_inr: '299',
    preview_pages: '10',
    license_days: '365',
    is_featured: false
  });
  const [pdfFile, setPdfFile] = useState(null);
  const fileInputRef = useRef(null);
  const [editingMat, setEditingMat] = useState(null);
  const [editingPdfFile, setEditingPdfFile] = useState(null);
  const editFileInputRef = useRef(null);

  const [newQuestion, setNewQuestion] = useState({
    question_text: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
    explanation: ''
  });

  async function loadAll() {
    try {
      const [dRes, cRes, mRes, oRes, cuRes, eRes, tRes, pRes] = await Promise.all([
        apiRequest('/admin/dashboard'),
        apiRequest('/admin/categories'),
        apiRequest('/admin/materials'),
        apiRequest('/admin/orders'),
        apiRequest('/admin/customers'),
        apiRequest('/admin/exams'),
        apiRequest('/admin/tickets'),
        apiRequest('/admin/exam-results')
      ]);
      setDash(dRes);
      setCategories(cRes.categories || []);
      setMaterials(mRes.materials || []);
      setOrders(oRes.orders || []);
      setCustomers(cuRes.customers || []);
      setLicenses(cuRes.licenses || []);
      setExams(eRes.exams || []);
      setTickets(tRes.tickets || []);
      setExamPerformance(pRes || null);
      if (cRes.categories?.length && !newMat.category_id) {
        setNewMat((prev) => ({ ...prev, category_id: String(cRes.categories[0].id) }));
      }
      if (eRes.exams?.length && !selectedExamId) {
        setSelectedExamId(eRes.exams[0].id);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  useEffect(() => {
    if (user?.role === 'admin') loadAll();
  }, [user]);

  useEffect(() => {
    if (selectedExamId && user?.role === 'admin') {
      apiRequest(`/admin/exams/${selectedExamId}/questions`)
        .then((d) => setExamQuestions(d.questions || []))
        .catch(() => {});
    }
  }, [selectedExamId, user]);

  async function handleCreateMaterial(e) {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const fd = new FormData();
      Object.entries(newMat).forEach(([k, v]) => fd.append(k, String(v)));
      if (pdfFile) fd.append('pdfFile', pdfFile);

      await apiRequest('/admin/materials', { method: 'POST', body: fd });
      setStatusMsg({ type: 'success', text: 'Material created and protected PDF stored!' });
      setNewMat((prev) => ({ ...prev, title: '', short_description: '' }));
      setPdfFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadAll();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  async function handleResetDevices(customerId) {
    const res = await apiRequest(`/admin/customers/${customerId}/reset-devices`, { method: 'POST' });
    setStatusMsg({ type: 'success', text: res.message || 'All locked devices reset for customer.' });
    loadAll();
  }

  async function handleUnlockSingleDevice(customerId, deviceId) {
    const res = await apiRequest(`/admin/customers/${customerId}/unlock-device/${deviceId}`, { method: 'POST' });
    setStatusMsg({ type: 'success', text: res.message || 'Selected device unlocked.' });
    loadAll();
  }

  async function handleResolveTicket(ticketId, { action, unlockMode = 'ALL', targetDeviceId = null }) {
    try {
      await apiRequest(`/admin/tickets/${ticketId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          unlockMode,
          targetDeviceId,
          adminNotes: ticketNotes[ticketId] || ''
        })
      });
      setStatusMsg({
        type: 'success',
        text:
          action === 'REJECT'
            ? 'Ticket rejected.'
            : action === 'APPROVE_COURSE_CHANGE'
            ? 'Course change approved and student profile updated!'
            : action === 'RESOLVE_ONLY'
            ? 'Enquiry marked resolved.'
            : 'Device slot unlocked and ticket resolved!'
      });
      loadAll();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  async function handlePurgeOldExamRecords() {
    try {
      const res = await apiRequest('/admin/exam-results/purge-old', { method: 'DELETE' });
      setStatusMsg({ type: 'success', text: res.message });
      loadAll();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  async function handleLicenseAction(licenseId, payload) {
    await apiRequest(`/admin/licenses/${licenseId}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    setStatusMsg({ type: 'success', text: 'License updated.' });
    loadAll();
  }

  async function handleSaveMaterialEdit(e) {
    if (e) e.preventDefault();
    if (!editingMat) return;
    try {
      const fd = new FormData();
      fd.append('title', editingMat.title);
      fd.append('category_id', String(editingMat.category_id));
      fd.append('pillar', editingMat.pillar);
      fd.append('msbte_course', editingMat.msbte_course);
      fd.append('semester', editingMat.semester || '');
      fd.append('subject_code', editingMat.subject_code || '');
      fd.append('material_type', editingMat.material_type);
      fd.append('price_inr', String(Number(editingMat.price_inr)));
      fd.append('preview_pages', String(Number(editingMat.preview_pages || 5)));
      fd.append('license_days', String(Number(editingMat.license_days)));
      fd.append('short_description', editingMat.short_description || '');
      fd.append('is_active', editingMat.is_active ? '1' : '0');
      if (editingPdfFile) {
        fd.append('pdfFile', editingPdfFile);
      }

      await apiRequest(`/admin/materials/${editingMat.id}`, {
        method: 'PUT',
        body: fd
      });
      setStatusMsg({
        type: 'success',
        text: editingPdfFile
          ? 'Material updated and new PDF uploaded successfully!'
          : 'Material updated successfully!'
      });
      setEditingMat(null);
      setEditingPdfFile(null);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
      loadAll();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  async function handleAddQuestion(e) {
    e.preventDefault();
    if (!selectedExamId) return;
    try {
      await apiRequest(`/admin/exams/${selectedExamId}/questions`, {
        method: 'POST',
        body: JSON.stringify(newQuestion)
      });
      setStatusMsg({ type: 'success', text: 'MCQ added to Mock Test.' });
      setNewQuestion({
        question_text: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'A',
        explanation: ''
      });
      const d = await apiRequest(`/admin/exams/${selectedExamId}/questions`);
      setExamQuestions(d.questions || []);
      loadAll();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="container" style={{ padding: '52px 20px', maxWidth: 540 }}>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px' }}>Admin Access Required</h2>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 20 }}>
            Sign in with the Admin account (<code>admin@niseskill.com</code>) to manage materials, pricing, DRM licenses, and mock tests.
          </p>
          <Link to="/login?redirect=/admin" className="btn btn-primary">Go to Login</Link>
        </div>
      </div>
    );
  }

  const openTicketCount = tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_REVIEW').length;

  const NAV = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'tickets', label: `Unlock Tickets${openTicketCount ? ` (${openTicketCount})` : ''}`, Icon: TicketCheck },
    { id: 'materials', label: 'Materials & PDF Upload', Icon: BookOpen },
    { id: 'categories', label: 'Categories (16)', Icon: FolderTree },
    { id: 'orders', label: 'Orders & Payments', Icon: ShoppingBag },
    { id: 'customers', label: 'Customers & DRM', Icon: Users },
    { id: 'performance', label: 'Student Performance', Icon: Award },
    { id: 'exams', label: 'Mock Tests & MCQs', Icon: ClipboardCheck }
  ];

  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <div className="admin-layout">
        {/* Sidebar matching Slide 9 */}
        <aside className="card" style={{ padding: 14, background: '#11183D', color: '#fff' }}>
          <div style={{ padding: '8px 10px 14px', borderBottom: '1px solid rgba(255,255,255,0.12)', marginBottom: 10 }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>NISE ADMIN</div>
            <div style={{ fontSize: 11.5, color: '#FDBA74' }}>Content & DRM Control</div>
          </div>
          <div className="admin-nav-list">
            {NAV.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontWeight: 600,
                  fontSize: 13.5,
                  background: section === id ? 'var(--nise-purple)' : 'transparent',
                  color: section === id ? '#fff' : '#CBD5E1'
                }}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Content */}
        <div>
          {statusMsg && (
            <div className={`alert ${statusMsg.type === 'success' ? 'alert-success' : 'alert-error'}`}>
              {statusMsg.text}
            </div>
          )}

          {section === 'dashboard' && dash && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, marginBottom: 22 }}>
                {[
                  { label: 'Categories', val: dash.kpis.categories },
                  { label: 'Materials', val: dash.kpis.materials },
                  { label: 'Paid Orders', val: dash.kpis.orders },
                  { label: 'Total Sales', val: `₹${dash.kpis.sales}` },
                  { label: 'Students', val: dash.kpis.students },
                  { label: 'Active Licenses', val: dash.kpis.activeLicenses },
                  { label: 'Open Unlock Tickets', val: dash.kpis.openTickets ?? openTicketCount }
                ].map((kpi) => (
                  <div key={kpi.label} className="card" style={{ padding: 16 }}>
                    <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>{kpi.label}</div>
                    <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--nise-purple)', marginTop: 4 }}>{kpi.val}</div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 20, marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Recent Materials</h3>
                  <button type="button" onClick={() => setSection('materials')} className="btn btn-orange btn-sm">
                    <Plus size={15} /> Add Material
                  </button>
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                        <th style={{ padding: 8 }}>Title</th>
                        <th style={{ padding: 8 }}>Category</th>
                        <th style={{ padding: 8 }}>Track</th>
                        <th style={{ padding: 8 }}>Pages</th>
                        <th style={{ padding: 8 }}>Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dash.recentMaterials.map((m) => (
                        <tr key={m.id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                          <td style={{ padding: 8, fontWeight: 600 }}>{m.title}</td>
                          <td style={{ padding: 8 }}>{m.category_name}</td>
                          <td style={{ padding: 8 }}>{m.pillar}{m.msbte_course !== 'NONE' ? ` (${m.msbte_course})` : ''}</td>
                          <td style={{ padding: 8 }}>{m.page_count}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: 'var(--nise-purple)' }}>₹{Number(m.price_inr).toFixed(0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card" style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 12px' }}>Live DRM Reader Audit Trail</h3>
                <div style={{ fontSize: 13, color: 'var(--nise-muted)' }}>
                  {dash.recentReaderLogs.length === 0 ? 'No reader views logged yet.' : dash.recentReaderLogs.map((l) => (
                    <div key={l.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--nise-border)' }}>
                      <strong>{l.full_name}</strong> ({l.student_code}) viewed <strong>{l.material_title}</strong> — Page {l.page_number} • {new Date(l.accessed_at).toLocaleString()}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {section === 'materials' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <form onSubmit={handleCreateMaterial} className="card" style={{ padding: 22 }}>
                <h3 style={{ margin: '0 0 14px' }}>Add New DRM-Protected Material</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <select className="form-select" value={newMat.category_id} onChange={(e) => setNewMat({ ...newMat, category_id: e.target.value })}>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Title</label>
                    <input className="form-input" value={newMat.title} onChange={(e) => setNewMat({ ...newMat, title: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Pillar</label>
                    <select className="form-select" value={newMat.pillar} onChange={(e) => setNewMat({ ...newMat, pillar: e.target.value })}>
                      <option value="BOTH">Both (MSBTE + Industries)</option>
                      <option value="MSBTE">MSBTE Academic</option>
                      <option value="INDUSTRIES">Industries Knowledge</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">MSBTE Course</label>
                    <select className="form-select" value={newMat.msbte_course} onChange={(e) => setNewMat({ ...newMat, msbte_course: e.target.value })}>
                      <option value="ADIS">ADIS — Advanced Diploma in Industrial Safety</option>
                      <option value="FR">FR — Fire & Safety</option>
                      <option value="FS">FS — Industrial Safety</option>
                      <option value="EZ">EZ — Environmental Engg.</option>
                      <option value="NONE">None / General</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Semester</label>
                    {newMat.msbte_course === 'ADIS' ? (
                      <select
                        className="form-select"
                        value={newMat.semester}
                        onChange={(e) => {
                          const nextSem = e.target.value;
                          const firstSub = ADIS_SUBJECTS.find((s) => s.semester === nextSem)?.code || '';
                          setNewMat({ ...newMat, semester: nextSem, subject_code: firstSub });
                        }}
                      >
                        {SEMESTER_OPTIONS.map((sem) => (
                          <option key={sem} value={sem}>{sem}</option>
                        ))}
                      </select>
                    ) : (
                      <input className="form-input" value={newMat.semester} onChange={(e) => setNewMat({ ...newMat, semester: e.target.value })} placeholder="e.g. Semester I / II" />
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Subject</label>
                    {newMat.msbte_course === 'ADIS' ? (
                      <select
                        className="form-select"
                        value={newMat.subject_code}
                        onChange={(e) => setNewMat({ ...newMat, subject_code: e.target.value })}
                      >
                        <option value="">-- Select ADIS Subject --</option>
                        {ADIS_SUBJECTS.filter((s) => !newMat.semester || s.semester === newMat.semester).map((s) => (
                          <option key={s.code} value={s.code}>{formatSubjectOption(s.code)}</option>
                        ))}
                      </select>
                    ) : (
                      <input className="form-input" value={newMat.subject_code} onChange={(e) => setNewMat({ ...newMat, subject_code: e.target.value })} placeholder="e.g. 28214" />
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Material Type</label>
                    <input className="form-input" value={newMat.material_type} onChange={(e) => setNewMat({ ...newMat, material_type: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Price (INR ₹)</label>
                    <input type="number" className="form-input" value={newMat.price_inr} onChange={(e) => setNewMat({ ...newMat, price_inr: e.target.value })} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">License Validity (Days)</label>
                    <input type="number" className="form-input" value={newMat.license_days} onChange={(e) => setNewMat({ ...newMat, license_days: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Upload PDF (books / exported PPT)</label>
                    <input ref={fileInputRef} type="file" accept=".pdf" className="form-input" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} required />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Short Description</label>
                  <input className="form-input" value={newMat.short_description} onChange={(e) => setNewMat({ ...newMat, short_description: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-primary">Save & Protect Material</button>
              </form>

              {editingMat && (
                <form onSubmit={handleSaveMaterialEdit} className="card" style={{ padding: 22, borderTop: '4px solid var(--nise-orange)', background: '#FFFBF5' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                    <h3 style={{ margin: 0 }}>Edit Material #{editingMat.id} — {editingMat.title}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMat(null);
                        setEditingPdfFile(null);
                        if (editFileInputRef.current) editFileInputRef.current.value = '';
                      }}
                      className="btn btn-ghost btn-sm"
                    >
                      <X size={15} /> Close
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div className="form-group">
                      <label className="form-label">Title</label>
                      <input className="form-input" value={editingMat.title} onChange={(e) => setEditingMat({ ...editingMat, title: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Category</label>
                      <select className="form-select" value={editingMat.category_id} onChange={(e) => setEditingMat({ ...editingMat, category_id: e.target.value })}>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Course</label>
                      <select className="form-select" value={editingMat.msbte_course || 'ADIS'} onChange={(e) => setEditingMat({ ...editingMat, msbte_course: e.target.value })}>
                        <option value="ADIS">ADIS — Advanced Diploma in Industrial Safety</option>
                        <option value="FR">FR — Fire & Safety</option>
                        <option value="FS">FS — Industrial Safety</option>
                        <option value="EZ">EZ — Environmental Engg.</option>
                        <option value="NONE">None / General</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Semester</label>
                      {editingMat.msbte_course === 'ADIS' ? (
                        <select className="form-select" value={editingMat.semester || 'Semester II'} onChange={(e) => setEditingMat({ ...editingMat, semester: e.target.value })}>
                          {SEMESTER_OPTIONS.map((sem) => (
                            <option key={sem} value={sem}>{sem}</option>
                          ))}
                        </select>
                      ) : (
                        <input className="form-input" value={editingMat.semester || ''} onChange={(e) => setEditingMat({ ...editingMat, semester: e.target.value })} />
                      )}
                    </div>
                    <div className="form-group">
                      <label className="form-label">Subject</label>
                      {editingMat.msbte_course === 'ADIS' ? (
                        <select className="form-select" value={editingMat.subject_code || ''} onChange={(e) => setEditingMat({ ...editingMat, subject_code: e.target.value })}>
                          <option value="">-- Select ADIS Subject --</option>
                          {ADIS_SUBJECTS.filter((s) => !editingMat.semester || s.semester === editingMat.semester).map((s) => (
                            <option key={s.code} value={s.code}>{formatSubjectOption(s.code)}</option>
                          ))}
                        </select>
                      ) : (
                        <input className="form-input" value={editingMat.subject_code || ''} onChange={(e) => setEditingMat({ ...editingMat, subject_code: e.target.value })} />
                      )}
                    </div>
                    <div className="form-group">
                      <label className="form-label">Material Type</label>
                      <input className="form-input" value={editingMat.material_type} onChange={(e) => setEditingMat({ ...editingMat, material_type: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Price (INR ₹)</label>
                      <input type="number" className="form-input" value={editingMat.price_inr} onChange={(e) => setEditingMat({ ...editingMat, price_inr: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Preview Pages</label>
                      <input type="number" className="form-input" value={editingMat.preview_pages} onChange={(e) => setEditingMat({ ...editingMat, preview_pages: e.target.value })} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">License Validity (Days)</label>
                      <input type="number" className="form-input" value={editingMat.license_days} onChange={(e) => setEditingMat({ ...editingMat, license_days: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Visibility Status</label>
                      <select className="form-select" value={editingMat.is_active ? '1' : '0'} onChange={(e) => setEditingMat({ ...editingMat, is_active: e.target.value === '1' })}>
                        <option value="1">Active (Visible in Storefront)</option>
                        <option value="0">Hidden</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Replace / Upload New PDF (Optional)</label>
                      <input
                        ref={editFileInputRef}
                        type="file"
                        accept=".pdf"
                        className="form-input"
                        onChange={(e) => setEditingPdfFile(e.target.files?.[0] || null)}
                      />
                      <div style={{ fontSize: 11.5, color: 'var(--nise-muted)' }}>
                        Current file: <code>{editingMat.file_path}</code> ({editingMat.page_count} pages)
                      </div>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Short Description</label>
                    <input className="form-input" value={editingMat.short_description || ''} onChange={(e) => setEditingMat({ ...editingMat, short_description: e.target.value })} />
                  </div>

                  <div style={{ display: 'flex', gap: 10 }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      <Check size={15} /> Save Material Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMat(null);
                        setEditingPdfFile(null);
                        if (editFileInputRef.current) editFileInputRef.current.value = '';
                      }}
                      className="btn btn-ghost btn-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 12px' }}>All Materials ({materials.length})</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>ID</th>
                      <th style={{ padding: 8 }}>Title</th>
                      <th style={{ padding: 8 }}>Category</th>
                      <th style={{ padding: 8 }}>Pages</th>
                      <th style={{ padding: 8 }}>Price</th>
                      <th style={{ padding: 8 }}>License</th>
                      <th style={{ padding: 8 }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materials.map((m) => (
                      <tr key={m.id} style={{ borderBottom: '1px solid var(--nise-border)', background: editingMat?.id === m.id ? '#FFFBF5' : 'transparent' }}>
                        <td style={{ padding: 8 }}>{m.id}</td>
                        <td style={{ padding: 8, fontWeight: 600 }}>
                          {m.title}
                          <div style={{ fontSize: 11.5, color: 'var(--nise-muted)' }}>{m.file_path}</div>
                        </td>
                        <td style={{ padding: 8 }}>{m.category_code} {m.category_name}</td>
                        <td style={{ padding: 8 }}>{m.page_count}</td>
                        <td style={{ padding: 8 }}>₹{Number(m.price_inr).toFixed(0)}</td>
                        <td style={{ padding: 8 }}>{m.license_days} days</td>
                        <td style={{ padding: 8 }}>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPdfFile(null);
                              if (editFileInputRef.current) editFileInputRef.current.value = '';
                              setEditingMat({
                                id: m.id,
                                category_id: m.category_id,
                                title: m.title,
                                pillar: m.pillar,
                                msbte_course: m.msbte_course,
                                semester: m.semester || '',
                                subject_code: m.subject_code || '',
                                material_type: m.material_type,
                                price_inr: m.price_inr,
                                preview_pages: m.preview_pages ?? 10,
                                license_days: m.license_days,
                                short_description: m.short_description || '',
                                is_active: Number(m.is_active) !== 0,
                                file_path: m.file_path,
                                page_count: m.page_count
                              });
                            }}
                            className="btn btn-outline btn-sm"
                          >
                            <Pencil size={13} /> Edit / Upload PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'categories' && (
            <div className="card" style={{ padding: 20 }}>
              <h3 style={{ margin: '0 0 14px' }}>4 Digital Resource Categories</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {categories.map((c) => (
                  <div key={c.id} style={{ padding: 14, borderRadius: 10, border: '1px solid var(--nise-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{c.code} {c.name}</strong>
                      <span className="badge badge-purple">{c.material_count}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--nise-muted)', marginTop: 6 }}>{c.description}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'orders' && (() => {
            const methodChoices = Array.from(new Set(orders.map((o) => String(o.payment_method || '').toUpperCase()).filter(Boolean)));
            const filteredOrders = orders.filter((o) => {
              if (orderMethodFilter !== 'ALL' && String(o.payment_method || '').toUpperCase() !== orderMethodFilter) return false;
              if (orderStatusFilter !== 'ALL' && String(o.payment_status || '').toUpperCase() !== orderStatusFilter) return false;
              if (orderSearch.trim()) {
                const q = orderSearch.toLowerCase();
                return (
                  String(o.order_number || '').toLowerCase().includes(q) ||
                  String(o.full_name || '').toLowerCase().includes(q) ||
                  String(o.student_code || '').toLowerCase().includes(q) ||
                  String(o.email || '').toLowerCase().includes(q) ||
                  String(o.gateway_txn_id || '').toLowerCase().includes(q) ||
                  String(o.payment_method_detail || '').toLowerCase().includes(q) ||
                  String(o.items_summary || '').toLowerCase().includes(q)
                );
              }
              return true;
            });

            function exportOrdersCsv() {
              const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
              const headers = [
                'Order Number',
                'Date & Time',
                'Student Name',
                'Student ID',
                'Email',
                'Mobile',
                'Materials Purchased',
                'Payment Method',
                'Payment Method Details',
                'Gateway',
                'Transaction ID',
                'Amount (INR)',
                'Payment Status'
              ];
              const rows = filteredOrders.map((o) => [
                o.order_number,
                new Date(o.created_at).toLocaleString(),
                o.full_name,
                o.student_code,
                o.email,
                o.mobile,
                o.items_summary || '',
                o.payment_method,
                o.payment_method_detail || o.payment_method,
                o.gateway || '',
                o.gateway_txn_id || '',
                Number(o.total_amount).toFixed(2),
                o.payment_status
              ]);
              const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `nise-payment-history-${new Date().toISOString().slice(0, 10)}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }

            const paidRevenue = filteredOrders
              .filter((o) => o.payment_status === 'PAID')
              .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

            return (
              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>Customer Orders &amp; Payment History ({filteredOrders.length})</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                      Filtered Paid Total: <strong>₹{paidRevenue.toFixed(0)}</strong> • Shows exact Razorpay method (Card, UPI, NetBanking, Wallet)
                    </div>
                  </div>
                  <button type="button" onClick={exportOrdersCsv} disabled={filteredOrders.length === 0} className="btn btn-primary btn-sm">
                    <Download size={14} /> Export CSV / Excel ({filteredOrders.length})
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                  <input
                    className="form-input"
                    style={{ flex: '1 1 220px', maxWidth: 320 }}
                    placeholder="Search order #, student, txn ID, card/UPI..."
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                  />
                  <select className="form-select" style={{ width: 180 }} value={orderMethodFilter} onChange={(e) => setOrderMethodFilter(e.target.value)}>
                    <option value="ALL">All Payment Methods</option>
                    {methodChoices.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <select className="form-select" style={{ width: 160 }} value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)}>
                    <option value="ALL">All Statuses</option>
                    <option value="PAID">PAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="FAILED">FAILED</option>
                  </select>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>Order # &amp; Date</th>
                      <th style={{ padding: 8 }}>Student</th>
                      <th style={{ padding: 8 }}>Materials</th>
                      <th style={{ padding: 8 }}>Payment Method &amp; Details</th>
                      <th style={{ padding: 8 }}>Txn ID</th>
                      <th style={{ padding: 8 }}>Amount</th>
                      <th style={{ padding: 8 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id} style={{ borderBottom: '1px solid var(--nise-border)', verticalAlign: 'top' }}>
                        <td style={{ padding: 8 }}>
                          <strong>{o.order_number}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--nise-muted)' }}>{new Date(o.created_at).toLocaleString()}</div>
                        </td>
                        <td style={{ padding: 8 }}>
                          <strong>{o.full_name}</strong> ({o.student_code})
                          <div style={{ fontSize: 11.5, color: 'var(--nise-muted)' }}>{o.email} • {o.mobile}</div>
                        </td>
                        <td style={{ padding: 8, maxWidth: 220, fontSize: 12.5 }}>{o.items_summary || '-'}</td>
                        <td style={{ padding: 8 }}>
                          <span className="badge badge-purple" style={{ fontSize: 11.5 }}>{o.payment_method}</span>
                          {o.payment_method_detail && o.payment_method_detail !== o.payment_method && (
                            <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>{o.payment_method_detail}</div>
                          )}
                          {o.gateway && <div style={{ fontSize: 11, color: 'var(--nise-muted)' }}>{o.gateway}</div>}
                        </td>
                        <td style={{ padding: 8 }}><code>{o.gateway_txn_id || '-'}</code></td>
                        <td style={{ padding: 8, fontWeight: 700 }}>₹{Number(o.total_amount).toFixed(0)}</td>
                        <td style={{ padding: 8 }}>
                          <span className={`badge ${o.payment_status === 'PAID' ? 'badge-green' : o.payment_status === 'PENDING' ? 'badge-orange' : 'badge-red'}`}>
                            {o.payment_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredOrders.length === 0 && (
                      <tr><td colSpan={7} style={{ padding: 18, textAlign: 'center', color: 'var(--nise-muted)' }}>No matching orders found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}

          {section === 'tickets' && (
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div>
                  <h3 style={{ margin: 0 }}>Device Unlock, Course Change &amp; Support Tickets ({tickets.length})</h3>
                  <div style={{ fontSize: 13, color: 'var(--nise-muted)' }}>
                    Review student requests for locked device resets, course selection changes, and contact enquiries.
                  </div>
                </div>
              </div>

              {tickets.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--nise-muted)' }}>
                  No device unlock tickets submitted yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {tickets.map((t) => (
                    <div key={t.id} style={{ padding: 16, borderRadius: 12, border: '1px solid var(--nise-border)', background: t.status === 'OPEN' ? '#FFFBF5' : '#F8FAFC' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <code>{t.ticket_number}</code>
                          <span className={`badge ${t.category === 'COURSE_CHANGE' ? 'badge-orange' : t.category === 'DEVICE_UNLOCK' ? 'badge-purple' : 'badge-green'}`}>
                            {t.category === 'COURSE_CHANGE' ? 'Course Change' : t.category === 'DEVICE_UNLOCK' ? 'Device Unlock' : 'Enquiry'}
                          </span>
                          <strong>{t.student_name}</strong>
                          <span className="badge badge-purple">{t.student_code || 'Unlinked'}</span>
                          <span style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>{t.email} • {t.mobile}</span>
                        </div>
                        <span className={`badge ${t.status === 'RESOLVED' ? 'badge-green' : t.status === 'REJECTED' ? 'badge-red' : 'badge-orange'}`}>
                          {t.status}
                        </span>
                      </div>

                      {t.category === 'COURSE_CHANGE' && (
                        <div style={{ padding: '8px 12px', borderRadius: 8, background: '#FAF5FF', border: '1px solid #DDD6FE', fontSize: 13, marginBottom: 8 }}>
                          <strong>Current Course:</strong> {t.current_course_track || 'Unknown'}{' '}
                          <span style={{ margin: '0 6px', fontWeight: 800 }}>→</span>
                          <strong>Requested Course:</strong> <span style={{ color: 'var(--nise-purple)', fontWeight: 700 }}>{t.requested_course_track}</span>
                        </div>
                      )}

                      <div style={{ fontSize: 13.5, color: '#0F172A', marginBottom: 8 }}>
                        <strong>Reason:</strong> {t.reason}
                      </div>

                      {t.attempted_device_label && (
                        <div style={{ fontSize: 12.5, color: '#64748B', marginBottom: 8 }}>
                          Attempted blocked browser: <code>{t.attempted_device_label}</code>
                        </div>
                      )}

                      {t.target_device_id && (
                        <div style={{ fontSize: 12.5, color: '#B45309', marginBottom: 8 }}>
                          Student requested unlock for: <strong>Slot {t.target_slot_number} — {t.target_device_label}</strong>
                        </div>
                      )}

                      {t.student_locked_devices?.length > 0 && (
                        <div style={{ background: '#fff', border: '1px solid var(--nise-border)', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                          <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748B', marginBottom: 4 }}>
                            CURRENT LOCKED DEVICES FOR THIS STUDENT:
                          </div>
                          {t.student_locked_devices.map((d) => (
                            <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, padding: '4px 0', borderTop: '1px solid #F1F5F9' }}>
                              <span>
                                <strong>Slot {d.slot_number}:</strong> {d.device_label} ({d.device_type}) — Locked {new Date(d.locked_at).toLocaleDateString()}
                              </span>
                              {t.status !== 'RESOLVED' && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => handleResolveTicket(t.id, { action: 'APPROVE_UNLOCK', unlockMode: 'TARGET', targetDeviceId: d.id })}
                                >
                                  <Unlock size={12} /> Unlock Slot {d.slot_number} & Resolve
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {t.status === 'OPEN' || t.status === 'IN_REVIEW' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <input
                            className="form-input"
                            placeholder="Optional Admin reply / verification note for student..."
                            value={ticketNotes[t.id] || ''}
                            onChange={(e) => setTicketNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          />
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {t.category === 'COURSE_CHANGE' ? (
                              <button
                                type="button"
                                onClick={() => handleResolveTicket(t.id, { action: 'APPROVE_COURSE_CHANGE' })}
                                className="btn btn-primary btn-sm"
                              >
                                <Check size={13} /> Approve &amp; Update Student Course
                              </button>
                            ) : t.category !== 'DEVICE_UNLOCK' ? (
                              <button
                                type="button"
                                onClick={() => handleResolveTicket(t.id, { action: 'RESOLVE_ONLY' })}
                                className="btn btn-primary btn-sm"
                              >
                                <Check size={13} /> Mark Enquiry Resolved
                              </button>
                            ) : (
                              <>
                                {t.target_device_id && Boolean(t.target_device_active) && (
                                  <button
                                    type="button"
                                    onClick={() => handleResolveTicket(t.id, { action: 'APPROVE_UNLOCK', unlockMode: 'TARGET', targetDeviceId: t.target_device_id })}
                                    className="btn btn-primary btn-sm"
                                  >
                                    <Unlock size={13} /> Approve & Unlock Requested Slot ({t.target_slot_number})
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleResolveTicket(t.id, { action: 'APPROVE_UNLOCK', unlockMode: 'ALL' })}
                                  className="btn btn-orange btn-sm"
                                >
                                  <RefreshCw size={13} /> Approve & Reset All Devices
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleResolveTicket(t.id, { action: 'REJECT' })}
                              className="btn btn-ghost btn-sm"
                              style={{ color: '#DC2626', borderColor: '#FCA5A5' }}
                            >
                              Reject Request
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: '#475569' }}>
                          <strong>Admin Note:</strong> {t.admin_notes || 'Processed'} • {t.resolved_at ? new Date(t.resolved_at).toLocaleString() : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'customers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 12px' }}>Registered Students & Locked DRM Devices</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>ID</th>
                      <th style={{ padding: 8 }}>Student</th>
                      <th style={{ padding: 8 }}>Track</th>
                      <th style={{ padding: 8 }}>Locked Devices</th>
                      <th style={{ padding: 8 }}>Licenses</th>
                      <th style={{ padding: 8 }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id} style={{ borderBottom: '1px solid var(--nise-border)', verticalAlign: 'top' }}>
                        <td style={{ padding: 8 }}><code>{c.student_code}</code></td>
                        <td style={{ padding: 8 }}><strong>{c.full_name}</strong><div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>{c.email} • {c.mobile}</div></td>
                        <td style={{ padding: 8 }}>{c.course_track}</td>
                        <td style={{ padding: 8 }}>
                          <div style={{ fontWeight: 700, marginBottom: 4 }}>
                            <Lock size={12} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                            {c.locked_devices_count ?? c.locked_devices?.length ?? 0} / {c.max_devices} Locked
                          </div>
                          {c.locked_devices?.map((d) => (
                            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#334155', marginBottom: 3 }}>
                              <span><strong>S{d.slot_number}:</strong> {d.device_label}</span>
                              <button
                                type="button"
                                onClick={() => handleUnlockSingleDevice(c.id, d.id)}
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '2px 6px', fontSize: 11 }}
                                title="Unlock just this device slot"
                              >
                                <Unlock size={11} /> Unlock
                              </button>
                            </div>
                          ))}
                        </td>
                        <td style={{ padding: 8 }}>{c.active_licenses}</td>
                        <td style={{ padding: 8 }}>
                          <button type="button" onClick={() => handleResetDevices(c.id)} className="btn btn-outline btn-sm">
                            <RefreshCw size={13} /> Unlock All
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 12px' }}>Active DRM Licenses (Expiry & Revocation)</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>Student</th>
                      <th style={{ padding: 8 }}>Material</th>
                      <th style={{ padding: 8 }}>Expires</th>
                      <th style={{ padding: 8 }}>Status</th>
                      <th style={{ padding: 8 }}>DRM Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {licenses.map((l) => (
                      <tr key={l.id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                        <td style={{ padding: 8 }}>{l.full_name} ({l.student_code})</td>
                        <td style={{ padding: 8 }}>{l.material_title}</td>
                        <td style={{ padding: 8 }}>{new Date(l.expires_at).toLocaleDateString()}</td>
                        <td style={{ padding: 8 }}>
                          {l.is_revoked ? <span className="badge badge-red">Revoked</span> : <span className="badge badge-green">Active</span>}
                        </td>
                        <td style={{ padding: 8, display: 'flex', gap: 6 }}>
                          <button type="button" onClick={() => handleLicenseAction(l.id, { extendDays: 30 })} className="btn btn-ghost btn-sm">
                            <CalendarPlus size={13} /> +30d
                          </button>
                          <button type="button" onClick={() => handleLicenseAction(l.id, { is_revoked: !l.is_revoked })} className="btn btn-outline btn-sm">
                            <ShieldOff size={13} /> {l.is_revoked ? 'Restore' : 'Revoke'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'performance' && examPerformance && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
                {[
                  { label: 'Submitted Tests', val: examPerformance.summary.submittedAttempts },
                  { label: 'Students Tested', val: examPerformance.summary.uniqueStudents },
                  { label: 'Passed Tests', val: examPerformance.summary.passCount },
                  { label: 'Average Score', val: `${examPerformance.summary.avgScorePercent}%` },
                  { label: 'Stored Answer Rows', val: examPerformance.summary.totalAnswerRows }
                ].map((kpi) => (
                  <div key={kpi.label} className="card" style={{ padding: 16 }}>
                    <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', fontWeight: 600 }}>{kpi.label}</div>
                    <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--nise-purple)', marginTop: 4 }}>{kpi.val}</div>
                  </div>
                ))}
              </div>

              <div
                className="card"
                style={{
                  padding: 18,
                  background: '#FFF7ED',
                  border: '1px solid #FED7AA',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#9A3412', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Database size={16} /> 6-Month Storage Retention Policy ({examPerformance.summary.retentionDays} Days)
                  </div>
                  <div style={{ fontSize: 13, color: '#7C2D12' }}>
                    Mock test records and answer rows older than 6 months are automatically purged on server startup/daily to protect database storage. Records currently past 6 months: <strong>{examPerformance.summary.olderThan6MonthsCount}</strong>.
                  </div>
                </div>
                <button type="button" onClick={handlePurgeOldExamRecords} className="btn btn-orange btn-sm">
                  <Trash2 size={14} /> Purge Records &gt; 6 Months Old
                </button>
              </div>

              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <h3 style={{ margin: '0 0 12px' }}>Student-Wise Overall Summary ({examPerformance.studentSummaries.length})</h3>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>Student ID</th>
                      <th style={{ padding: 8 }}>Name & Track</th>
                      <th style={{ padding: 8 }}>Tests Taken</th>
                      <th style={{ padding: 8 }}>Passed</th>
                      <th style={{ padding: 8 }}>Total Marks</th>
                      <th style={{ padding: 8 }}>Average %</th>
                      <th style={{ padding: 8 }}>Last Test</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examPerformance.studentSummaries.map((s) => (
                      <tr key={s.user_id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                        <td style={{ padding: 8 }}><code>{s.student_code}</code></td>
                        <td style={{ padding: 8 }}>
                          <strong>{s.full_name}</strong>
                          <div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>{s.email} • {s.course_track}</div>
                        </td>
                        <td style={{ padding: 8, fontWeight: 700 }}>{s.tests_taken} / 18</td>
                        <td style={{ padding: 8, color: '#16A34A', fontWeight: 700 }}>{s.tests_passed}</td>
                        <td style={{ padding: 8, fontWeight: 700 }}>{s.total_obtained_marks} / {s.total_max_marks}</td>
                        <td style={{ padding: 8, fontWeight: 800, color: 'var(--nise-purple)' }}>{s.avg_percent}%</td>
                        <td style={{ padding: 8 }}>{s.last_attempt_at ? new Date(s.last_attempt_at).toLocaleDateString() : '-'}</td>
                      </tr>
                    ))}
                    {examPerformance.studentSummaries.length === 0 && (
                      <tr><td colSpan={7} style={{ padding: 20, textAlign: 'center', color: 'var(--nise-muted)' }}>No submitted mock tests yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="card" style={{ padding: 20, overflowX: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>All Mock Test Records ({examPerformance.attempts.length})</h3>
                  <input
                    className="form-input"
                    style={{ maxWidth: 280 }}
                    placeholder="Filter by student name, ID, or test..."
                    value={perfSearch}
                    onChange={(e) => setPerfSearch(e.target.value)}
                  />
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--nise-border)' }}>
                      <th style={{ padding: 8 }}>Student</th>
                      <th style={{ padding: 8 }}>Mock Test</th>
                      <th style={{ padding: 8 }}>Submitted</th>
                      <th style={{ padding: 8 }}>Marks</th>
                      <th style={{ padding: 8 }}>Score %</th>
                      <th style={{ padding: 8 }}>Status</th>
                      <th style={{ padding: 8 }}>Auto-Delete</th>
                      <th style={{ padding: 8 }}>Sheet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examPerformance.attempts
                      .filter((a) => {
                        if (!perfSearch.trim()) return true;
                        const q = perfSearch.toLowerCase();
                        return (
                          a.full_name.toLowerCase().includes(q) ||
                          a.student_code.toLowerCase().includes(q) ||
                          a.exam_title.toLowerCase().includes(q) ||
                          String(a.subject_code || '').includes(q)
                        );
                      })
                      .map((a) => (
                        <tr key={a.attempt_id} style={{ borderBottom: '1px solid var(--nise-border)' }}>
                          <td style={{ padding: 8 }}>
                            <strong>{a.full_name}</strong>
                            <div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>{a.student_code}</div>
                          </td>
                          <td style={{ padding: 8 }}>{a.exam_title}</td>
                          <td style={{ padding: 8 }}>{new Date(a.submitted_at || a.started_at).toLocaleString()}</td>
                          <td style={{ padding: 8, fontWeight: 700, color: 'var(--nise-purple)' }}>{a.obtained_marks} / {a.total_marks}</td>
                          <td style={{ padding: 8, fontWeight: 700 }}>{a.score_percent}%</td>
                          <td style={{ padding: 8 }}>
                            {a.status !== 'SUBMITTED' ? (
                              <span className="badge badge-orange">IN PROGRESS</span>
                            ) : a.passed ? (
                              <span className="badge badge-green">PASSED</span>
                            ) : (
                              <span className="badge badge-red">NEEDS IMPROVEMENT</span>
                            )}
                          </td>
                          <td style={{ padding: 8, fontSize: 12, color: 'var(--nise-muted)' }}>
                            {a.expires_at ? new Date(a.expires_at).toLocaleDateString() : '6 mo'}
                          </td>
                          <td style={{ padding: 8 }}>
                            {a.status === 'SUBMITTED' ? (
                              <Link to={`/mock-test/${a.mock_test_id}/take?attemptId=${a.attempt_id}`} className="btn btn-outline btn-sm">
                                View Sheet
                              </Link>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--nise-muted)' }}>Active</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    {examPerformance.attempts.length === 0 && (
                      <tr><td colSpan={8} style={{ padding: 20, textAlign: 'center', color: 'var(--nise-muted)' }}>No exam attempts recorded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'exams' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div className="card" style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 12px' }}>Select Mock Test ({exams.length})</h3>
                <select
                  className="form-select"
                  value={selectedExamId || ''}
                  onChange={(e) => setSelectedExamId(Number(e.target.value))}
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.question_count} Questions)
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleAddQuestion} className="card" style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 12px' }}>Add MCQ to Selected Mock Test</h3>
                <div className="form-group">
                  <label className="form-label">Question Text</label>
                  <input className="form-input" value={newQuestion.question_text} onChange={(e) => setNewQuestion({ ...newQuestion, question_text: e.target.value })} required />
                </div>
                <div className="form-grid-2">
                  <input className="form-input" placeholder="Option A" value={newQuestion.option_a} onChange={(e) => setNewQuestion({ ...newQuestion, option_a: e.target.value })} required />
                  <input className="form-input" placeholder="Option B" value={newQuestion.option_b} onChange={(e) => setNewQuestion({ ...newQuestion, option_b: e.target.value })} required />
                  <input className="form-input" placeholder="Option C" value={newQuestion.option_c} onChange={(e) => setNewQuestion({ ...newQuestion, option_c: e.target.value })} required />
                  <input className="form-input" placeholder="Option D" value={newQuestion.option_d} onChange={(e) => setNewQuestion({ ...newQuestion, option_d: e.target.value })} required />
                </div>
                <div className="form-grid-aside" style={{ marginTop: 10 }}>
                  <select className="form-select" value={newQuestion.correct_option} onChange={(e) => setNewQuestion({ ...newQuestion, correct_option: e.target.value })}>
                    <option value="A">Correct: A</option>
                    <option value="B">Correct: B</option>
                    <option value="C">Correct: C</option>
                    <option value="D">Correct: D</option>
                  </select>
                  <input className="form-input" placeholder="Explanation (optional)" value={newQuestion.explanation} onChange={(e) => setNewQuestion({ ...newQuestion, explanation: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-orange btn-sm" style={{ marginTop: 12 }}>Add Question</button>
              </form>

              <div className="card" style={{ padding: 20 }}>
                <h3 style={{ margin: '0 0 12px' }}>Questions in Selected Exam ({examQuestions.length})</h3>
                {examQuestions.map((q, idx) => (
                  <div key={q.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--nise-border)', fontSize: 13.5 }}>
                    <strong>Q{idx + 1}.</strong> {q.question_text} <span className="badge badge-green">Ans: {q.correct_option}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
