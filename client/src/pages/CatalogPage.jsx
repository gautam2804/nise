import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Filter } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_CATEGORIES, FALLBACK_MATERIALS } from '../data/fallbackData.js';
import MaterialCard from '../components/MaterialCard.jsx';

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);

  const category = searchParams.get('category') || 'all';
  const pillar = searchParams.get('pillar') || 'ALL';
  const course = searchParams.get('course') || 'ALL';
  const subject = searchParams.get('subject') || 'ALL';
  const [searchText, setSearchText] = useState(searchParams.get('search') || '');

  useEffect(() => {
    setSearchText(searchParams.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    apiRequest('/catalog/categories')
      .then((d) => {
        if (d.categories?.length) setCategories(d.categories);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (pillar !== 'ALL') params.set('pillar', pillar);
    if (course !== 'ALL') params.set('course', course);
    if (subject !== 'ALL') params.set('subject', subject);
    const activeSearch = searchParams.get('search') || '';
    if (activeSearch) params.set('search', activeSearch);

    apiRequest(`/catalog/materials?${params.toString()}`)
      .then((d) => setMaterials(d.materials || []))
      .catch(() => {
        const filtered = FALLBACK_MATERIALS.filter((m) => {
          if (category !== 'all' && m.category_slug !== category) return false;
          if (pillar !== 'ALL' && m.pillar !== pillar && m.pillar !== 'BOTH') return false;
          if (course !== 'ALL' && m.msbte_course !== course) return false;
          if (subject !== 'ALL' && String(m.subject_code) !== subject) return false;
          if (activeSearch) {
            const q = activeSearch.toLowerCase();
            const hay = `${m.title} ${m.short_description} ${m.subject_code || ''} ${m.category_name}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        setMaterials(filtered);
      })
      .finally(() => setLoading(false));
  }, [category, pillar, course, subject, searchParams]);

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all' || value === 'ALL') next.delete(key);
    else next.set(key, value);
    setSearchParams(next);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    updateFilter('search', searchText.trim());
  }

  return (
    <div className="container" style={{ paddingTop: 32 }}>
      <div style={{ marginBottom: 24 }}>
        <span className="badge badge-purple" style={{ marginBottom: 8 }}>Advance Diploma In Industrial Safety • Semester II</span>
      </div>

      <div className="card" style={{ padding: 18, marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}>
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <label className="form-label">Search</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="form-input"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Unit 1, 28214, 28215..."
                  style={{ paddingLeft: 34 }}
                />
                <Search size={15} color="#64748B" style={{ position: 'absolute', left: 11, top: 13 }} />
              </div>
            </div>
          </form>

          <div>
            <label className="form-label">Subject Code (Sem II)</label>
            <select className="form-select" value={subject} onChange={(e) => updateFilter('subject', e.target.value)}>
              <option value="ALL">All Subjects (28214 & 28215)</option>
              <option value="28214">28214 — Construction Safety</option>
              <option value="28215">28215 — Safety In Engg. Industries</option>
            </select>
          </div>

          <div>
            <label className="form-label">Category</label>
            <select className="form-select" value={category} onChange={(e) => updateFilter('category', e.target.value)}>
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.code} {c.name} ({c.material_count})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">MSBTE Diploma</label>
            <select className="form-select" value={course} onChange={(e) => updateFilter('course', e.target.value)}>
              <option value="ALL">All Diplomas</option>
              <option value="ADIS">ADIS / Diploma in Industrial Safety</option>
              <option value="FR">FR — Fire & Safety</option>
              <option value="FS">FS — Industrial Safety</option>
              <option value="EZ">EZ — Environmental Engineering</option>
            </select>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ fontSize: 14, color: 'var(--nise-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Filter size={14} /> Showing <strong>{materials.length}</strong> protected resource(s)
        </div>
        {(category !== 'all' || pillar !== 'ALL' || course !== 'ALL' || subject !== 'ALL' || searchParams.get('search')) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setSearchText('');
              setSearchParams({});
            }}
          >
            Clear Filters
          </button>
        )}
      </div>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--nise-muted)' }}>
          Loading resources...
        </div>
      ) : materials.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 8px' }}>No matching materials found</h3>
          <p style={{ margin: '0 0 16px', color: 'var(--nise-muted)' }}>Try clearing filters or browsing another category.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setSearchParams({})}>
            Show All Materials
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
          {materials.map((m) => (
            <MaterialCard key={m.id} material={m} />
          ))}
        </div>
      )}
    </div>
  );
}
