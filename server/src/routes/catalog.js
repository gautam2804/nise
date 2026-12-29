import express from 'express';
import { query } from '../config/db.js';
import { optionalAuth } from '../middleware/auth.js';
import {
  extractCourseCode,
  getCatalogSemesters,
  getCatalogSubjectCodes
} from '../utils/courses.js';

const router = express.Router();

router.get('/categories', optionalAuth, async (req, res) => {
  try {
    const isStudent = Boolean(req.user && req.user.role !== 'admin');
    const lockedCourse = isStudent ? extractCourseCode(req.user.course_track) || '__NONE__' : null;
    const joinClause = lockedCourse
      ? 'LEFT JOIN materials m ON m.category_id = c.id AND m.is_active = 1 AND m.msbte_course = ?'
      : 'LEFT JOIN materials m ON m.category_id = c.id AND m.is_active = 1';
    const rows = await query(
      `
      SELECT c.*, COUNT(m.id) AS material_count
      FROM categories c
      ${joinClause}
      WHERE c.is_active = 1
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.id ASC
    `,
      lockedCourse ? [lockedCourse] : []
    );
    res.json({ categories: rows });
  } catch (err) {
    console.error('Categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

router.get('/materials', optionalAuth, async (req, res) => {
  try {
    const { category, pillar, course, semester, subject, search, featured } = req.query;
    const isStudent = Boolean(req.user && req.user.role !== 'admin');
    const lockedCourse = isStudent ? extractCourseCode(req.user.course_track) || '__NONE__' : null;

    const baseWhere = ['m.is_active = 1', 'c.is_active = 1'];
    const baseParams = [];

    if (lockedCourse) {
      baseWhere.push('m.msbte_course = ?');
      baseParams.push(lockedCourse);
    } else if (course && course !== 'ALL') {
      baseWhere.push('m.msbte_course = ?');
      baseParams.push(course);
    }

    const where = [...baseWhere];
    const params = [...baseParams];

    if (category && category !== 'all') {
      where.push('c.slug = ?');
      params.push(category);
    }
    if (pillar && pillar !== 'ALL') {
      where.push("(m.pillar = ? OR m.pillar = 'BOTH')");
      params.push(pillar);
    }
    if (semester && semester !== 'ALL') {
      where.push('m.semester = ?');
      params.push(semester);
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

    const facetRows = await query(
      `SELECT DISTINCT m.semester, m.subject_code
       FROM materials m
       JOIN categories c ON c.id = m.category_id
       WHERE ${baseWhere.join(' AND ')}
       ORDER BY m.semester ASC, m.subject_code ASC`,
      baseParams
    );

    let ownedIds = new Set();
    if (req.user) {
      const licenses = await query(
        'SELECT material_id FROM user_licenses WHERE user_id = ? AND is_revoked = 0 AND expires_at > NOW()',
        [req.user.id]
      );
      ownedIds = new Set(licenses.map((l) => l.material_id));
    }

    const effectiveCourse = lockedCourse === '__NONE__' ? '' : lockedCourse || (course && course !== 'ALL' ? course : 'ADIS');
    const dbSemesters = facetRows.map((r) => r.semester).filter(Boolean);
    const dbSubjects = facetRows
      .filter((r) => !semester || semester === 'ALL' || r.semester === semester)
      .map((r) => r.subject_code)
      .filter(Boolean);

    res.json({
      lockedCourse: lockedCourse === '__NONE__' ? '' : lockedCourse,
      availableSemesters: getCatalogSemesters({ courseCode: effectiveCourse, dbSemesters }),
      availableSubjects: getCatalogSubjectCodes({
        courseCode: effectiveCourse,
        semester: semester || 'ALL',
        dbSubjectCodes: dbSubjects
      }),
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

      if (req.user.role !== 'admin' && !license) {
        const lockedCourse = extractCourseCode(req.user.course_track);
        if (!lockedCourse || material.msbte_course !== lockedCourse) {
          return res.status(403).json({
            code: 'COURSE_RESTRICTED',
            materialCourse: material.msbte_course,
            enrolledCourse: lockedCourse || req.user.course_track,
            error: `This resource belongs to ${material.msbte_course}. Your account is enrolled in ${lockedCourse || req.user.course_track}. Submit a Course Change Request if you selected the wrong course.`
          });
        }
      }
    }

    res.json({ material, license, isOwned: Boolean(license) });
  } catch (err) {
    console.error('Material detail error:', err);
    res.status(500).json({ error: 'Failed to load material details.' });
  }
});

export default router;
