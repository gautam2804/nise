import express from 'express';
import { query } from '../config/db.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { renderProtectedSinglePage, signPageToken, verifyPageToken } from '../services/pdfDrm.js';
import { extractCourseCode } from '../utils/courses.js';

const router = express.Router();

function parseDbDate(val) {
  if (!val) return new Date(0);
  if (val instanceof Date) return val;
  const s = String(val);
  if (s.includes('T') || s.endsWith('Z')) return new Date(s);
  return new Date(`${s.replace(' ', 'T')}Z`);
}

router.get('/library', authenticate, async (req, res) => {
  try {
    const items = await query(
      `SELECT ul.id AS license_id, ul.license_key, ul.expires_at, ul.is_revoked, ul.last_accessed_at, ul.created_at AS purchased_at,
              DATEDIFF(ul.expires_at, NOW()) AS days_remaining,
              m.id AS material_id, m.title, m.slug, m.short_description, m.pillar, m.msbte_course,
              m.material_type, m.language, m.page_count, m.cover_color,
              c.name AS category_name, c.code AS category_code
       FROM user_licenses ul
       JOIN materials m ON m.id = ul.material_id
       JOIN categories c ON c.id = m.category_id
       WHERE ul.user_id = ?
       ORDER BY ul.created_at DESC`,
      [req.user.id]
    );

    res.json({ library: items });
  } catch (err) {
    console.error('Library error:', err);
    res.status(500).json({ error: 'Failed to load your library.' });
  }
});

async function getMaterialAndAccess(materialId, user) {
  const rows = await query(
    `SELECT m.*, c.name AS category_name
     FROM materials m
     JOIN categories c ON c.id = m.category_id
     WHERE m.id = ? AND m.is_active = 1 LIMIT 1`,
    [materialId]
  );
  if (!rows.length) return { error: 'Material not found.', status: 404 };

  const material = rows[0];
  let license = null;

  if (user) {
    if (user.role === 'admin') {
      license = { license_key: 'ADMIN-MASTER-ACCESS', expires_at: new Date(Date.now() + 86400000 * 365) };
    } else {
      const lics = await query(
        'SELECT * FROM user_licenses WHERE user_id = ? AND material_id = ? LIMIT 1',
        [user.id, material.id]
      );
      if (lics.length) {
        const lic = lics[0];
        if (lic.is_revoked) {
          return { error: 'Your license for this resource has been revoked by Admin.', status: 403 };
        }
        if (parseDbDate(lic.expires_at) <= new Date()) {
          return { error: 'Your DRM license for this resource has expired.', status: 403 };
        }
        license = lic;
      }
    }
  }

  if (user && user.role !== 'admin' && !license) {
    const lockedCourse = extractCourseCode(user.course_track);
    if (!lockedCourse || material.msbte_course !== lockedCourse) {
      return {
        error: `This resource belongs to ${material.msbte_course}. Your account is enrolled in ${lockedCourse || user.course_track}. Submit a Course Change Request if you selected the wrong course.`,
        status: 403
      };
    }
  }

  return { material, license };
}

router.get('/reader/:materialId/init', optionalAuth, async (req, res) => {
  try {
    const mode = req.query.mode === 'preview' ? 'preview' : 'full';
    const { material, license, error, status } = await getMaterialAndAccess(req.params.materialId, req.user);
    if (error) return res.status(status).json({ error });

    if (mode === 'full' && !license) {
      if (req.authRevoked) {
        return res.status(401).json({
          error: req.authRevokedMessage || 'Your device session is no longer active. Please log in again.',
          code: 'SESSION_REVOKED'
        });
      }
      return res.status(403).json({
        error: 'Purchase required to read the full material. Opening sample preview instead.',
        code: 'PURCHASE_REQUIRED'
      });
    }

    const isPreview = !license || mode === 'preview';
    const allowedPages = isPreview ? Math.min(material.preview_pages || 2, material.page_count) : material.page_count;

    if (license && req.user?.role !== 'admin') {
      await query('UPDATE user_licenses SET last_accessed_at = NOW() WHERE id = ?', [license.id]);
    }

    const firstPageToken = signPageToken({
      userId: req.user?.id || 0,
      materialId: material.id,
      pageNumber: 1,
      isPreview
    });

    res.json({
      material: {
        id: material.id,
        title: material.title,
        slug: material.slug,
        material_type: material.material_type,
        category_name: material.category_name,
        totalPages: material.page_count,
        allowedPages,
        isPreview
      },
      drm: {
        licenseKey: license ? license.license_key : 'SAMPLE-PREVIEW',
        expiresAt: license ? license.expires_at : null,
        watermarkOwner: req.user
          ? `${req.user.full_name} (${req.user.student_code}) • ${req.user.email}`
          : 'NISE SAMPLE PREVIEW - DO NOT DISTRIBUTE',
        maxDevices: req.user?.max_devices || 2
      },
      firstPageToken
    });
  } catch (err) {
    console.error('Reader init error:', err);
    res.status(500).json({ error: 'Unable to initialize protected reader.' });
  }
});

router.get('/reader/:materialId/page-token/:pageNumber', optionalAuth, async (req, res) => {
  try {
    const pageNumber = Number(req.params.pageNumber);
    const { material, license, error, status } = await getMaterialAndAccess(req.params.materialId, req.user);
    if (error) return res.status(status).json({ error });

    const isPreview = !license || req.query.mode === 'preview';
    const allowedPages = isPreview ? Math.min(material.preview_pages || 2, material.page_count) : material.page_count;

    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > allowedPages) {
      return res.status(403).json({
        error: isPreview
          ? `Sample preview is limited to the first ${allowedPages} pages. Purchase to unlock all ${material.page_count} pages.`
          : 'Requested page is out of range.'
      });
    }

    const token = signPageToken({
      userId: req.user?.id || 0,
      materialId: material.id,
      pageNumber,
      isPreview
    });

    res.json({ token });
  } catch (err) {
    console.error('Page token error:', err);
    res.status(500).json({ error: 'Failed to issue page token.' });
  }
});

router.get('/reader/:materialId/page/:pageNumber', async (req, res) => {
  try {
    const pageNumber = Number(req.params.pageNumber);
    const token = String(req.query.token || '');
    const decoded = verifyPageToken(token);

    if (!decoded || decoded.m !== Number(req.params.materialId) || decoded.p !== pageNumber) {
      return res.status(403).json({ error: 'Invalid or expired protected page token.' });
    }

    const rows = await query('SELECT * FROM materials WHERE id = ? AND is_active = 1 LIMIT 1', [decoded.m]);
    if (!rows.length) return res.status(404).json({ error: 'Material not found.' });
    const material = rows[0];

    let watermarkText = 'NISE SAMPLE PREVIEW - LICENSE REQUIRED';
    let footerWatermark = `NISE Digital Knowledge Platform | Preview Only | ${new Date().toISOString()}`;

    if (decoded.u && decoded.u > 0) {
      const users = await query('SELECT id, student_code, full_name, email, mobile FROM users WHERE id = ? LIMIT 1', [decoded.u]);
      if (users.length) {
        const u = users[0];
        watermarkText = `${u.full_name} • ${u.student_code}`;
        footerWatermark = `Licensed to: ${u.full_name} (${u.student_code} | ${u.email} | ${u.mobile}) | Viewed: ${new Date().toISOString()} | Copying/Sharing Prohibited`;

        await query(
          'INSERT INTO reader_logs (user_id, material_id, page_number, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)',
          [u.id, material.id, pageNumber, req.ip || '', String(req.headers['user-agent'] || '').slice(0, 240)]
        );
      }
    }

    const { bytes } = await renderProtectedSinglePage({
      filePath: material.file_path,
      pageNumber,
      watermarkText,
      footerWatermark
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  } catch (err) {
    console.error('Reader stream error:', err);
    res.status(500).json({ error: 'Failed to render protected page.' });
  }
});

export default router;
