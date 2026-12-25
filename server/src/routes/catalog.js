import express from 'express';
import { query } from '../config/db.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/categories', async (_req, res) => {
  try {
    const rows = await query(`
      SELECT c.*, COUNT(m.id) AS material_count
      FROM categories c
      LEFT JOIN materials m ON m.category_id = c.id AND m.is_active = 1
      WHERE c.is_active = 1
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.id ASC
    `);
    res.json({ categories: rows });
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

router.get('/materials', optionalAuth, async (req, res) => {
  try {
    const { category, pillar, course, subject, search, featured } = req.query;
    const where = ['m.is_active = 1'];
    const params = [];

    if (category && category !== 'all') {
      where.push('c.slug = ?');
      params.push(category);
    }
    if (pillar && pillar !== 'ALL') {
      where.push("(m.pillar = ? OR m.pillar = 'BOTH')");
      params.push(pillar);
    }
    if (course && course !== 'ALL') {
      where.push('m.msbte_course = ?');
      params.push(course);
    }
    if (subject && subject !== 'ALL') {
      where.push('m.subject_code = ?');
      params.push(subject);
    }
    if (featured === 'true') {
      where.push('m.is_featured = 1');
    }
    if (search && search.trim()) {
      where.push('(m.title LIKE ? OR m.short_description LIKE ? OR m.subject_code LIKE ? OR c.name LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const materials = await query(
      `SELECT m.id, m.category_id, m.title, m.slug, m.short_description, m.pillar, m.msbte_course,
              m.semester, m.subject_code,
              m.material_type, m.language, m.page_count, m.price_inr, m.original_price_inr,
              m.preview_pages, m.license_days, m.cover_color, m.is_featured,
              c.code AS category_code, c.name AS category_name, c.slug AS category_slug
       FROM materials m
       JOIN categories c ON c.id = m.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY m.is_featured DESC, m.id ASC`,
      params
    );

    let ownedIds = new Set();
    if (req.user) {
      const licenses = await query(
        'SELECT material_id FROM user_licenses WHERE user_id = ? AND is_revoked = 0 AND expires_at > NOW()',
        [req.user.id]
      );
      ownedIds = new Set(licenses.map((l) => l.material_id));
    }

    res.json({
      materials: materials.map((m) => ({
        ...m,
        isOwned: ownedIds.has(m.id)
      }))
    });
  } catch (err) {
    console.error('Materials error:', err);
    res.status(500).json({ error: 'Failed to load materials.' });
  }
});

router.get('/materials/:slug', optionalAuth, async (req, res) => {
  try {
    const rows = await query(
      `SELECT m.*, c.code AS category_code, c.name AS category_name, c.slug AS category_slug
       FROM materials m
       JOIN categories c ON c.id = m.category_id
       WHERE m.slug = ? AND m.is_active = 1
       LIMIT 1`,
      [req.params.slug]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Material not found.' });
    }

    const material = { ...rows[0] };
    delete material.file_path; // Never expose server storage path

    let license = null;
    if (req.user) {
      const lics = await query(
        'SELECT id, license_key, expires_at, is_revoked FROM user_licenses WHERE user_id = ? AND material_id = ? LIMIT 1',
        [req.user.id, material.id]
      );
      if (lics.length && !lics[0].is_revoked && new Date(lics[0].expires_at) > new Date()) {
        license = lics[0];
      }
    }

    res.json({ material, license, isOwned: Boolean(license) });
  } catch (err) {
    console.error('Material detail error:', err);
    res.status(500).json({ error: 'Failed to load material details.' });
  }
});

export default router;
