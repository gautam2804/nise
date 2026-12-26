import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  XCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  Lock,
  Award,
  Maximize2,
  ShieldAlert,
  FileCheck2,
  AlertTriangle,
  BookOpen,
  ShoppingCart
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_MOCK_TESTS, FALLBACK_QUESTIONS_28214, FALLBACK_QUESTIONS_28215 } from '../data/fallbackData.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ExamRunnerPage() {
  const { examId } = useParams();
  const [searchParams] = useSearchParams();
  const viewAttemptId = searchParams.get('attemptId');
  const { user } = useAuth();
  const navigate = useNavigate();

  const [examInfo, setExamInfo] = useState(null);
  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [isLocalExam, setIsLocalExam] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState(null);
  const [resultCandidate, setResultCandidate] = useState(null);
  const [lockedNotice, setLockedNotice] = useState('');
  const [requiredBlock, setRequiredBlock] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  // University fullscreen exam guard state
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const [proctorWarnings, setProctorWarnings] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const submittingRef = useRef(false);

  // Toggle distraction-free exam mode (hides Navbar & Footer while reading instructions or taking active exam)
  useEffect(() => {
    const inDistractionFreeMode = !result && !error && !requiredBlock;
    if (inDistractionFreeMode) {
      document.body.classList.add('nise-exam-active');
    } else {
      document.body.classList.remove('nise-exam-active');
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    return () => {
      document.body.classList.remove('nise-exam-active');
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [result, error, requiredBlock]);

  // Initial load: either view a saved result OR check test status & show Pre-Exam Instructions
  useEffect(() => {
    if (!user) {
      navigate('/mock-test');
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    setLockedNotice('');

    async function loadInitial() {
      if (viewAttemptId) {
        try {
          const d = await apiRequest(`/exams/attempts/${viewAttemptId}/result`);
          if (cancelled) return;
          setResult(d.result);
          setResultCandidate(d.candidate || null);
        } catch (err) {
          if (!cancelled) setError(err.message);
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      try {
        const data = await apiRequest('/exams');
        if (cancelled) return;
        const found = (data.tests || []).find((t) => String(t.id) === String(examId));
        if (!found) {
          setError('Mock test not found.');
          setLoading(false);
          return;
        }
        setExamInfo(found);

        // If already submitted once, load the saved result directly (1 attempt only)
        const prevSubmitted = (data.myAttempts || []).find(
          (a) => String(a.mock_test_id) === String(examId) && a.status === 'SUBMITTED'
        );
        if (prevSubmitted) {
          setLockedNotice('Only 1 attempt is allowed per mock test. Showing your saved submission.');
          const resData = await apiRequest(`/exams/attempts/${prevSubmitted.id}/result`);
          if (!cancelled) {
            setResult(resData.result);
            setResultCandidate(resData.candidate || null);
          }
        } else if (found.is_unlocked === false) {
          setRequiredBlock({
            subjectCode: found.subject_code,
            subjectName: found.subject_name,
            title: found.title,
            message: `To unlock ${found.subject_name || 'this subject'} (${found.subject_code}) mock tests for free, please purchase both the Textbook (Study Book) and MCQ Question Bank for Subject ${found.subject_code}.`,
            requiredMaterials: found.required_materials || []
          });
        }
      } catch (err) {
        if (cancelled) return;
        const isServerUnreachable = !err.status || err.status >= 500;
        const fbExam = isServerUnreachable && user?.isOfflineDemo
          ? FALLBACK_MOCK_TESTS.find((t) => String(t.id) === String(examId))
          : null;
        if (fbExam) {
          setExamInfo(fbExam);
        } else {
          setError(err.message || 'Unable to load mock test details.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [examId, viewAttemptId, user]);

  async function requestExamFullscreen() {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    } catch {
      // Browser denied fullscreen or user dismissed; overlay will prompt them to re-enter
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  }

  async function handleAgreeAndStart() {
    setStarting(true);
    setError('');
    await requestExamFullscreen();

    try {
      const d = await apiRequest(`/exams/${examId}/start`, { method: 'POST' });
      setIsLocalExam(false);
      setExam(d.exam);
      setAttempt(d.attempt);
      setQuestions(d.questions || []);
      setTimeLeft(d.remainingSeconds || d.exam.duration_minutes * 60);
      const map = {};
      for (const a of d.answers || []) {
        map[a.question_id] = { selectedOption: a.selected_option, status: a.status };
      }
      setAnswers(map);
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    } catch (err) {
      if (err.data?.code === 'EXAM_MATERIALS_REQUIRED') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
        setRequiredBlock({
          subjectCode: err.data.subjectCode || examInfo?.subject_code,
          subjectName: err.data.subjectName || examInfo?.subject_name,
          title: examInfo?.title,
          message: err.message,
          requiredMaterials: err.data.requiredMaterials || []
        });
      } else if (err.data?.code === 'TEST_ALREADY_COMPLETED' && err.data?.attemptId) {
        setLockedNotice(err.message);
        try {
          const d = await apiRequest(`/exams/attempts/${err.data.attemptId}/result`);
          setResult(d.result);
          setResultCandidate(d.candidate || null);
        } catch (resErr) {
          setError(resErr.message);
        }
      } else {
        const isServerUnreachable = !err.status || err.status >= 500;
        const fbExam = isServerUnreachable && user?.isOfflineDemo
          ? FALLBACK_MOCK_TESTS.find((t) => String(t.id) === String(examId))
          : null;
        if (fbExam) {
          const bank = fbExam.subject_code === '28215' ? FALLBACK_QUESTIONS_28215 : FALLBACK_QUESTIONS_28214;
          const shuffled = [...bank];
          for (let i = shuffled.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          setIsLocalExam(true);
          setExam(fbExam);
          setAttempt({ id: `local_${fbExam.id}` });
          setQuestions(shuffled);
          setTimeLeft(fbExam.duration_minutes * 60);
        } else {
          setError(err.message);
        }
      }
    } finally {
      setStarting(false);
    }
  }

  // Enforce Fullscreen + anti-switch/right-click/devtools while active exam is running
  useEffect(() => {
    if (!exam || result) return undefined;

    const handleFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive) {
        setProctorWarnings((w) => w + 1);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) {
        setProctorWarnings((w) => w + 1);
      }
    };
    const preventContext = (e) => e.preventDefault();
    const handleKeyDown = (e) => {
      const k = e.key.toLowerCase();
      if (e.key === 'F12' || e.key === 'PrintScreen') {
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c', 'u', 'a', 'r'].includes(k)) {
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k)) {
        e.preventDefault();
      }
    };
    const handleBeforeUnload = (e) => {
      if (!submittingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('contextmenu', preventContext);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('contextmenu', preventContext);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [exam, result]);

  useEffect(() => {
    if (!exam || result || loading) return undefined;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmitExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [exam, result, loading]);

  function formatTimer(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const hrs = Math.floor(mins / 60);
    const m = mins % 60;
    return `${String(hrs).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  async function saveResponse(questionId, selectedOption, status) {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: { selectedOption, status }
    }));
    if (attempt && !isLocalExam) {
      await apiRequest(`/exams/attempts/${attempt.id}/answer`, {
        method: 'PUT',
        body: JSON.stringify({ questionId, selectedOption, status })
      }).catch(() => {});
    }
  }

  async function handleSaveAndNext(markReview = false) {
    const q = questions[currentIdx];
    const curr = answers[q.id] || {};
    const status = markReview ? 'MARKED_REVIEW' : curr.selectedOption ? 'ANSWERED' : 'NOT_ANSWERED';
    await saveResponse(q.id, curr.selectedOption || null, status);
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((i) => i + 1);
    }
  }

  async function handleSubmitExam(autoSubmit = false) {
    if (!attempt || submittingRef.current) return;
    submittingRef.current = true;
    setShowSubmitConfirm(false);

    if (isLocalExam) {
      const marksPerQ = Number(exam.marks_per_question || 2);
      const review = questions.map((q) => {
        const sel = answers[q.id]?.selectedOption || null;
        return { ...q, selected_option: sel };
      });
      const correctCount = review.filter((r) => r.selected_option === r.correct_option).length;
      const total = review.length;
      const totalMarks = total * marksPerQ;
      const obtainedMarks = correctCount * marksPerQ;
      const scorePercent = total > 0 ? Number(((correctCount / total) * 100).toFixed(2)) : 0;
      setResult({
        attemptId: attempt.id,
        examTitle: exam.title,
        courseCode: exam.course_code,
        subjectCode: exam.subject_code,
        totalQuestions: total,
        correctCount,
        marksPerQuestion: marksPerQ,
        obtainedMarks,
        totalMarks,
        scorePercent,
        passed: scorePercent >= exam.passing_percent,
        passingPercent: exam.passing_percent,
        review
      });
      submittingRef.current = false;
      return;
    }

    try {
      const data = await apiRequest(`/exams/attempts/${attempt.id}/submit`, { method: 'POST' });
      setResult(data.result);
    } catch (err) {
      if (!autoSubmit) setError(err.message);
    } finally {
      submittingRef.current = false;
    }
  }

  if (loading) {
    return <div className="container" style={{ padding: '60px 20px', textAlign: 'center' }}>Loading examination...</div>;
  }

  if (error) {
    return (
      <div className="container" style={{ padding: '48px 20px', maxWidth: 600 }}>
        <div className="alert alert-error">{error}</div>
        <Link to="/mock-test" className="btn btn-primary btn-sm">Back to Mock Test Portal</Link>
      </div>
    );
  }

  if (requiredBlock) {
    return (
      <div className="container" style={{ padding: '42px 16px', maxWidth: 720 }}>
        <div className="card" style={{ padding: 28, borderTop: '5px solid #F97316' }}>
          <span className="badge badge-orange" style={{ marginBottom: 10 }}>
            <Lock size={13} /> Mock Test Locked — Required Books Not Purchased
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: 23, fontWeight: 800 }}>
            {requiredBlock.title || `Subject ${requiredBlock.subjectCode} Mock Test`}
          </h1>
          <p style={{ margin: '0 0 20px', color: '#475569', fontSize: 14.5, lineHeight: 1.6 }}>
            {requiredBlock.message}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
            {(requiredBlock.requiredMaterials || []).map((rm) => (
              <div
                key={rm.id}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: '1px solid var(--nise-border)',
                  background: rm.is_owned ? '#F0FDF4' : '#F8FAFC',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                    <BookOpen size={15} style={{ verticalAlign: 'text-bottom', marginRight: 6, color: '#4D0AA4' }} />
                    {rm.title}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                    {rm.material_type} • ₹{Number(rm.price_inr).toFixed(0)}
                  </div>
                </div>
                {rm.is_owned ? (
                  <span className="badge badge-green"><CheckCircle2 size={13} /> Purchased ✓</span>
                ) : (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Link to={`/materials/${rm.slug}`} className="btn btn-outline btn-sm">
                      View Details
                    </Link>
                    <Link to={`/checkout?direct=${rm.id}`} className="btn btn-orange btn-sm">
                      <ShoppingCart size={13} /> Buy ₹{Number(rm.price_inr).toFixed(0)}
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to={`/catalog?subject=${requiredBlock.subjectCode || ''}`} className="btn btn-primary btn-sm">
              Browse Subject {requiredBlock.subjectCode} Books
            </Link>
            <Link to="/mock-test" className="btn btn-ghost btn-sm">
              Back to Mock Test Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (result) {
    const candidateName = resultCandidate?.full_name || user?.full_name;
    const candidateCode = resultCandidate?.student_code || user?.student_code;

    return (
      <div className="container" style={{ paddingTop: 30, maxWidth: 940 }}>
        {lockedNotice && (
          <div className="alert alert-warning" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={16} />
            <span>{lockedNotice}</span>
          </div>
        )}

        <div className="card" style={{ padding: 28, marginBottom: 24, borderTop: `5px solid ${result.passed ? '#16A34A' : '#DC2626'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <span className={`badge ${result.passed ? 'badge-green' : 'badge-red'}`}>
                  {result.passed ? 'PASSED' : 'NEEDS IMPROVEMENT'}
                </span>
                <span className="badge badge-purple">
                  <Lock size={12} /> 1 Attempt Completed • No Retest
                </span>
              </div>
              <h1 style={{ margin: '0 0 6px', fontSize: 24 }}>{result.examTitle} — Result</h1>
              <p style={{ margin: 0, color: 'var(--nise-muted)', fontSize: 14 }}>
                Candidate: <strong>{candidateName}</strong> ({candidateCode})
                {result.submittedAt ? ` • Submitted: ${new Date(result.submittedAt).toLocaleString()}` : ''}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 34, fontWeight: 800, color: 'var(--nise-purple)' }}>
                {result.obtainedMarks ?? result.correctCount * 2} / {result.totalMarks ?? result.totalQuestions * 2} Marks
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                {result.correctCount} / {result.totalQuestions} Correct ({result.scorePercent}%) • 2 Marks/Q
              </div>
            </div>
          </div>

          <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/mock-test" className="btn btn-primary btn-sm">Back to 18 Mock Tests</Link>
            {user?.role === 'admin' ? (
              <Link to="/admin" className="btn btn-outline btn-sm">Back to Admin Dashboard</Link>
            ) : (
              <Link to="/library?tab=results" className="btn btn-outline btn-sm">
                <Award size={14} /> View All Test Summary in Profile
              </Link>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h2 style={{ fontSize: 20, margin: 0 }}>Detailed Answer Review (A – D)</h2>
          <div style={{ fontSize: 12.5, color: 'var(--nise-muted)', display: 'flex', gap: 14 }}>
            <span><strong style={{ color: '#15803D' }}>Green</strong> = Correct Answer</span>
            <span><strong style={{ color: '#B91C1C' }}>Red</strong> = Wrong Selection</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {result.review.map((r, idx) => {
            const isCorrect = r.selected_option === r.correct_option;
            return (
              <div key={r.id} className="card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <strong>Question {idx + 1} ({result.marksPerQuestion || 2} Marks)</strong>
                  {isCorrect ? (
                    <span className="badge badge-green">
                      <CheckCircle2 size={13} /> +{result.marksPerQuestion || 2} Marks (Correct)
                    </span>
                  ) : (
                    <span className="badge badge-red">
                      <XCircle size={13} /> {r.selected_option ? `Your Answer: ${r.selected_option} (0 Marks)` : 'Not Answered (0 Marks)'} • Correct: {r.correct_option}
                    </span>
                  )}
                </div>

                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 12, color: '#0F172A' }}>
                  {r.question_text}
                </div>

                {/* Clean 2x2 Grid (A | B over C | D) on desktop/tablet, vertical stack on narrow mobile */}
                <div className="responsive-2col" style={{ gap: 10 }}>
                  {['A', 'B', 'C', 'D'].map((opt) => {
                    const text = r[`option_${opt.toLowerCase()}`];
                    const isRightOpt = opt === r.correct_option;
                    const isUserSelected = opt === r.selected_option;
                    const isWrongSelected = isUserSelected && !isRightOpt;

                    let bg = '#F8FAFC';
                    let border = '1.5px solid #E2E8F0';
                    let color = '#1E293B';

                    if (isRightOpt) {
                      bg = '#DCFCE7';
                      border = '2px solid #16A34A';
                      color = '#14532D';
                    } else if (isWrongSelected) {
                      bg = '#FEE2E2';
                      border = '2px solid #DC2626';
                      color = '#7F1D1D';
                    }

                    return (
                      <div
                        key={opt}
                        style={{
                          padding: '11px 14px',
                          borderRadius: 10,
                          background: bg,
                          border,
                          color,
                          fontSize: 13.5,
                          fontWeight: isRightOpt || isWrongSelected ? 700 : 500,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8
                        }}
                      >
                        <span>
                          <strong>{opt}.</strong> {text}
                        </span>
                        {isRightOpt && (
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#15803D', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <CheckCircle2 size={13} /> {isUserSelected ? 'Your Answer • Right' : 'Correct Answer'}
                          </span>
                        )}
                        {isWrongSelected && (
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#B91C1C', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <XCircle size={13} /> Your Answer
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Pre-Exam University Instructions Screen (before entering Fullscreen & starting timer)
  if (!exam && examInfo) {
    return (
      <div style={{ minHeight: '100vh', background: '#0F172A', padding: '28px 16px', display: 'grid', placeItems: 'center' }}>
        <div className="card" style={{ maxWidth: 820, width: '100%', padding: 30, borderTop: '6px solid var(--nise-purple)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <span className="badge badge-purple" style={{ fontSize: 13 }}>
              <FileCheck2 size={14} /> NISE ONLINE UNIVERSITY EXAMINATION INSTRUCTIONS
            </span>
            <span style={{ fontSize: 13, color: 'var(--nise-muted)' }}>
              Candidate: <strong>{user?.full_name}</strong> ({user?.student_code})
            </span>
          </div>

          <h1 style={{ margin: '0 0 8px', fontSize: 24, fontWeight: 800, color: '#0F172A' }}>
            {examInfo.title}
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--nise-muted)' }}>
            Subject Code: <strong>{examInfo.subject_code}</strong> • Course: <strong>{examInfo.course_code}</strong> • Semester II
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--nise-muted)', fontWeight: 700 }}>TOTAL QUESTIONS</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--nise-purple)' }}>{examInfo.question_target || examInfo.question_count || 35} MCQs</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--nise-muted)', fontWeight: 700 }}>MARKS SCHEME</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--nise-purple)' }}>2 Marks Each = 70</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--nise-muted)', fontWeight: 700 }}>TIME DURATION</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#DC2626' }}>{examInfo.duration_minutes || 45} Minutes</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 10, border: '1px solid var(--nise-border)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--nise-muted)', fontWeight: 700 }}>ATTEMPTS ALLOWED</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#EA580C' }}>1 Attempt Only</div>
            </div>
          </div>

          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 12, padding: 18, marginBottom: 20 }}>
            <div style={{ fontWeight: 800, color: '#92400E', marginBottom: 8, fontSize: 15 }}>
              Read All Examination Guidelines Carefully Before Starting:
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13.5, color: '#78350F', lineHeight: 1.7 }}>
              <li><strong>Mandatory Fullscreen Lock:</strong> Clicking Start will switch your screen into <strong>Fullscreen Examination Mode</strong> (no navigation bar, no menu, no taskbar). Exiting fullscreen pauses access until you re-enter fullscreen.</li>
              <li><strong>Strict Single Attempt (No Retest):</strong> You can attempt each mock test <strong>only once</strong>. Once started, the exam stops only when you click <strong>Submit Examination</strong> or when the 45-minute timer expires.</li>
              <li><strong>Randomized Questions &amp; Options:</strong> Every question and its options (A–D) are randomly shuffled. No negative marking applies.</li>
              <li><strong>Do Not Switch Tabs or Windows:</strong> Switching tabs, refreshing excessively, or pressing developer shortcuts is restricted and counted as a proctoring warning while the timer continues running.</li>
              <li><strong>Saving Answers:</strong> Select an option and click <strong>Save &amp; Next</strong> (Green) to record your response, or <strong>Mark for Review</strong> (Amber) to revisit later. Red indicates Not Answered.</li>
              <li><strong>Instant Result &amp; Profile Summary:</strong> Upon submission, you will see your Marks out of 70 and all options (A–D) with the correct answer highlighted in Green. Your score is stored permanently in your Student Profile.</li>
            </ol>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <Link to="/mock-test" className="btn btn-ghost">
              <ChevronLeft size={16} /> Back to Mock Tests
            </Link>
            <button
              type="button"
              disabled={starting}
              onClick={handleAgreeAndStart}
              className="btn btn-primary"
              style={{ padding: '12px 24px', fontSize: 15 }}
            >
              <Maximize2 size={17} /> {starting ? 'Entering Fullscreen & Loading...' : 'I Agree & Start Examination in Fullscreen'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIdx];
  const currentAns = answers[currentQ?.id] || {};
  const answeredCount = questions.filter((q) => answers[q.id]?.selectedOption).length;

  function getPaletteColor(q, idx) {
    if (idx === currentIdx) return { bg: '#2563EB', color: '#fff' };
    const st = answers[q.id]?.status;
    if (st === 'MARKED_REVIEW') return { bg: '#F59E0B', color: '#fff' };
    if (st === 'ANSWERED') return { bg: '#16A34A', color: '#fff' };
    return { bg: '#EF4444', color: '#fff' };
  }

  return (
    <div style={{ minHeight: '100vh', background: '#F1F5F9', padding: '18px 0 36px', position: 'relative' }}>
      {/* Mandatory Fullscreen Enforcement Shield if user pressed Esc */}
      {!isFullscreen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: '#0F172A',
            color: '#fff',
            zIndex: 9999,
            display: 'grid',
            placeItems: 'center',
            padding: 24
          }}
        >
          <div className="card" style={{ maxWidth: 480, padding: 28, textAlign: 'center', background: '#1E293B', color: '#fff', border: '1px solid rgba(255,255,255,0.15)' }}>
            <ShieldAlert size={44} color="#FACC15" style={{ marginBottom: 10 }} />
            <h2 style={{ margin: '0 0 8px' }}>Fullscreen Examination Mode Required</h2>
            <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#CBD5E1', lineHeight: 1.6 }}>
              University examination rules prohibit exiting fullscreen or hiding the exam window while your timer is running ({formatTimer(timeLeft)} remaining).
            </p>
            <button type="button" onClick={requestExamFullscreen} className="btn btn-orange" style={{ width: '100%' }}>
              <Maximize2 size={16} /> Re-Enter Fullscreen to Continue Exam
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Dialog */}
      {showSubmitConfirm && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.78)',
            zIndex: 9998,
            display: 'grid',
            placeItems: 'center',
            padding: 20
          }}
        >
          <div className="card" style={{ maxWidth: 460, width: '100%', padding: 26, borderTop: '5px solid var(--nise-orange)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <AlertTriangle size={24} color="#EA580C" />
              <h3 style={{ margin: 0 }}>Confirm Final Submission</h3>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: '#334155', lineHeight: 1.6 }}>
              You have answered <strong>{answeredCount} of {questions.length}</strong> questions.
              Once submitted, <strong>no retest is permitted</strong> for this mock test.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setShowSubmitConfirm(false)} className="btn btn-ghost btn-sm">
                Return to Exam
              </button>
              <button type="button" onClick={() => handleSubmitExam(false)} className="btn btn-primary btn-sm">
                Yes, Submit Final Answers
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="container">
        <div
          className="card"
          style={{
            padding: '12px 20px',
            marginBottom: 18,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            borderTop: '4px solid var(--nise-purple)'
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 15.5 }}>{exam?.title}</div>
            <div style={{ fontSize: 12, color: 'var(--nise-muted)' }}>
              35 Questions • 2 Marks Each • Total 70 Marks • Fullscreen Exam Lock Active
              {proctorWarnings > 0 ? ` • Warnings: ${proctorWarnings}` : ''}
            </div>
          </div>
          <div style={{ fontSize: 14, color: '#334155' }}>
            Candidate: <strong>{user?.full_name}</strong> ({user?.student_code})
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 800, color: '#DC2626' }}>
            <Clock size={18} />
            <span>Time Left : {formatTimer(timeLeft)}</span>
          </div>
        </div>

        <div className="exam-layout">
          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ background: '#EF4444', color: '#fff', fontWeight: 700, fontSize: 13, padding: '5px 12px', borderRadius: 8 }}>
                Question {currentIdx + 1} of {questions.length}
              </div>
              <span className="badge badge-purple" style={{ fontSize: 13 }}>2 Marks</span>
            </div>

            <h2 style={{ margin: '0 0 20px', fontSize: 19, fontWeight: 600, lineHeight: 1.5 }}>
              {currentQ?.question_text}
            </h2>

            {/* Clean 2x2 Options Grid (side-by-side on desktop/tablet, vertical on small mobile) */}
            <div className="responsive-2col" style={{ gap: 12, marginBottom: 22 }}>
              {['A', 'B', 'C', 'D'].map((opt) => {
                const text = currentQ?.[`option_${opt.toLowerCase()}`];
                const selected = currentAns.selectedOption === opt;
                return (
                  <label
                    key={opt}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '14px 16px',
                      borderRadius: 10,
                      border: selected ? '2px solid #16A34A' : '1.5px solid var(--nise-border)',
                      background: selected ? '#DCFCE7' : '#fff',
                      cursor: 'pointer',
                      fontWeight: selected ? 700 : 500
                    }}
                  >
                    <input
                      type="radio"
                      name={`q_${currentQ.id}`}
                      checked={selected}
                      onChange={() => saveResponse(currentQ.id, opt, 'ANSWERED')}
                    />
                    <span>
                      <strong>{opt}.</strong> {text}
                    </span>
                  </label>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingTop: 14, borderTop: '1px solid var(--nise-border)' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ background: '#16A34A', color: '#fff' }}
                  onClick={() => handleSaveAndNext(false)}
                >
                  Save & Next <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ background: '#F59E0B', color: '#fff' }}
                  onClick={() => handleSaveAndNext(true)}
                >
                  <Flag size={14} /> Mark for Review
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => saveResponse(currentQ.id, null, 'NOT_ANSWERED')}
                >
                  Clear
                </button>
              </div>
              <span style={{ fontSize: 12.5, color: '#DC2626', fontWeight: 600 }}>
                Note : Click Save & Next to record your response.
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 15 }}>Question Palette</strong>
                <span style={{ fontSize: 13, color: '#DC2626', fontWeight: 700 }}>({questions.length} Questions)</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                {questions.map((q, idx) => {
                  const { bg, color } = getPaletteColor(q, idx);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      style={{
                        background: bg,
                        color,
                        border: 'none',
                        borderRadius: 8,
                        padding: '9px 0',
                        fontWeight: 700,
                        fontSize: 13,
                        cursor: 'pointer'
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="card" style={{ overflow: 'hidden' }}>
              <div style={{ background: '#EF4444', color: '#fff', fontWeight: 700, padding: '10px 16px', textAlign: 'center' }}>
                Question Status
              </div>
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13.5 }}>
                {[
                  { label: 'Not Answered', color: '#EF4444' },
                  { label: 'Answered', color: '#16A34A' },
                  { label: 'Current Question', color: '#2563EB' },
                  { label: 'Marked for Review', color: '#F59E0B' }
                ].map((s) => (
                  <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 22, height: 16, borderRadius: 4, background: s.color, display: 'inline-block' }} />
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <button type="button" onClick={() => setShowSubmitConfirm(true)} className="btn btn-primary" style={{ width: '100%' }}>
              Submit Examination
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
