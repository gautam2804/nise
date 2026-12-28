import { Link } from 'react-router-dom';
import { BookOpen, Lock, CheckCircle2, FileText, Eye } from 'lucide-react';
import { cleanMaterialTitle } from '../utils/courses.js';

export default function MaterialCard({ material }) {
  return (
    <div
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease'
      }}
    >
      <div
        style={{
          background: `linear-gradient(135deg, ${material.cover_color || '#4D0AA4'} 0%, #11183D 100%)`,
          color: '#fff',
          padding: '18px 18px 16px',
          position: 'relative'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              background: 'rgba(255,255,255,0.16)',
              padding: '3px 9px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 600
            }}
          >
            {material.category_code} {material.category_name}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            {material.subject_code && (
              <span
                style={{
                  background: '#FACC15',
                  color: '#0F172A',
                  padding: '3px 9px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 800
                }}
              >
                Code: {material.subject_code}
              </span>
            )}
            {material.msbte_course && material.msbte_course !== 'NONE' && (
              <span
                style={{
                  background: '#F97316',
                  padding: '3px 9px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700
                }}
              >
                {material.msbte_course}
              </span>
            )}
          </div>
        </div>
        <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700, lineHeight: 1.35 }}>
          {cleanMaterialTitle(material.title, material.subject_code)}
        </h3>
      </div>

      <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12, fontSize: 12, color: '#475569', alignItems: 'center' }}>
          <span className="badge badge-purple">
            <FileText size={12} /> {material.material_type}
          </span>
          <span className="badge" style={{ background: '#F1F5F9', color: '#334155' }}>
            {material.page_count} Pages
          </span>
          <span className="badge" style={{ background: '#FFFBEB', color: '#92400E' }}>
            <Lock size={11} /> DRM
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 12,
            borderTop: '1px solid var(--nise-border)',
            gap: 8,
            flexWrap: 'wrap'
          }}
        >
          <div>
            {material.isOwned ? (
              <span className="badge badge-green">
                <CheckCircle2 size={13} /> In My Library
              </span>
            ) : (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--nise-purple)' }}>
                  ₹{Number(material.price_inr).toFixed(0)}
                </span>
                {material.original_price_inr && Number(material.original_price_inr) > Number(material.price_inr) && (
                  <span style={{ fontSize: 13, color: '#94A3B8', textDecoration: 'line-through' }}>
                    ₹{Number(material.original_price_inr).toFixed(0)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <Link to={`/reader/${material.id}?mode=preview`} className="btn btn-outline btn-sm" title="Preview in Protected Reader">
              <Eye size={14} /> Preview
            </Link>
            {material.isOwned ? (
              <Link to={`/reader/${material.id}`} className="btn btn-primary btn-sm">
                <BookOpen size={14} /> Read
              </Link>
            ) : (
              <Link to={`/materials/${material.slug}`} className="btn btn-orange btn-sm">
                Details
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
