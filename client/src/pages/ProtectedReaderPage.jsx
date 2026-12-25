import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  ShieldCheck,
  Lock,
  ArrowLeft,
  EyeOff
} from 'lucide-react';
import { API_BASE, apiRequest } from '../api/client.js';
import { FALLBACK_MATERIALS } from '../data/fallbackData.js';
import { useAuth } from '../context/AuthContext.jsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export default function ProtectedReaderPage() {
  const { materialId } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const requestedMode = searchParams.get('mode') === 'preview' ? 'preview' : 'full';

  const canvasRef = useRef(null);
  const localPdfDocRef = useRef(null);
  const firstPageTokenRef = useRef(null);
  const renderTaskRef = useRef(null);

  const [meta, setMeta] = useState(null);
  const [drm, setDrm] = useState(null);
  const [isLocalTestPdf, setIsLocalTestPdf] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [blurred, setBlurred] = useState(() => {
    try {
      return sessionStorage.getItem('nise_capture_lock') === '1' || !document.hasFocus() || document.hidden;
    } catch {
      return false;
    }
  });

  // Anti-copy, anti-print, anti-devtools & browser-level screenshot/capture blackout shield
  useEffect(() => {
    const isLocked = () => {
      try {
        return sessionStorage.getItem('nise_capture_lock') === '1';
      } catch {
        return false;
      }
    };
    const setLock = (val) => {
      try {
        if (val) sessionStorage.setItem('nise_capture_lock', '1');
        else sessionStorage.removeItem('nise_capture_lock');
      } catch {
        // ignore
      }
    };

    const triggerBlackout = (requireManualClick = false) => {
      if (requireManualClick) setLock(true);
      setBlurred(true);
    };

    if (isLocked() || !document.hasFocus() || document.hidden) {
      setBlurred(true);
    }

    const preventContext = (e) => e.preventDefault();
    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      // Block save, print, copy, view-source, select-all, and DevTools shortcuts
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c', 'u', 'a'].includes(key)) {
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c', 's', '3', '4', '5'].includes(key)) {
        e.preventDefault();
        triggerBlackout(true);
      }
      // Lock behind manual resume on PrintScreen, F12, or Windows/Meta key (Win+Shift+S / Win+Shift+R)
      if (e.key === 'PrintScreen' || e.key === 'F12' || e.key === 'Meta' || e.metaKey) {
        if (e.key === 'PrintScreen' || e.key === 'F12') e.preventDefault();
        triggerBlackout(true);
        try {
          navigator.clipboard?.writeText?.('Screenshots disabled by NISE DRM.');
        } catch {
          // ignore clipboard permission denial
        }
      }
    };
    const handleKeyUp = (e) => {
      if (e.key === 'PrintScreen') {
        triggerBlackout(true);
        try {
          navigator.clipboard?.writeText?.('Screenshots disabled by NISE DRM.');
        } catch {
          // ignore
        }
      }
    };
    const onBlur = () => setBlurred(true);
    const onFocus = () => {
      if (!isLocked()) setBlurred(false);
    };
    const onVisibility = () => {
      if (document.hidden) setBlurred(true);
      else if (!isLocked()) setBlurred(false);
    };

    // Allow clearing manual lock only when user clicks the shield explicitly
    window.__niseClearCaptureLock = () => {
      setLock(false);
      setBlurred(false);
    };

    // Block in-page browser screen capture (getDisplayMedia) while reader is open
    const mediaDevices = navigator.mediaDevices;
    const origGetDisplayMedia = mediaDevices?.getDisplayMedia?.bind(mediaDevices);
    if (mediaDevices && origGetDisplayMedia) {
      try {
        mediaDevices.getDisplayMedia = async () => {
          triggerBlackout(true);
          throw new Error('Screen recording is blocked inside the NISE Protected Reader.');
        };
      } catch {
        // ignore if non-configurable
      }
    }

    document.addEventListener('contextmenu', preventContext);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      delete window.__niseClearCaptureLock;
      document.removeEventListener('contextmenu', preventContext);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      if (mediaDevices && origGetDisplayMedia) {
        try {
          mediaDevices.getDisplayMedia = origGetDisplayMedia;
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    localPdfDocRef.current = null;

    async function initReader() {
      setLoading(true);
      setError('');
      try {
        let data;
        try {
          data = await apiRequest(`/reader/${materialId}/init?mode=${requestedMode}`);
        } catch (err) {
          if (err.data?.code === 'PURCHASE_REQUIRED') {
            data = await apiRequest(`/reader/${materialId}/init?mode=preview`);
          } else {
            throw err;
          }
        }
        if (cancelled) return;
        firstPageTokenRef.current = data.firstPageToken || null;
        setIsLocalTestPdf(false);
        setMeta(data.material);
        setDrm(data.drm);
        setCurrentPage(1);
      } catch (err) {
        // Fallback ONLY when backend server is unreachable AND user is in offline local demo mode
        const isServerUnreachable = !err.status || err.status >= 500;
        const fb = isServerUnreachable && user?.isOfflineDemo
          ? FALLBACK_MATERIALS.find((m) => String(m.id) === String(materialId))
          : null;
        if (fb && fb.publicPdfPath) {
          try {
            const pdfDoc = await pdfjsLib.getDocument(encodeURI(fb.publicPdfPath)).promise;
            if (cancelled) return;
            localPdfDocRef.current = pdfDoc;
            const isPreview = requestedMode === 'preview' || !fb.isOwned;
            const totalPages = pdfDoc.numPages;
            const allowedPages = isPreview ? Math.min(fb.preview_pages || 5, totalPages) : totalPages;

            setIsLocalTestPdf(true);
            setMeta({
              id: fb.id,
              title: fb.title,
              slug: fb.slug,
              material_type: fb.material_type,
              category_name: fb.category_name,
              totalPages,
              allowedPages,
              isPreview
            });
            setDrm({
              licenseKey: isPreview ? 'TEST-PREVIEW' : `TEST-LOCAL-${fb.subject_code}`,
              expiresAt: null,
              watermarkOwner: user
                ? `${user.full_name} (${user.student_code}) • ${user.email}`
                : 'NISE TEST READER • DO NOT DISTRIBUTE'
            });
            setCurrentPage(1);
          } catch (pdfErr) {
            if (!cancelled) setError(pdfErr.message || err.message);
          }
        } else if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    initReader();
    return () => {
      cancelled = true;
    };
  }, [materialId, requestedMode]);

  async function renderPdfPageToCanvas(page) {
    const viewport = page.getViewport({ scale });
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
    }

    // Supersample at >= 2x (up to 3x on HiDPI displays) for razor-sharp text and slide graphics
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.maxWidth = '100%';
    canvas.style.height = 'auto';

    const task = page.render({
      canvasContext: ctx,
      viewport,
      transform: [dpr, 0, 0, dpr, 0, 0]
    });
    renderTaskRef.current = task;
    await task.promise;
  }

  async function drawServerPage(pageNum, modeFlag, preIssuedToken = null) {
    setRendering(true);
    try {
      let token = preIssuedToken;
      if (!token) {
        const tokenRes = await apiRequest(`/reader/${materialId}/page-token/${pageNum}?mode=${modeFlag}`);
        token = tokenRes.token;
      }

      const response = await fetch(
        `${API_BASE}/reader/${materialId}/page/${pageNum}?token=${encodeURIComponent(token)}`
      );
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to stream protected page.');
      }

      const arrayBuffer = await response.arrayBuffer();
      const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const page = await pdfDoc.getPage(1);
      await renderPdfPageToCanvas(page);
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        setError(err.message);
      }
    } finally {
      setRendering(false);
    }
  }

  async function drawLocalPage(pdfDoc, pageNum) {
    setRendering(true);
    try {
      const page = await pdfDoc.getPage(pageNum);
      await renderPdfPageToCanvas(page);
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        setError(err.message);
      }
    } finally {
      setRendering(false);
    }
  }

  useEffect(() => {
    if (meta && !loading) {
      if (isLocalTestPdf && localPdfDocRef.current) {
        drawLocalPage(localPdfDocRef.current, currentPage);
      } else if (!isLocalTestPdf) {
        const preToken = currentPage === 1 ? firstPageTokenRef.current : null;
        if (currentPage === 1) firstPageTokenRef.current = null;
        drawServerPage(currentPage, meta.isPreview ? 'preview' : 'full', preToken);
      }
    }
  }, [meta, loading, currentPage, scale, isLocalTestPdf]);

  if (loading) {
    return <div className="container" style={{ padding: '60px 20px', textAlign: 'center' }}>Initializing DRM Protected Reader...</div>;
  }

  if (error && !meta) {
    return (
      <div className="container" style={{ padding: '48px 20px', maxWidth: 600 }}>
        <div className="alert alert-error">{error}</div>
        <Link to="/library" className="btn btn-primary btn-sm">Back to My Library</Link>
      </div>
    );
  }

  return (
    <div style={{ background: '#0F172A', minHeight: 'calc(100vh - 80px)', color: '#fff', padding: '18px 0 40px' }}>
      <div className="container">
        <div
          className="no-print-drm"
          style={{
            background: '#1E293B',
            borderRadius: 14,
            padding: '12px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 14,
            border: '1px solid rgba(255,255,255,0.1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link to={meta?.isPreview ? `/materials/${meta.slug}` : '/library'} className="btn btn-ghost btn-sm">
              <ArrowLeft size={15} /> Back
            </Link>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{meta?.title}</div>
              <div style={{ fontSize: 12, color: '#94A3B8', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={13} color="#4ADE80" />
                {meta?.isPreview
                  ? `Sample Preview (${meta.allowedPages} of ${meta.totalPages} pages)`
                  : `Licensed DRM Stream • Key: ${drm?.licenseKey}`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={currentPage <= 1 || rendering}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} /> Prev
            </button>
            <span style={{ fontSize: 13.5, fontWeight: 600, padding: '0 6px' }}>
              Page {currentPage} / {meta?.allowedPages}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={currentPage >= (meta?.allowedPages || 1) || rendering}
              onClick={() => setCurrentPage((p) => Math.min(meta.allowedPages, p + 1))}
            >
              Next <ChevronRight size={16} />
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
              title="Zoom Out"
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
              title="Zoom In"
            >
              <ZoomIn size={16} />
            </button>
          </div>
        </div>

        <div
          className="no-print-drm"
          style={{
            background: 'rgba(77, 10, 164, 0.35)',
            border: '1px solid rgba(167, 139, 250, 0.35)',
            borderRadius: 10,
            padding: '8px 14px',
            marginBottom: 16,
            fontSize: 12.5,
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8
          }}
        >
          <span>
            <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
            <strong>Protected Canvas Stream:</strong> Download, print & text copy disabled. Watermarked for <strong>{drm?.watermarkOwner}</strong>
          </span>
          {isLocalTestPdf && <span style={{ color: '#FACC15' }}>Local PDF Test Preview</span>}
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <div
          className="drm-protected-surface"
          onCopy={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            overflowX: 'auto',
            padding: 12,
            background: '#1E293B',
            borderRadius: 16
          }}
        >
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <canvas
              ref={canvasRef}
              style={{
                display: 'block',
                maxWidth: '100%',
                height: 'auto',
                borderRadius: 8,
                boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
                pointerEvents: 'none',
                visibility: blurred ? 'hidden' : 'visible'
              }}
            />
            {!blurred && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gridTemplateRows: 'repeat(3, 1fr)',
                  placeItems: 'center',
                  overflow: 'hidden',
                  padding: 12
                }}
              >
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={idx}
                    style={{
                      transform: 'rotate(-26deg)',
                      color: 'rgba(77, 10, 164, 0.14)',
                      fontSize: 'clamp(10px, 1.5vw, 15px)',
                      fontWeight: 800,
                      textAlign: 'center',
                      maxWidth: '95%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {drm?.watermarkOwner}
                  </div>
                ))}
              </div>
            )}
          </div>

          {blurred && (
            <div
              onClick={() => (window.__niseClearCaptureLock ? window.__niseClearCaptureLock() : setBlurred(false))}
              style={{
                position: 'absolute',
                inset: 0,
                display: 'grid',
                placeItems: 'center',
                background: '#020617',
                cursor: 'pointer',
                zIndex: 10
              }}
            >
              <div style={{ textAlign: 'center', padding: 24 }}>
                <EyeOff size={40} color="#FACC15" />
                <h3 style={{ margin: '10px 0 6px' }}>Screen Protection Active</h3>
                <p style={{ margin: 0, fontSize: 13, color: '#CBD5E1' }}>
                  Content hidden while window is inactive or capture shortcut detected. Click here to resume reading.
                </p>
              </div>
            </div>
          )}
        </div>

        {meta?.isPreview && (
          <div
            className="no-print-drm"
            style={{
              marginTop: 18,
              background: 'linear-gradient(90deg, #4D0AA4, #EA580C)',
              borderRadius: 14,
              padding: '16px 22px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}
          >
            <div>
              <strong>Viewing Sample Preview ({meta.allowedPages} of {meta.totalPages} pages)</strong>
              <div style={{ fontSize: 13, opacity: 0.9 }}>
                Purchase this resource to unlock all {meta.totalPages} pages with your personal NISE DRM license.
              </div>
            </div>
            <Link to={`/materials/${meta.slug}`} className="btn btn-sm" style={{ background: '#fff', color: '#4D0AA4' }}>
              View Full Book Details
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
