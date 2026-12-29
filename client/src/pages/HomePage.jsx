import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  GraduationCap,
  Factory,
  ShieldCheck,
  BookOpen,
  FileText,
  Presentation,
  ClipboardCheck,
  ArrowRight,
  CheckCircle2,
  Flame,
  HardHat,
  Cog,
  Leaf
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_CATEGORIES, FALLBACK_MATERIALS } from '../data/fallbackData.js';
import MaterialCard from '../components/MaterialCard.jsx';

const MSBTE_COURSES = [
  { code: 'FR', name: 'Fire & Safety', bg: '#EFF6FF', border: '#BFDBFE', color: '#1D4ED8', Icon: Flame },
  { code: 'FS', name: 'Industrial Safety', bg: '#F0FDF4', border: '#BBF7D0', color: '#15803D', Icon: HardHat },
  { code: 'ADIS', name: 'Adv. Diploma in Industrial Safety', bg: '#F5F3FF', border: '#DDD6FE', color: '#6D28D9', Icon: Cog },
  { code: 'EZ', name: 'Environmental Engineering', bg: '#FFFBEB', border: '#FDE68A', color: '#B45309', Icon: Leaf }
];

const INDUSTRY_GROUPS = [
  { label: 'Textbooks & Study Guides', slug: 'textbooks' },
  { label: "Training PPT's", slug: 'training-ppt' },
  { label: 'Question Banks (MCQs)', slug: 'question-banks' },
  { label: 'Practical Journals', slug: 'practical-journals' }
];

export default function HomePage() {
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [featured, setFeatured] = useState(FALLBACK_MATERIALS);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest('/catalog/categories')
      .then((d) => {
        if (d.categories?.length) setCategories(d.categories);
      })
      .catch(() => {});
    apiRequest('/catalog/materials?featured=true')
      .then((d) => {
        if (d.materials?.length) setFeatured(d.materials);
      })
      .catch(() => {});
  }, []);

  function handleSearch(e) {
    e.preventDefault();
    navigate(`/catalog?search=${encodeURIComponent(searchQuery.trim())}`);
  }

  return (
    <div>
      {/* Compact Hero Banner so MSBTE & INDUSTRIES appear above the fold */}
      <section
        style={{
          background: 'linear-gradient(120deg, #1E0845 0%, #4D0AA4 55%, #0F172A 100%)',
          color: '#fff',
          padding: '24px 0 44px',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div className="container">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
            <div style={{ flex: '1 1 540px', minWidth: 0 }}>
              <span
                className="badge"
                style={{
                  background: 'rgba(249, 115, 22, 0.2)',
                  color: '#FDBA74',
                  border: '1px solid rgba(249,115,22,0.4)',
                  fontSize: 12.5,
                  padding: '3px 10px',
                  marginBottom: 8
                }}
              >
                <ShieldCheck size={13} /> National Institute of Skill Education (NISE)
              </span>
              <h1 style={{ fontSize: 'clamp(21px, 3.2vw, 34px)', fontWeight: 800, margin: '0 0 6px', lineHeight: 1.15 }}>
                Digital Knowledge Platform
              </h1>
              <p style={{ fontSize: 14.5, color: '#E2E8F0', margin: '0 0 12px' }}>
                Your One-Stop Learning Hub for <strong style={{ color: '#FACC15' }}>Academic</strong> &{' '}
                <strong style={{ color: '#FB923C' }}>Industrial Safety Education</strong> — textbooks, handouts, SOPs, training PPTs & MCQ mock tests.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5, color: '#E2E8F0' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CheckCircle2 size={14} color="#F97316" /> Academic Resources
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CheckCircle2 size={14} color="#F97316" /> Industry Training Content
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CheckCircle2 size={14} color="#F97316" /> Job & Skill Ready Learning
                </span>
              </div>
            </div>

            <form
              onSubmit={handleSearch}
              style={{
                flex: '1 1 340px',
                maxWidth: 460,
                display: 'flex',
                gap: 8,
                background: '#fff',
                padding: 5,
                borderRadius: 12,
                boxShadow: '0 12px 26px rgba(0,0,0,0.22)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 10, color: '#64748B' }}>
                <Search size={17} />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 28214, 28215, Construction Safety..."
                style={{ border: 'none', outline: 'none', flex: 1, minWidth: 0, fontSize: 13.5, color: '#1E293B' }}
              />
              <button type="submit" className="btn btn-orange btn-sm">
                Search
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Two Primary Pillars: MSBTE + INDUSTRIES */}
      <section className="container" style={{ marginTop: -24, position: 'relative', zIndex: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 22 }}>
          <div className="card" style={{ padding: 24, borderTop: '4px solid var(--nise-purple)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: '#EFF6FF', color: '#1D4ED8', display: 'grid', placeItems: 'center' }}>
                  <GraduationCap size={24} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 20, color: '#1E293B' }}>MSBTE</h2>
                  <div style={{ fontSize: 13, color: 'var(--nise-muted)' }}>Academic Resources • 4 Diploma Courses</div>
                </div>
              </div>
              <Link to="/catalog?pillar=MSBTE" className="btn btn-primary btn-sm">
                Explore <ArrowRight size={14} />
              </Link>
            </div>

            <div className="responsive-2col" style={{ gap: 12, marginBottom: 16 }}>
              {MSBTE_COURSES.map(({ code, name, bg, border, color, Icon }) => (
                <Link
                  key={code}
                  to={`/catalog?pillar=MSBTE&course=${code}`}
                  style={{
                    background: bg,
                    border: `1px solid ${border}`,
                    borderRadius: 12,
                    padding: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 800, fontSize: 16, color }}>{code}</span>
                    <Icon size={18} color={color} />
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>{name}</span>
                </Link>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid var(--nise-border)', fontSize: 12 }}>
              <Link to="/catalog?category=textbooks" className="badge badge-purple"><BookOpen size={12} /> Textbooks</Link>
              <Link to="/catalog?category=training-ppt" className="badge badge-purple"><Presentation size={12} /> Training PPT&apos;s</Link>
              <Link to="/catalog?category=question-banks" className="badge badge-purple"><FileText size={12} /> Question Banks</Link>
              <Link to="/catalog?category=practical-journals" className="badge badge-purple"><FileText size={12} /> Practical Journals</Link>
              <Link to="/mock-test" className="badge badge-orange"><ClipboardCheck size={12} /> 18 Mock Tests</Link>
            </div>
          </div>

          <div className="card" style={{ padding: 24, borderTop: '4px solid #16A34A' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: '#DCFCE7', color: '#15803D', display: 'grid', placeItems: 'center' }}>
                  <Factory size={24} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: 20, color: '#1E293B' }}>INDUSTRIES</h2>
                  <div style={{ fontSize: 13, color: 'var(--nise-muted)' }}>Industrial Knowledge Resources</div>
                </div>
              </div>
              <Link to="/catalog?pillar=INDUSTRIES" className="btn btn-sm" style={{ background: '#16A34A', color: '#fff' }}>
                Explore <ArrowRight size={14} />
              </Link>
            </div>

            <div className="responsive-2col">
              {INDUSTRY_GROUPS.map((g) => (
                <Link
                  key={g.label}
                  to={`/catalog?pillar=INDUSTRIES&category=${g.slug}`}
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid var(--nise-border)',
                    borderRadius: 12,
                    padding: '13px 14px',
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: '#1E293B',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <span>{g.label}</span>
                  <ArrowRight size={14} color="#16A34A" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Diploma in Industrial Safety Showcase (28214 & 28215 + 18 Mock Tests) */}
      <section className="container" style={{ marginTop: 40 }}>
        <div
          className="card"
          style={{
            padding: 24,
            background: 'linear-gradient(120deg, #F5F3FF 0%, #FFF7ED 100%)',
            border: '1.5px solid #DDD6FE'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginBottom: 18 }}>
            <div>
              <span className="badge badge-purple" style={{ marginBottom: 6 }}>
                Advanced Diploma in Industrial Safety • Semester I &amp; II (9 Subjects)
              </span>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
                Subject Code 28214 & 28215 — Study Books, MCQ Banks & 18 Mock Tests
              </h2>
            </div>
            <Link to="/mock-test" className="btn btn-orange btn-sm">
              <ClipboardCheck size={15} /> View All 18 Mock Tests (70 Marks Each)
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <div className="card" style={{ padding: 18, borderLeft: '4px solid #1D4ED8' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#1D4ED8' }}>SUBJECT CODE: 28214</div>
              <h3 style={{ margin: '4px 0 8px', fontSize: 17 }}>Construction Safety</h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--nise-muted)' }}>
                1 Study Book (147p) + 1 MCQ Book (78p) + <strong>6 Unit Training PPTs</strong> + 9 Online Mock Tests.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/catalog?subject=28214" className="btn btn-primary btn-sm">All 28214 (8)</Link>
                <Link to="/catalog?subject=28214&category=training-ppt" className="btn btn-outline btn-sm">6 Unit PPTs</Link>
                <Link to="/mock-test?subject=28214" className="btn btn-ghost btn-sm">9 Mock Tests</Link>
              </div>
            </div>

            <div className="card" style={{ padding: 18, borderLeft: '4px solid #4D0AA4' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#4D0AA4' }}>SUBJECT CODE: 28215</div>
              <h3 style={{ margin: '4px 0 8px', fontSize: 17 }}>Safety In Engineering Industries</h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--nise-muted)' }}>
                1 Study Book (162p) + 1 MCQ Book (73p) + <strong>5 Unit Training PPTs</strong> (Units 2–6) + 9 Online Mock Tests.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link to="/catalog?subject=28215" className="btn btn-primary btn-sm">All 28215 (7)</Link>
                <Link to="/catalog?subject=28215&category=training-ppt" className="btn btn-outline btn-sm">5 Unit PPTs</Link>
                <Link to="/mock-test?subject=28215" className="btn btn-ghost btn-sm">9 Mock Tests</Link>
              </div>
            </div>

            <div className="card" style={{ padding: 18, borderLeft: '4px solid #EA580C' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#EA580C' }}>EXAM PATTERN OVERVIEW</div>
              <h3 style={{ margin: '4px 0 8px', fontSize: 17 }}>18 Mock Tests • 70 Marks Each</h3>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--nise-muted)' }}>
                35 Questions per test • 2 Marks each • Total 70 Marks • 45 minutes timer with Question Palette.
              </p>
              <Link to="/mock-test" className="btn btn-orange btn-sm">Launch Mock Test Portal</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Protected Materials */}
      <section className="container" style={{ marginTop: 48 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
          <div>
            <span className="badge badge-orange" style={{ marginBottom: 8 }}>Featured Study Books, PPTs &amp; MCQ Banks</span>
            <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>Featured Safety & Academic Materials</h2>
          </div>
          <Link to="/catalog" className="btn btn-outline btn-sm">
            Browse All Materials <ArrowRight size={14} />
          </Link>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
          {featured.map((m) => (
            <MaterialCard key={m.id} material={m} />
          ))}
        </div>
      </section>

      {/* 4 Knowledge Categories Grid */}
      <section className="container" style={{ marginTop: 56 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', flexWrap: 'wrap', gap: 12, marginBottom: 22 }}>
          <div>
            <span className="badge badge-purple" style={{ marginBottom: 8 }}>Digital Library Structure</span>
            <h2 style={{ margin: 0, fontSize: 26, fontWeight: 700 }}>4 Digital Resource Categories</h2>
          </div>
          <Link to="/mock-test" className="btn btn-primary btn-sm">
            <ClipboardCheck size={15} /> Go to Online Mock Tests
          </Link>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/catalog?category=${cat.slug}`}
              className="card"
              style={{
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                borderLeft: cat.is_priority ? '4px solid var(--nise-orange)' : '4px solid var(--nise-purple)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--nise-purple)' }}>
                  {cat.code}
                </span>
                <span className="badge" style={{ background: '#F1F5F9', color: '#475569', fontSize: 11 }}>
                  {cat.material_count} items
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#0F172A' }}>{cat.name}</div>
              <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>{cat.description}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
