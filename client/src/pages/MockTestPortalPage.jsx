import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, RefreshCw, Clock, Award, ArrowRight, UserCheck, Eye, EyeOff, Lock, CheckCircle2, BookOpen, ShoppingCart, X } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_MOCK_TESTS } from '../data/fallbackData.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ADIS_SUBJECTS, COURSE_OPTIONS, formatSubjectOption } from '../utils/courses.js';
import CourseChangeBox from '../components/CourseChangeBox.jsx';

export default function MockTestPortalPage() {
  const { user, login, register } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const subjectFilter = searchParams.get('subject') || 'ALL';
  const [tests, setTests] = useState(FALLBACK_MOCK_TESTS);
  const [attempts, setAttempts] = useState([]);
  const [subjectAccess, setSubjectAccess] = useState({});
  const [unlockPromptTest, setUnlockPromptTest] = useState(null);
  const [authTab, setAuthTab] = useState('login');
  const [captcha, setCaptcha] = useState(null);
  const [captchaInput, setCaptchaInput] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [loginForm, setLoginForm] = useState({ identifier: '', password: '' });
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    courseTrack: COURSE_OPTIONS[0].value,
    city: '',
    password: ''
  });

  const [alert, setAlert] = useState(null);
  const [busy, setBusy] = useState(false);

  async function loadCaptcha() {
    try {
      const c = await apiRequest('/auth/captcha');
      setCaptcha(c);
      setCaptchaInput('');
    } catch {
      setCaptcha(null);
    }
  }

  async function loadExams() {
    try {
      const data = await apiRequest('/exams');
      if (data.tests?.length) setTests(data.tests);
      setAttempts(data.myAttempts || []);
      setSubjectAccess(data.subjectAccess || {});
    } catch {
      setTests(FALLBACK_MOCK_TESTS);
      setSubjectAccess({});
    }
  }

  useEffect(() => {
    loadExams();
    if (!user) loadCaptcha();
  }, [user]);

  async function handleExamLogin(e) {
    e.preventDefault();
    setBusy(true);
    setAlert(null);
    try {
      await login({
        identifier: loginForm.identifier,
        password: loginForm.password,
        captchaToken: captcha?.captchaToken,
        captchaInput,
        requireCaptcha: Boolean(captcha)
      });
    } catch (err) {
      setAlert({ type: 'error', text: err.message });
      loadCaptcha();
    } finally {
      setBusy(false);
    }
  }

  async function handleExamRegister(e) {
    e.preventDefault();
    setBusy(true);
    setAlert(null);
    try {
      await register({ ...regForm, context: 'mock_test' });
    } catch (err) {
      if (err.data?.code === 'ALREADY_REGISTERED_MOCK_TEST') {
        setAlert({ type: 'info', text: err.message });
        setLoginForm({ identifier: err.data.email || regForm.email, password: '' });
        setAuthTab('login');
        loadCaptcha();
      } else {
        setAlert({ type: 'error', text: err.message });
      }
    } finally {
      setBusy(false);
    }
  }

  const filteredTests = tests.filter((t) => subjectFilter === 'ALL' || String(t.subject_code) === subjectFilter);

  return (
    <div className="container" style={{ paddingTop: 30 }}>
      <div
        style={{
          background: 'linear-gradient(120deg, #1E0845 0%, #1D4ED8 60%, #4D0AA4 100%)',
          color: '#fff',
          borderRadius: 20,
          padding: '28px 28px',
          marginBottom: 24,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16
        }}
      >
        <div>
          <span className="badge" style={{ background: '#F97316', color: '#fff', marginBottom: 10 }}>
            <ClipboardCheck size={14} /> NISE ONLINE EXAMINATION
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: 'clamp(22px, 3vw, 32px)', fontWeight: 800 }}>
            Advanced Diploma in Industrial Safety — Mock Tests
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#E2E8F0', maxWidth: 680 }}>
            <strong>35 Questions per test • 2 Marks each • Total 70 Marks</strong> — Unlocks <strong>FREE</strong> for each eligible ADIS subject once you own both its <strong>Study Book (Textbook)</strong> and <strong>MCQ Question Bank</strong>. (Project 28084 &amp; Industrial Training 28715 have no Mock Tests.)
          </p>
        </div>
        {user && (
          <div style={{ background: 'rgba(255,255,255,0.12)', padding: '12px 16px', borderRadius: 12, fontSize: 13 }}>
            <div style={{ fontWeight: 700 }}><UserCheck size={15} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />{user.full_name}</div>
            <div style={{ opacity: 0.85 }}>Candidate ID: {user.student_code}</div>
          </div>
        )}
      </div>

      {/* Subject Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}>
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`btn btn-sm ${subjectFilter === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
        >
          All Mock Tests ({tests.length})
        </button>
        {ADIS_SUBJECTS.filter((s) => s.hasMockTest).map((sub) => {
          const count = tests.filter((t) => String(t.subject_code) === sub.code).length;
          return (
            <button
              key={sub.code}
              type="button"
              onClick={() => setSearchParams({ subject: sub.code })}
              className={`btn btn-sm ${subjectFilter === sub.code ? 'btn-primary' : 'btn-outline'}`}
              title={`${sub.semester}: ${sub.name}`}
            >
              {sub.code} — {sub.abbr} ({count})
            </button>
          );
        })}
      </div>

      {!user ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: 26, alignItems: 'start' }}>
          <div className="card" style={{ overflow: 'hidden', borderRadius: 18 }}>
            <div style={{ background: 'linear-gradient(90deg, #1D4ED8, #4D0AA4)', color: '#fff', padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 17 }}>CANDIDATE EXAM ACCESS</strong>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => { setAuthTab('login'); setAlert(null); }}
                  className="btn btn-sm"
                  style={{
                    background: authTab === 'login' ? '#fff' : 'rgba(255,255,255,0.18)',
                    color: authTab === 'login' ? '#1D4ED8' : '#fff'
                  }}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('register'); setAlert(null); }}
                  className="btn btn-sm"
                  style={{
                    background: authTab === 'register' ? '#fff' : 'rgba(255,255,255,0.18)',
                    color: authTab === 'register' ? '#1D4ED8' : '#fff'
                  }}
                >
                  New Candidate
                </button>
              </div>
            </div>

            <div style={{ padding: 24 }}>
              {alert && (
                <div className={`alert ${alert.type === 'info' ? 'alert-info' : 'alert-error'}`}>
                  {alert.text}
                </div>
              )}

              {authTab === 'login' ? (
                <form onSubmit={handleExamLogin}>
                  <div style={{ marginBottom: 14, fontSize: 12.5, background: '#F8FAFC', padding: '10px 12px', borderRadius: 8, color: 'var(--nise-muted)' }}>
                    Already registered for NISE study materials? Use the same student login here.
                  </div>

                  <div className="form-group">
                    <label className="form-label">User ID / Email / Mobile</label>
                    <input
                      className="form-input"
                      value={loginForm.identifier}
                      onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                      placeholder="e.g. name@example.com or NISE-100001"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Password</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        className="form-input"
                        value={loginForm.password}
                        onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        style={{ position: 'absolute', right: 10, top: 10, background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
                      >
                        {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {captcha && (
                    <div className="form-group">
                      <label className="form-label">Security CAPTCHA</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <img src={captcha.svgDataUrl} alt="CAPTCHA" style={{ borderRadius: 8, border: '1px solid var(--nise-border)' }} />
                        <button type="button" onClick={loadCaptcha} className="btn btn-ghost btn-sm" title="Refresh CAPTCHA">
                          <RefreshCw size={16} />
                        </button>
                        <input
                          className="form-input"
                          style={{ flex: '1 1 140px' }}
                          value={captchaInput}
                          onChange={(e) => setCaptchaInput(e.target.value)}
                          placeholder="Enter code"
                          required
                        />
                      </div>
                    </div>
                  )}

                  <button type="submit" disabled={busy} className="btn btn-primary" style={{ width: '100%' }}>
                    {busy ? 'Verifying...' : 'Login to Start Mock Tests'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleExamRegister}>
                  <p style={{ fontSize: 13, color: 'var(--nise-muted)', marginTop: 0 }}>
                    Already registered on NISE? Entering your email/mobile here automatically redirects you to Login.
                  </p>
                  <div className="form-group">
                    <label className="form-label">Full Name</label>
                    <input className="form-input" value={regForm.fullName} onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })} required />
                  </div>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Email</label>
                      <input type="email" className="form-input" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} required />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Mobile</label>
                      <input className="form-input" value={regForm.mobile} onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })} required />
                    </div>
                  </div>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label className="form-label">Course</label>
                      <select
                        className="form-select"
                        value={regForm.courseTrack}
                        onChange={(e) => setRegForm({ ...regForm, courseTrack: e.target.value })}
                      >
                        {COURSE_OPTIONS.map((c) => (
                          <option key={c.code} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Password</label>
                      <input type="password" className="form-input" value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} required />
                    </div>
                  </div>
                  <button type="submit" disabled={busy} className="btn btn-orange" style={{ width: '100%' }}>
                    {busy ? 'Checking...' : 'Register & Proceed to Exam'}
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ margin: '0 0 12px' }}>Mock Test Schedule ({filteredTests.length} Tests)</h3>
            <p style={{ fontSize: 13.5, color: 'var(--nise-muted)', margin: '0 0 16px' }}>
              Sign in or register on the left to launch any of the 18 mock tests.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto', paddingRight: 4 }}>
              {filteredTests.map((t) => (
                <div key={t.id} style={{ padding: 13, borderRadius: 12, border: '1px solid var(--nise-border)', background: '#F8FAFC' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 5 }}>
                    <span className="badge badge-purple">Sub Code: {t.subject_code}</span>
                    <span className="badge badge-green">
                      {t.question_count} Qs × {t.marks_per_question || 2} Marks = {t.total_marks || 70} Marks
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{t.title}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {user.role !== 'admin' && (
            <CourseChangeBox compact onSubmitted={loadExams} />
          )}

          {filteredTests.length === 0 && (
            <div className="card" style={{ padding: 28, marginBottom: 20, textAlign: 'center' }}>
              <h3 style={{ margin: '0 0 8px' }}>
                {subjectFilter !== 'ALL'
                  ? `No Mock Tests Uploaded Yet for ${formatSubjectOption(subjectFilter)}`
                  : `No Mock Tests Available Yet for ${user.course_track}`}
              </h3>
              <p style={{ color: 'var(--nise-muted)', margin: 0, fontSize: 13.5 }}>
                {subjectFilter !== 'ALL'
                  ? 'Mock tests for this subject will appear automatically once MCQs are published by NISE Admin.'
                  : 'Mock tests are currently published for ADIS Semester II (28214 Construction Safety & 28215 Safety in Engineering Industries). If you selected the wrong course by mistake, use the Request Change button above.'}
              </p>
            </div>
          )}

          {Object.keys(subjectAccess).length > 0 && filteredTests.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 14, marginBottom: 22 }}>
              {Object.values(subjectAccess)
                .filter((sa) => subjectFilter === 'ALL' || sa.subjectCode === subjectFilter)
                .map((sa) => {
                  const subjTitle = sa.subjectCode === '28214' ? 'Construction Safety' : sa.subjectCode === '28215' ? 'Safety In Engineering Industries' : `Subject ${sa.subjectCode}`;
                  return (
                    <div
                      key={sa.subjectCode}
                      className="card"
                      style={{
                        padding: 16,
                        borderLeft: sa.isUnlocked ? '4px solid #16A34A' : '4px solid #F97316',
                        background: sa.isUnlocked ? '#F0FDF4' : '#FFFBF5'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                        <strong style={{ fontSize: 14.5 }}>
                          Sub Code {sa.subjectCode} — {subjTitle}
                        </strong>
                        {sa.isUnlocked ? (
                          <span className="badge badge-green"><CheckCircle2 size={12} /> All 9 Mock Tests Unlocked Free</span>
                        ) : (
                          <span className="badge badge-orange"><Lock size={12} /> Locked • Textbook + MCQ Book Required</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {sa.requiredMaterials.map((rm) => (
                          <div key={rm.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12.5, background: '#fff', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--nise-border)' }}>
                            <span style={{ fontWeight: 600 }}>
                              <BookOpen size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5, color: '#4D0AA4' }} />
                              {rm.material_type}: {rm.title}
                            </span>
                            {rm.is_owned ? (
                              <span className="badge badge-green" style={{ fontSize: 11 }}>Purchased ✓</span>
                            ) : (
                              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                                <Link to={`/materials/${rm.slug}`} className="btn btn-outline btn-sm" style={{ padding: '3px 8px', fontSize: 11.5 }}>
                                  View
                                </Link>
                                <Link to={`/checkout?direct=${rm.id}`} className="btn btn-orange btn-sm" style={{ padding: '3px 8px', fontSize: 11.5 }}>
                                  Buy ₹{Number(rm.price_inr).toFixed(0)}
                                </Link>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          <div className="mocktest-layout">
            <div>
              <h2 style={{ margin: '0 0 14px', fontSize: 21 }}>
                Available Mock Tests ({filteredTests.length})
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
                {filteredTests.map((t) => {
                  const submittedAttempt = attempts.find((a) => a.mock_test_id === t.id && a.status === 'SUBMITTED');
                  const inProgressAttempt = attempts.find((a) => a.mock_test_id === t.id && a.status === 'IN_PROGRESS');
                  const isUnlocked = Boolean(t.is_unlocked);

                  return (
                    <div key={t.id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-purple">Code: {t.subject_code || t.course_code}</span>
                        {submittedAttempt ? (
                          <span className={`badge ${submittedAttempt.passed ? 'badge-green' : 'badge-red'}`}>
                            <CheckCircle2 size={12} /> {submittedAttempt.obtained_marks}/{submittedAttempt.total_marks} ({submittedAttempt.score_percent}%)
                          </span>
                        ) : isUnlocked ? (
                          <span className="badge badge-green"><Clock size={12} /> Unlocked Free • {t.duration_minutes} Mins</span>
                        ) : (
                          <span className="badge badge-orange"><Lock size={12} /> Books Required</span>
                        )}
                      </div>
                      <h3 style={{ margin: 0, fontSize: 16 }}>{t.title}</h3>
                      <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                        <strong>{t.question_count} Questions</strong> • <strong>{t.marks_per_question || 2} Marks Each</strong> • Total <strong>{t.total_marks || 70} Marks</strong>
                      </div>
                      {submittedAttempt ? (
                        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ fontSize: 11.5, color: '#64748B', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Lock size={12} /> 1/1 Attempt Used • Retest disabled
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/mock-test/${t.id}/take?attemptId=${submittedAttempt.id}`)}
                            className="btn btn-outline btn-sm"
                          >
                            View Result & Answers <ArrowRight size={14} />
                          </button>
                        </div>
                      ) : !isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => setUnlockPromptTest(t)}
                          className="btn btn-orange btn-sm"
                          style={{ marginTop: 'auto' }}
                        >
                          <Lock size={14} /> Purchase Books to Unlock Free
                        </button>
                      ) : inProgressAttempt ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/mock-test/${t.id}/take`)}
                          className="btn btn-orange btn-sm"
                          style={{ marginTop: 'auto' }}
                        >
                          Resume Exam <ArrowRight size={14} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(`/mock-test/${t.id}/take`)}
                          className="btn btn-primary btn-sm"
                          style={{ marginTop: 'auto' }}
                        >
                          Start Exam (1 Attempt Only) <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 21 }}>My Test Summary</h2>
              <Link to="/library?tab=results" className="btn btn-ghost btn-sm">Profile Summary</Link>
            </div>
            <div className="card" style={{ padding: 20 }}>
              {attempts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 24, color: 'var(--nise-muted)', fontSize: 14 }}>
                  <Award size={30} color="#CBD5E1" style={{ marginBottom: 8 }} />
                  <div>Each mock test allows <strong>1 attempt only</strong> with randomized questions & options.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {attempts.map((a) => (
                    <div key={a.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{a.exam_title}</div>
                        <div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>
                          {new Date(a.submitted_at || a.started_at).toLocaleString()} • {a.status}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <strong style={{ color: 'var(--nise-purple)', fontSize: 15 }}>
                          {a.obtained_marks}/{a.total_marks}
                        </strong>
                        <div style={{ fontSize: 11.5, color: '#64748B', marginBottom: 4 }}>
                          {a.score_percent}% ({a.correct_count}/{a.total_questions})
                        </div>
                        {a.status === 'SUBMITTED' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/mock-test/${a.mock_test_id}/take?attemptId=${a.id}`)}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                          >
                            View Sheet
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {unlockPromptTest && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(15, 23, 42, 0.72)',
              display: 'grid',
              placeItems: 'center',
              padding: 16
            }}
            onClick={() => setUnlockPromptTest(null)}
          >
            <div
              className="card"
              style={{ maxWidth: 560, width: '100%', padding: 26, borderTop: '5px solid #F97316' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, marginBottom: 10 }}>
                <div>
                  <span className="badge badge-orange" style={{ marginBottom: 6 }}>
                    <Lock size={12} /> Purchase Required to Unlock Mock Test
                  </span>
                  <h3 style={{ margin: 0, fontSize: 19 }}>{unlockPromptTest.title}</h3>
                </div>
                <button type="button" onClick={() => setUnlockPromptTest(null)} className="btn btn-ghost btn-sm" aria-label="Close">
                  <X size={18} />
                </button>
              </div>

              <p style={{ fontSize: 13.5, color: '#334155', lineHeight: 1.6, margin: '0 0 16px' }}>
                Mock tests for <strong>Subject {unlockPromptTest.subject_code} ({unlockPromptTest.subject_name})</strong> become <strong>FREE</strong> only after you purchase <strong>both the Textbook (Study Book) and the MCQ Question Bank</strong> of this subject:
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                {(unlockPromptTest.required_materials || []).map((rm) => (
                  <div key={rm.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)', background: rm.is_owned ? '#F0FDF4' : '#F8FAFC', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{rm.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>{rm.material_type} • ₹{Number(rm.price_inr).toFixed(0)}</div>
                    </div>
                    {rm.is_owned ? (
                      <span className="badge badge-green"><CheckCircle2 size={12} /> Purchased ✓</span>
                    ) : (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Link to={`/materials/${rm.slug}`} className="btn btn-outline btn-sm">
                          Details
                        </Link>
                        <Link to={`/checkout?direct=${rm.id}`} className="btn btn-orange btn-sm">
                          <ShoppingCart size={13} /> Buy ₹{Number(rm.price_inr).toFixed(0)}
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <Link to={`/catalog?subject=${unlockPromptTest.subject_code}`} className="btn btn-primary btn-sm">
                  Browse Subject {unlockPromptTest.subject_code} Materials
                </Link>
                <button type="button" onClick={() => setUnlockPromptTest(null)} className="btn btn-ghost btn-sm">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
        </>
      )}
    </div>
  );
}
