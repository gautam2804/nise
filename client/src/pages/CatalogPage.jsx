import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Filter, Search, BookOpen, RotateCcw } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_CATEGORIES, FALLBACK_MATERIALS } from '../data/fallbackData.js';
import MaterialCard from '../components/MaterialCard.jsx';
import CourseChangeBox from '../components/CourseChangeBox.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  COURSE_OPTIONS,
  SEMESTER_OPTIONS,
  extractCourseCode,
  formatSubjectOption,
  getSubjectMeta,
  getSubjectsForCourseAndSemester,
  isCategoryApplicableForSubject
} from '../utils/courses.js';

export default function CatalogPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [materials, setMaterials] = useState([]);
  const [availableSemesters, setAvailableSemesters] = useState([]);
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [myTickets, setMyTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const isStudent = Boolean(user && user.role !== 'admin');
  const studentCourseCode = isStudent ? extractCourseCode(user.course_track) : '';

  const semester = searchParams.get('semester') || 'ALL';
  const subject = searchParams.get('subject') || 'ALL';
  const category = searchParams.get('category') || 'all';
  const course = isStudent ? studentCourseCode : searchParams.get('course') || 'ALL';
  const pillar = searchParams.get('pillar') || 'ALL';
  const search = searchParams.get('search') || '';
  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    apiRequest('/catalog/categories')
      .then((d) => {
        if (d.categories?.length) setCategories(d.categories);
      })
      .catch(() => {});
  }, [user]);

  function loadTicketsIfStudent() {
    if (!isStudent) {
      setMyTickets([]);
      return;
    }
    apiRequest('/support/my-tickets')
      .then((d) => setMyTickets(d.tickets || []))
      .catch(() => {});
  }

  useEffect(() => {
    loadTicketsIfStudent();
  }, [user]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (semester !== 'ALL') params.set('semester', semester);
    if (subject !== 'ALL') params.set('subject', subject);
    if (category !== 'all') params.set('category', category);
    if (!isStudent && course !== 'ALL') params.set('course', course);
    if (pillar !== 'ALL') params.set('pillar', pillar);
    if (search.trim()) params.set('search', search.trim());

    apiRequest(`/catalog/materials?${params.toString()}`)
      .then((d) => {
        setMaterials(d.materials || []);
        setAvailableSemesters(d.availableSemesters || []);
        setAvailableSubjects(d.availableSubjects || []);
      })
      .catch(() => {
        const filtered = FALLBACK_MATERIALS.filter((m) => {
          if (isStudent && m.msbte_course !== studentCourseCode) return false;
          if (!isStudent && course !== 'ALL' && m.msbte_course !== course) return false;
          if (semester !== 'ALL' && m.semester !== semester) return false;
          if (subject !== 'ALL' && m.subject_code !== subject) return false;
          if (category !== 'all' && m.category_slug !== category) return false;
          if (pillar !== 'ALL' && m.pillar !== pillar && m.pillar !== 'BOTH') return false;
          if (search.trim()) {
            const q = search.toLowerCase();
            return (
              m.title.toLowerCase().includes(q) ||
              m.subject_code?.toLowerCase().includes(q) ||
              m.category_name.toLowerCase().includes(q)
            );
          }
          return true;
        });
        setMaterials(filtered);
        setAvailableSemesters(['Semester II']);
        setAvailableSubjects(studentCourseCode && studentCourseCode !== 'ADIS' ? [] : ['28214', '28215']);
      })
      .finally(() => setLoading(false));
  }, [semester, subject, category, course, pillar, search, user, isStudent, studentCourseCode]);

  const effectiveCourse = isStudent ? studentCourseCode : course;

  const semesterChoices = useMemo(() => {
    const merged = new Set([...SEMESTER_OPTIONS, ...availableSemesters]);
    return Array.from(merged);
  }, [availableSemesters]);

  const subjectChoices = useMemo(() => {
    return getSubjectsForCourseAndSemester(effectiveCourse, semester, availableSubjects);
  }, [effectiveCourse, semester, availableSubjects]);

  const selectedSubjectMeta = useMemo(() => getSubjectMeta(subject), [subject]);

  const categoryApplicable = useMemo(
    () => isCategoryApplicableForSubject(subject, category),
    [subject, category]
  );

  function updateParam(key, val) {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'ALL' || val === 'all') next.delete(key);
    else next.set(key, val);
    if (key === 'semester') {
      next.delete('subject');
    }
    setSearchParams(next);
  }

  function resetAllFilters() {
    setSearchInput('');
    setSearchParams({});
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    updateParam('search', searchInput.trim());
  }

  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <div
        style={{
          background: 'linear-gradient(120deg, #4D0AA4 0%, #1D4ED8 100%)',
          color: '#fff',
          borderRadius: 18,
          padding: '24px 28px',
          marginBottom: 20,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14
        }}
      >
        <div>
          <span className="badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', marginBottom: 8 }}>
            <BookOpen size={13} /> NISE Protected Study Materials
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: 28, fontWeight: 800 }}>Academic &amp; Safety Resources</h1>
          <p style={{ margin: 0, fontSize: 13.5, color: '#E2E8F0' }}>
            Select your Semester, Subject, and Category below. All study materials open inside the NISE DRM Reader.
          </p>
        </div>

        <button type="button" onClick={resetAllFilters} className="btn btn-sm" style={{ background: '#fff', color: '#4D0AA4' }}>
          <RotateCcw size={14} /> Reset Filters
        </button>
      </div>

      {isStudent && <CourseChangeBox initialTickets={myTickets} onSubmitted={loadTicketsIfStudent} />}

      {/* Filter Bar: Search -> 1. Semester -> 2. Subjects -> 3. Category (+ Guest/Admin Course) */}
      <div className="card" style={{ padding: 18, marginBottom: 18 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 12,
            alignItems: 'end'
          }}
        >
          {/* Search */}
          <form onSubmit={handleSearchSubmit}>
            <label className="form-label">Search</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="form-input"
                placeholder="Title or code..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" aria-label="Search">
                <Search size={16} />
              </button>
            </div>
          </form>

          {/* 1. Semester */}
          <div>
            <label className="form-label">1. Semester</label>
            <select
              className="form-select"
              value={semester}
              onChange={(e) => updateParam('semester', e.target.value)}
            >
              <option value="ALL">All Semesters</option>
              {semesterChoices.map((sem) => (
                <option key={sem} value={sem}>{sem}</option>
              ))}
            </select>
          </div>

          {/* 2. Subjects */}
          <div>
            <label className="form-label">2. Subjects</label>
            <select
              className="form-select"
              value={subject}
              onChange={(e) => updateParam('subject', e.target.value)}
            >
              <option value="ALL">All Subjects</option>
              {subjectChoices.map((code) => (
                <option key={code} value={code}>{formatSubjectOption(code)}</option>
              ))}
            </select>
          </div>

          {/* 3. Category (4 Categories) */}
          <div>
            <label className="form-label">3. Category</label>
            <select
              className="form-select"
              value={category}
              onChange={(e) => updateParam('category', e.target.value)}
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((c) => {
                const ok = isCategoryApplicableForSubject(subject, c.slug);
                return (
                  <option key={c.slug} value={c.slug}>
                    {c.code} {c.name} {ok ? `(${c.material_count})` : '(Not in Subject)'}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Course Filter for Guests / Admin only */}
          {!isStudent && (
            <div>
              <label className="form-label">Course</label>
              <select className="form-select" value={course} onChange={(e) => updateParam('course', e.target.value)}>
                <option value="ALL">All Courses</option>
                {COURSE_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 4 Category Quick Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--nise-border)', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => updateParam('category', 'all')}
            className={`btn btn-sm ${category === 'all' ? 'btn-orange' : 'btn-ghost'}`}
          >
            All Categories
          </button>
          {categories.map((c) => {
            const ok = isCategoryApplicableForSubject(subject, c.slug);
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => updateParam('category', c.slug)}
                className={`btn btn-sm ${category === c.slug ? 'btn-orange' : 'btn-ghost'}`}
                style={ok ? undefined : { opacity: 0.5 }}
                title={ok ? c.name : `${c.name} is not applicable for ${selectedSubjectMeta?.name || 'this subject'}`}
              >
                {c.code} {c.name} {ok ? `(${c.material_count})` : '(N/A)'}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, fontSize: 14, color: 'var(--nise-muted)', flexWrap: 'wrap', gap: 8 }}>
        <span>
          <Filter size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
          Showing <strong>{materials.length}</strong> protected resource(s)
        </span>
        {!user && (
          <Link to="/login" style={{ fontSize: 13, fontWeight: 600, color: 'var(--nise-purple)' }}>
            Log in to see materials specific to your enrolled course →
          </Link>
        )}
      </div>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>Loading resources...</div>
      ) : materials.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 8px' }}>
            {!categoryApplicable && selectedSubjectMeta
              ? `Not Applicable for ${selectedSubjectMeta.name} (${selectedSubjectMeta.code})`
              : 'No resources uploaded yet for this selection'}
          </h3>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 16 }}>
            {!categoryApplicable && selectedSubjectMeta
              ? `Per MSBTE 'I' Scheme, this subject only includes: ${selectedSubjectMeta.categories
                  .map((slug) => categories.find((c) => c.slug === slug)?.name || slug)
                  .join(', ')}.`
              : isStudent
              ? `No materials uploaded yet for this filter under your course (${studentCourseCode || user?.course_track}). Try resetting filters above, or request a course change if you registered under the wrong course.`
              : 'Try adjusting the Semester, Subject, Category, or Search filters.'}
          </p>
          <button type="button" onClick={resetAllFilters} className="btn btn-primary btn-sm">
            Show All Available Resources
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))', gap: 18 }}>
          {materials.map((m) => (
            <MaterialCard key={m.id} material={m} />
          ))}
        </div>
      )}
    </div>
  );
}
