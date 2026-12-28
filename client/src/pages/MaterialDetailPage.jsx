import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  BookOpen,
  ShoppingCart,
  Zap,
  Eye,
  Lock,
  CalendarClock,
  MonitorSmartphone,
  ArrowLeft
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { FALLBACK_MATERIALS } from '../data/fallbackData.js';
import { useAuth } from '../context/AuthContext.jsx';
import CourseChangeBox from '../components/CourseChangeBox.jsx';
import { cleanMaterialTitle } from '../utils/courses.js';

export default function MaterialDetailPage() {
  const { slug } = useParams();
  const { user, refreshCart } = useAuth();
  const navigate = useNavigate();

  const [material, setMaterial] = useState(null);
  const [isOwned, setIsOwned] = useState(false);
  const [license, setLicense] = useState(null);
  const [courseRestrictedMsg, setCourseRestrictedMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState(null);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);

  const canPurchase = Boolean(
    razorpayEnabled || (user && user.role === 'admin')
  );

  useEffect(() => {
    apiRequest('/orders/payment-config')
      .then((cfg) => setRazorpayEnabled(Boolean(cfg.razorpayEnabled)))
      .catch(() => setRazorpayEnabled(false));
  }, []);

  useEffect(() => {
    setLoading(true);
    setCourseRestrictedMsg('');
    apiRequest(`/catalog/materials/${slug}`)
      .then((d) => {
        setMaterial(d.material);
        setIsOwned(d.isOwned);
        setLicense(d.license);
      })
      .catch((err) => {
        if (err?.data?.code === 'COURSE_RESTRICTED') {
          setMaterial(null);
          setCourseRestrictedMsg(err.message);
          return;
        }
        const fb = FALLBACK_MATERIALS.find((m) => m.slug === slug);
        if (fb) {
          setMaterial(fb);
          setIsOwned(Boolean(fb.isOwned));
          setLicense(fb.isOwned ? { license_key: `DEMO-TEST-${fb.subject_code || fb.id}` } : null);
        } else {
          setMaterial(null);
        }
      })
      .finally(() => setLoading(false));
  }, [slug, user]);

  async function handleAddToCart() {
    if (!user) {
      navigate(`/login?redirect=/materials/${slug}`);
      return;
    }
    try {
      await apiRequest('/cart', {
        method: 'POST',
        body: JSON.stringify({ materialId: material.id })
      });
      await refreshCart();
      setStatusMsg({ type: 'success', text: 'Added to your cart!' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    }
  }

  function handleBuyNow() {
    if (!user) {
      navigate(`/login?redirect=/materials/${slug}`);
      return;
    }
    navigate(`/checkout?direct=${material.id}`);
  }

  if (loading) {
    return <div className="container" style={{ padding: '48px 20px', textAlign: 'center' }}>Loading material details...</div>;
  }

  if (courseRestrictedMsg) {
    return (
      <div className="container" style={{ padding: '42px 20px', maxWidth: 680 }}>
        <div className="card" style={{ padding: 28 }}>
          <h2 style={{ margin: '0 0 8px' }}>Course Access Restricted</h2>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 18 }}>{courseRestrictedMsg}</p>
          <CourseChangeBox compact />
          <Link to="/catalog" className="btn btn-primary btn-sm">Back to My Course Resources</Link>
        </div>
      </div>
    );
  }

  if (!material) {
    return (
      <div className="container" style={{ padding: '48px 20px', textAlign: 'center' }}>
        <h2>Material not found</h2>
        <Link to="/catalog" className="btn btn-primary btn-sm">Back to Catalog</Link>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <Link to="/catalog" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--nise-purple)', fontWeight: 600, marginBottom: 18 }}>
        <ArrowLeft size={16} /> Back to All Materials
      </Link>

      {statusMsg && (
        <div className={`alert ${statusMsg.type === 'success' ? 'alert-success' : 'alert-error'}`}>
          {statusMsg.text}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 28, alignItems: 'start' }}>
        <div
          className="card"
          style={{
            background: `linear-gradient(145deg, ${material.cover_color || '#4D0AA4'} 0%, #0F172A 100%)`,
            color: '#fff',
            padding: 32,
            borderRadius: 20
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
            <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
              {material.category_code} {material.category_name}
            </span>
            {material.subject_code && (
              <span className="badge" style={{ background: '#FACC15', color: '#0F172A' }}>
                Sub Code: {material.subject_code}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 12px', lineHeight: 1.25 }}>{cleanMaterialTitle(material.title, material.subject_code)}</h1>
          <p style={{ fontSize: 14, color: '#E2E8F0', margin: '0 0 24px' }}>{material.short_description}</p>

          <div className="responsive-2col" style={{ fontSize: 13 }}>
            <div style={{ background: 'rgba(255,255,255,0.10)', padding: 12, borderRadius: 10 }}>
              <div style={{ opacity: 0.75, fontSize: 11 }}>Format</div>
              <strong>{material.material_type}</strong>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.10)', padding: 12, borderRadius: 10 }}>
              <div style={{ opacity: 0.75, fontSize: 11 }}>Length</div>
              <strong>{material.page_count} Pages ({material.language})</strong>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.10)', padding: 12, borderRadius: 10 }}>
              <div style={{ opacity: 0.75, fontSize: 11 }}>Course / Semester</div>
              <strong>{material.msbte_course} {material.semester ? `• ${material.semester}` : ''}</strong>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.10)', padding: 12, borderRadius: 10 }}>
              <div style={{ opacity: 0.75, fontSize: 11 }}>Access Validity</div>
              <strong>{material.license_days} Days</strong>
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 28 }}>
          <h2 style={{ margin: '0 0 10px', fontSize: 20 }}>Overview & Contents</h2>
          <p style={{ color: '#475569', fontSize: 14.5, margin: '0 0 22px', lineHeight: 1.7 }}>
            {material.full_description || material.short_description}
          </p>

          <div
            style={{
              background: '#F8FAFC',
              border: '1px solid var(--nise-border)',
              borderRadius: 12,
              padding: 16,
              marginBottom: 22
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--nise-purple)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={17} /> DRM Protection Included
            </div>
            <div style={{ display: 'grid', gap: 8, fontSize: 13, color: '#334155' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Lock size={14} color="#F97316" /> Viewable exclusively inside NISE Protected Web Reader (no raw PDF download).
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CalendarClock size={14} color="#F97316" /> Individual license valid for {material.license_days} days with dynamic per-page student watermark.
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MonitorSmartphone size={14} color="#F97316" /> Copy, print, save, and unauthorized multi-device circulation blocked.
              </div>
            </div>
          </div>

          {isOwned ? (
            <div className="alert alert-success" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <strong>Unlocked in Your Library!</strong> License Key: <code>{license?.license_key}</code>
              </div>
              <Link to={`/reader/${material.id}`} className="btn btn-primary">
                <BookOpen size={16} /> Open Full {material.page_count} Pages in Protected Reader
              </Link>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 18 }}>
                <span style={{ fontSize: 32, fontWeight: 800, color: 'var(--nise-purple)' }}>
                  ₹{Number(material.price_inr).toFixed(0)}
                </span>
                {material.original_price_inr && (
                  <span style={{ fontSize: 16, color: '#94A3B8', textDecoration: 'line-through' }}>
                    ₹{Number(material.original_price_inr).toFixed(0)}
                  </span>
                )}
                <span className="badge badge-green">Instant Unlock After Payment</span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={!canPurchase}
                  className="btn btn-orange"
                  style={{ flex: 1 }}
                  title={canPurchase ? 'Buy Now' : 'Online checkout temporarily unavailable'}
                >
                  {canPurchase ? <Zap size={16} /> : <Lock size={16} />}
                  {canPurchase ? 'Buy Now' : 'Purchase Locked'}
                </button>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!canPurchase}
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  title={canPurchase ? 'Add to Cart' : 'Locked until Razorpay payment gateway is live'}
                >
                  {canPurchase ? <ShoppingCart size={16} /> : <Lock size={16} />}
                  {canPurchase ? 'Add to Cart' : 'Cart Locked'}
                </button>
                <Link to={`/reader/${material.id}?mode=preview`} className="btn btn-outline" style={{ width: '100%' }}>
                  <Eye size={16} /> Preview First {material.preview_pages} Pages Free
                </Link>
              </div>
              {!canPurchase && (
                <div className="alert alert-info" style={{ marginTop: 12, marginBottom: 0, fontSize: 13 }}>
                  <Lock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                  Online purchases are temporarily unavailable while payment gateway setup is being finalized.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
