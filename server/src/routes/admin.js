import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { query } from '../config/db.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { getPdfPageCount, STORAGE_DIR } from '../services/pdfDrm.js';
import { purgeExpiredMockTestAttempts } from './exams.js';

const router = express.Router();
router.use(authenticate, requireAdmin);

fs.mkdirSync(STORAGE_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, STORAGE_DIR),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    }
  }),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB max
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.pdf') {
      return cb(new Error('Only PDF files are supported for DRM protected streaming. Please export PPTs to PDF before uploading.'));
    }
    cb(null, true);
  }
});

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

router.get('/dashboard', async (_req, res) => {
  try {
    const [[catStats]] = [await query('SELECT COUNT(*) AS count FROM categories WHERE is_active = 1')];
    const [[matStats]] = [await query('SELECT COUNT(*) AS count FROM materials WHERE is_active = 1')];
    const [[orderStats]] = [await query("SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS revenue FROM orders WHERE payment_status = 'PAID'")];
    const [[studentStats]] = [await query("SELECT COUNT(*) AS count FROM users WHERE role = 'student'")];
    const [[licStats]] = [await query('SELECT COUNT(*) AS count FROM user_licenses WHERE is_revoked = 0 AND expires_at > NOW()')];
    const [[examStats]] = [await query("SELECT COUNT(*) AS count FROM exam_attempts WHERE status = 'SUBMITTED'")];
    const [[ticketStats]] = [await query("SELECT COUNT(*) AS count FROM support_tickets WHERE status IN ('OPEN', 'IN_REVIEW')")];

    const recentMaterials = await query(
      `SELECT m.id, m.title, m.price_inr, m.material_type, m.page_count, m.pillar, m.msbte_course, m.is_active, c.name AS category_name
       FROM materials m JOIN categories c ON c.id = m.category_id
       ORDER BY m.id DESC LIMIT 8`
    );

    const recentOrders = await query(
      `SELECT o.id, o.order_number, o.total_amount, o.payment_method, o.payment_status, o.created_at,
              u.full_name, u.student_code, u.email
       FROM orders o JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC LIMIT 8`
    );

    const recentReaderLogs = await query(
      `SELECT rl.id, rl.page_number, rl.ip_address, rl.accessed_at,
              u.full_name, u.student_code, m.title AS material_title
       FROM reader_logs rl
       JOIN users u ON u.id = rl.user_id
       JOIN materials m ON m.id = rl.material_id
       ORDER BY rl.accessed_at DESC LIMIT 12`
    );

    res.json({
      kpis: {
        categories: catStats.count,
        materials: matStats.count,
        orders: orderStats.count,
        sales: Number(orderStats.revenue),
        students: studentStats.count,
        activeLicenses: licStats.count,
        examAttempts: examStats.count,
        openTickets: ticketStats.count
      },
      recentMaterials,
      recentOrders,
      recentReaderLogs
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

// Categories CRUD (only active 4 categories)
router.get('/categories', async (_req, res) => {
  const categories = await query(
    `SELECT c.*, COUNT(m.id) AS material_count
     FROM categories c LEFT JOIN materials m ON m.category_id = c.id AND m.is_active = 1
     WHERE c.is_active = 1
     GROUP BY c.id ORDER BY c.sort_order ASC, c.id ASC`
  );
  res.json({ categories });
});

router.post('/categories', async (req, res) => {
  try {
    const { code, name, description = '', sort_order = 99, is_priority = 0 } = req.body;
    if (!code || !name) return res.status(400).json({ error: 'Code and name are required.' });
    const slug = slugify(`${code}-${name}`);
    const ins = await query(
      'INSERT INTO categories (code, name, slug, description, sort_order, is_priority) VALUES (?, ?, ?, ?, ?, ?)',
      [code, name, slug, description, Number(sort_order), is_priority ? 1 : 0]
    );
    res.status(201).json({ id: ins.insertId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/categories/:id', async (req, res) => {
  try {
    const { code, name, description = '', sort_order = 0, is_priority = 0, is_active = 1 } = req.body;
    await query(
      'UPDATE categories SET code = ?, name = ?, description = ?, sort_order = ?, is_priority = ?, is_active = ? WHERE id = ?',
      [code, name, description, Number(sort_order), is_priority ? 1 : 0, is_active ? 1 : 0, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Materials CRUD
router.get('/materials', async (_req, res) => {
  const materials = await query(
    `SELECT m.*, c.name AS category_name, c.code AS category_code
     FROM materials m JOIN categories c ON c.id = m.category_id
     ORDER BY m.id DESC`
  );
  res.json({ materials });
});

router.post('/materials', upload.single('pdfFile'), async (req, res) => {
  try {
    const {
      category_id,
      title,
      short_description = '',
      full_description = '',
      pillar = 'BOTH',
      msbte_course = 'NONE',
      semester = '',
      subject_code = '',
      material_type = 'PDF Book',
      language = 'English',
      price_inr = 299,
      original_price_inr = null,
      preview_pages = 5,
      license_days = 365,
      cover_color = '#4D0AA4',
      is_featured = 0
    } = req.body;

    if (!category_id || !title) {
      return res.status(400).json({ error: 'Category and title are required.' });
    }

    if (!req.file && !req.body.existing_file_path) {
      return res.status(400).json({ error: 'Please attach a PDF file for this material.' });
    }
    const filePath = req.file ? req.file.filename : req.body.existing_file_path;

    let pageCount = Number(req.body.page_count || 1);
    try {
      pageCount = await getPdfPageCount(filePath);
    } catch {
      // keep provided fallback count
    }

    const slug = `${slugify(title)}-${Date.now().toString().slice(-4)}`;
    const ins = await query(
      `INSERT INTO materials
       (category_id, title, slug, short_description, full_description, pillar, msbte_course, semester, subject_code,
        material_type, language, page_count, price_inr, original_price_inr, preview_pages, license_days, file_path, cover_color, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(category_id),
        title,
        slug,
        short_description,
        full_description,
        pillar,
        msbte_course,
        semester,
        subject_code,
        material_type,
        language,
        pageCount,
        Number(price_inr),
        original_price_inr ? Number(original_price_inr) : null,
        Number(preview_pages),
        Number(license_days),
        filePath,
        cover_color,
        is_featured === 'true' || is_featured === true || is_featured === 1 ? 1 : 0
      ]
    );
    res.status(201).json({ id: ins.insertId, pageCount });
  } catch (err) {
    console.error('Create material error:', err);
    res.status(500).json({ error: err.message || 'Failed to create material.' });
  }
});

router.put('/materials/:id', upload.single('pdfFile'), async (req, res) => {
  try {
    const existing = await query('SELECT * FROM materials WHERE id = ? LIMIT 1', [req.params.id]);
    if (!existing.length) return res.status(404).json({ error: 'Material not found.' });
    const prev = existing[0];

    const filePath = req.file ? req.file.filename : prev.file_path;
    let pageCount = prev.page_count;
    if (req.file) {
      pageCount = await getPdfPageCount(filePath);
    }

    const {
      category_id = prev.category_id,
      title = prev.title,
      short_description = prev.short_description,
      full_description = prev.full_description,
      pillar = prev.pillar,
      msbte_course = prev.msbte_course,
      semester = prev.semester,
      subject_code = prev.subject_code,
      material_type = prev.material_type,
      language = prev.language,
      price_inr = prev.price_inr,
      preview_pages = prev.preview_pages,
      license_days = prev.license_days,
      is_featured = prev.is_featured,
      is_active = prev.is_active
    } = req.body;

    await query(
      `UPDATE materials SET
         category_id = ?, title = ?, short_description = ?, full_description = ?, pillar = ?,
         msbte_course = ?, semester = ?, subject_code = ?, material_type = ?, language = ?, page_count = ?, price_inr = ?,
         preview_pages = ?, license_days = ?, file_path = ?, is_featured = ?, is_active = ?
       WHERE id = ?`,
      [
        Number(category_id),
        title,
        short_description,
        full_description,
        pillar,
        msbte_course,
        semester,
        subject_code,
        material_type,
        language,
        pageCount,
        Number(price_inr),
        Number(preview_pages),
        Number(license_days),
        filePath,
        is_featured === 'true' || is_featured === true || Number(is_featured) === 1 ? 1 : 0,
        is_active === 'false' || is_active === false || Number(is_active) === 0 ? 0 : 1,
        req.params.id
      ]
    );
    res.json({ ok: true, pageCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Orders & Payments
router.get('/orders', async (_req, res) => {
  const orders = await query(
    `SELECT o.*, u.full_name, u.student_code, u.email, u.mobile, p.gateway, p.gateway_txn_id, p.verified_at
     FROM orders o
     JOIN users u ON u.id = o.user_id
     LEFT JOIN payments p ON p.order_id = o.id
     ORDER BY o.created_at DESC`
  );
  const itemRows = await query(
    `SELECT oi.order_id, m.title
     FROM order_items oi
     JOIN materials m ON m.id = oi.material_id
     ORDER BY oi.id ASC`
  );
  const itemsByOrder = new Map();
  for (const row of itemRows) {
    if (!itemsByOrder.has(row.order_id)) itemsByOrder.set(row.order_id, []);
    itemsByOrder.get(row.order_id).push(row.title);
  }
  for (const o of orders) {
    const titles = itemsByOrder.get(o.id) || [];
    o.items_summary = titles.join(' | ');
  }
  res.json({ orders });
});

// Customers, Locked Devices, Tickets & Licenses
router.get('/customers', async (_req, res) => {
  const customers = await query(
    `SELECT u.id, u.student_code, u.full_name, u.email, u.mobile, u.course_track, u.city, u.max_devices, u.is_active, u.created_at,
            (SELECT COUNT(*) FROM user_devices d WHERE d.user_id = u.id AND d.is_active = 1) AS locked_devices_count,
            (SELECT COUNT(*) FROM user_sessions s WHERE s.user_id = u.id AND s.is_active = 1) AS active_sessions,
            (SELECT COUNT(*) FROM user_licenses l WHERE l.user_id = u.id AND l.is_revoked = 0 AND l.expires_at > NOW()) AS active_licenses
     FROM users u
     WHERE u.role = 'student'
     ORDER BY u.created_at DESC`
  );
  const allDevices = await query(
    `SELECT id, user_id, slot_number, device_label, device_type, ip_address, is_locked, locked_at, last_seen_at
     FROM user_devices
     WHERE is_active = 1
     ORDER BY slot_number ASC, id ASC`
  );
  const devByUser = new Map();
  for (const d of allDevices) {
    if (!devByUser.has(d.user_id)) devByUser.set(d.user_id, []);
    devByUser.get(d.user_id).push(d);
  }
  for (const c of customers) {
    c.locked_devices = devByUser.get(c.id) || [];
  }

  const licenses = await query(
    `SELECT ul.*, u.full_name, u.student_code, m.title AS material_title
     FROM user_licenses ul
     JOIN users u ON u.id = ul.user_id
     JOIN materials m ON m.id = ul.material_id
     ORDER BY ul.created_at DESC LIMIT 50`
  );
  res.json({ customers, licenses });
});

router.post('/customers/:id/unlock-device/:deviceId', async (req, res) => {
  const devs = await query(
    'SELECT id, device_fingerprint, device_label FROM user_devices WHERE id = ? AND user_id = ? AND is_active = 1 LIMIT 1',
    [req.params.deviceId, req.params.id]
  );
  if (!devs.length) {
    return res.status(404).json({ error: 'Active locked device not found for this student.' });
  }
  const dev = devs[0];
  await query(
    'UPDATE user_devices SET is_active = 0, is_locked = 0, unlocked_at = NOW(), unlocked_by = ? WHERE id = ?',
    [req.user.id, dev.id]
  );
  await query(
    'UPDATE user_sessions SET is_active = 0 WHERE user_id = ? AND device_fingerprint = ?',
    [req.params.id, dev.device_fingerprint]
  );
  res.json({ ok: true, message: `Unlocked device "${dev.device_label}". The student can now bind their original device.` });
});

router.post('/customers/:id/reset-devices', async (req, res) => {
  await query(
    'UPDATE user_devices SET is_active = 0, is_locked = 0, unlocked_at = NOW(), unlocked_by = ? WHERE user_id = ? AND is_active = 1',
    [req.user.id, req.params.id]
  );
  await query('UPDATE user_sessions SET is_active = 0 WHERE user_id = ?', [req.params.id]);
  res.json({ ok: true, message: 'All locked devices & active sessions unlocked for this student.' });
});

// Support & Device Unlock Tickets
router.get('/tickets', async (_req, res) => {
  const tickets = await query(
    `SELECT t.*, ud.slot_number AS target_slot_number, ud.device_label AS target_device_label, ud.is_active AS target_device_active,
            u.course_track AS current_course_track
     FROM support_tickets t
     LEFT JOIN user_devices ud ON ud.id = t.target_device_id
     LEFT JOIN users u ON u.id = t.user_id
     ORDER BY CASE WHEN t.status = 'OPEN' THEN 0 WHEN t.status = 'IN_REVIEW' THEN 1 ELSE 2 END, t.created_at DESC`
  );
  const activeDevices = await query(
    `SELECT id, user_id, slot_number, device_label, device_type, ip_address, locked_at
     FROM user_devices
     WHERE is_active = 1
     ORDER BY slot_number ASC, id ASC`
  );
  const devMap = new Map();
  for (const d of activeDevices) {
    if (!devMap.has(d.user_id)) devMap.set(d.user_id, []);
    devMap.get(d.user_id).push(d);
  }
  for (const t of tickets) {
    t.student_locked_devices = t.user_id ? devMap.get(t.user_id) || [] : [];
  }
  res.json({ tickets });
});

router.post('/tickets/:ticketId/resolve', async (req, res) => {
  const { action = 'APPROVE_UNLOCK', unlockMode = 'ALL', targetDeviceId = null, adminNotes = '' } = req.body;
  const rows = await query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [req.params.ticketId]);
  if (!rows.length) return res.status(404).json({ error: 'Support ticket not found.' });
  const ticket = rows[0];

  if (action === 'APPROVE_COURSE_CHANGE' && ticket.category === 'COURSE_CHANGE') {
    if (!ticket.user_id || !ticket.requested_course_track) {
      return res.status(400).json({ error: 'Invalid course change ticket details.' });
    }
    await query('UPDATE users SET course_track = ? WHERE id = ?', [
      ticket.requested_course_track,
      ticket.user_id
    ]);
  }

  if (action === 'APPROVE_UNLOCK' && ticket.user_id) {
    const devIdToUnlock = targetDeviceId || ticket.target_device_id;
    if (unlockMode === 'TARGET' && devIdToUnlock) {
      const devs = await query(
        'SELECT id, device_fingerprint FROM user_devices WHERE id = ? AND user_id = ? AND is_active = 1 LIMIT 1',
        [Number(devIdToUnlock), ticket.user_id]
      );
      if (devs.length) {
        await query(
          'UPDATE user_devices SET is_active = 0, is_locked = 0, unlocked_at = NOW(), unlocked_by = ? WHERE id = ?',
          [req.user.id, devs[0].id]
        );
        await query(
          'UPDATE user_sessions SET is_active = 0 WHERE user_id = ? AND device_fingerprint = ?',
          [ticket.user_id, devs[0].device_fingerprint]
        );
      }
    } else {
      await query(
        'UPDATE user_devices SET is_active = 0, is_locked = 0, unlocked_at = NOW(), unlocked_by = ? WHERE user_id = ? AND is_active = 1',
        [req.user.id, ticket.user_id]
      );
      await query('UPDATE user_sessions SET is_active = 0 WHERE user_id = ?', [ticket.user_id]);
    }
  }

  const nextStatus = action === 'REJECT' ? 'REJECTED' : 'RESOLVED';
  const defaultNote =
    action === 'REJECT'
      ? 'Request declined by NISE Admin.'
      : action === 'APPROVE_COURSE_CHANGE'
      ? `Course updated to ${ticket.requested_course_track}. Your resources and mock tests are now unlocked for this course.`
      : action === 'RESOLVE_ONLY'
      ? 'Enquiry handled and marked resolved by NISE Admin.'
      : unlockMode === 'TARGET' && (targetDeviceId || ticket.target_device_id)
      ? 'Selected device slot unlocked. Student may now log in from their original device.'
      : 'All locked device slots reset. Student may now log in on their Personal Phone & Desktop.';

  await query(
    'UPDATE support_tickets SET status = ?, admin_notes = ?, resolved_by = ?, resolved_at = NOW() WHERE id = ?',
    [nextStatus, String(adminNotes || '').trim() || defaultNote, req.user.id, ticket.id]
  );

  res.json({ ok: true, status: nextStatus });
});

router.put('/licenses/:licenseId', async (req, res) => {
  const { is_revoked, extendDays } = req.body;
  if (typeof is_revoked !== 'undefined') {
    await query('UPDATE user_licenses SET is_revoked = ? WHERE id = ?', [is_revoked ? 1 : 0, req.params.licenseId]);
  }
  if (extendDays && Number(extendDays) > 0) {
    await query('UPDATE user_licenses SET expires_at = DATE_ADD(GREATEST(expires_at, NOW()), INTERVAL ? DAY) WHERE id = ?', [
      Number(extendDays),
      req.params.licenseId
    ]);
  }
  res.json({ ok: true });
});

// Exams management
router.get('/exams', async (_req, res) => {
  const exams = await query(
    `SELECT mt.*, COUNT(mq.id) AS question_count
     FROM mock_tests mt LEFT JOIN mock_questions mq ON mq.mock_test_id = mt.id
     GROUP BY mt.id ORDER BY mt.id ASC`
  );
  res.json({ exams });
});

router.post('/exams', async (req, res) => {
  const {
    title,
    course_code = 'ADIS',
    subject_code = '',
    subject_name = '',
    semester = 'Semester I',
    description = '',
    duration_minutes = 45,
    passing_percent = 40
  } = req.body;
  if (!title) return res.status(400).json({ error: 'Exam title is required.' });
  const slug = `${slugify(title)}-${Date.now().toString().slice(-4)}`;
  const ins = await query(
    'INSERT INTO mock_tests (title, slug, course_code, subject_code, subject_name, semester, description, duration_minutes, passing_percent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [title, slug, course_code, subject_code, subject_name, semester, description, Number(duration_minutes), Number(passing_percent)]
  );
  res.status(201).json({ id: ins.insertId });
});

router.get('/exams/:examId/questions', async (req, res) => {
  const questions = await query('SELECT * FROM mock_questions WHERE mock_test_id = ? ORDER BY sort_order ASC, id ASC', [
    req.params.examId
  ]);
  res.json({ questions });
});

router.post('/exams/:examId/questions', async (req, res) => {
  const { question_text, option_a, option_b, option_c, option_d, correct_option, explanation = '' } = req.body;
  if (!question_text || !option_a || !option_b || !option_c || !option_d || !correct_option) {
    return res.status(400).json({ error: 'All question fields and correct option are required.' });
  }
  const ins = await query(
    `INSERT INTO mock_questions (mock_test_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.params.examId, question_text, option_a, option_b, option_c, option_d, correct_option, explanation]
  );
  res.status(201).json({ id: ins.insertId });
});

// Student Mock Test Performance Monitoring & 6-Month Retention
router.get('/exam-results', async (_req, res) => {
  try {
    const retentionDays = Number(process.env.MOCK_TEST_RETENTION_DAYS || 180);
    const cutoff = new Date(Date.now() - retentionDays * 86400000).toISOString().slice(0, 19).replace('T', ' ');

    const attempts = await query(
      `SELECT ea.id AS attempt_id, ea.mock_test_id, ea.user_id, ea.status, ea.total_questions,
              ea.correct_count, ea.obtained_marks, ea.total_marks, ea.score_percent, ea.passed,
              ea.started_at, ea.submitted_at, ea.expires_at,
              mt.title AS exam_title, mt.subject_code, mt.course_code, mt.marks_per_question, mt.passing_percent,
              u.full_name, u.student_code, u.email, u.mobile, u.course_track
       FROM exam_attempts ea
       JOIN mock_tests mt ON mt.id = ea.mock_test_id
       JOIN users u ON u.id = ea.user_id
       ORDER BY COALESCE(ea.submitted_at, ea.started_at) DESC`
    );

    const [[ansCount]] = [await query('SELECT COUNT(*) AS count FROM exam_answers')];
    const [[expiredCount]] = [
      await query('SELECT COUNT(*) AS count FROM exam_attempts WHERE COALESCE(submitted_at, started_at) < ?', [cutoff])
    ];

    const normalizedAttempts = attempts.map((a) => {
      const marksPerQ = Number(a.marks_per_question || 2);
      const totalQ = Number(a.total_questions || 35);
      const totalMarks = Number(a.total_marks || totalQ * marksPerQ);
      const obtainedMarks = a.obtained_marks > 0 || a.correct_count === 0 ? Number(a.obtained_marks || 0) : Number(a.correct_count) * marksPerQ;
      const pct = Number(a.score_percent || 0);
      const isPassed = typeof a.passed === 'number' ? a.passed === 1 : pct >= Number(a.passing_percent || 40);
      return {
        ...a,
        obtained_marks: obtainedMarks,
        total_marks: totalMarks,
        passed: isPassed
      };
    });

    const studentMap = new Map();
    for (const a of normalizedAttempts) {
      if (a.status !== 'SUBMITTED') continue;
      if (!studentMap.has(a.user_id)) {
        studentMap.set(a.user_id, {
          user_id: a.user_id,
          student_code: a.student_code,
          full_name: a.full_name,
          email: a.email,
          course_track: a.course_track,
          tests_taken: 0,
          tests_passed: 0,
          total_obtained_marks: 0,
          total_max_marks: 0,
          last_attempt_at: a.submitted_at || a.started_at
        });
      }
      const s = studentMap.get(a.user_id);
      s.tests_taken += 1;
      if (a.passed) s.tests_passed += 1;
      s.total_obtained_marks += a.obtained_marks;
      s.total_max_marks += a.total_marks;
    }

    const studentSummaries = Array.from(studentMap.values()).map((s) => ({
      ...s,
      avg_percent: s.total_max_marks > 0 ? Number(((s.total_obtained_marks / s.total_max_marks) * 100).toFixed(1)) : 0
    }));

    const submitted = normalizedAttempts.filter((a) => a.status === 'SUBMITTED');
    const avgScorePercent = submitted.length
      ? Number((submitted.reduce((sum, a) => sum + Number(a.score_percent || 0), 0) / submitted.length).toFixed(1))
      : 0;

    res.json({
      summary: {
        totalAttempts: normalizedAttempts.length,
        submittedAttempts: submitted.length,
        totalAnswerRows: Number(ansCount?.count || 0),
        uniqueStudents: studentSummaries.length,
        passCount: submitted.filter((a) => a.passed).length,
        avgScorePercent,
        olderThan6MonthsCount: Number(expiredCount?.count || 0),
        retentionDays,
        retentionCutoff: cutoff
      },
      studentSummaries,
      attempts: normalizedAttempts
    });
  } catch (err) {
    console.error('Admin exam results error:', err);
    res.status(500).json({ error: 'Failed to load student mock test performance.' });
  }
});

router.delete('/exam-results/purge-old', async (req, res) => {
  try {
    const days = Number(req.query.days || process.env.MOCK_TEST_RETENTION_DAYS || 180);
    const result = await purgeExpiredMockTestAttempts(days);
    res.json({
      ok: true,
      ...result,
      message:
        result.deletedAttempts > 0
          ? `Deleted ${result.deletedAttempts} mock test record(s) older than ${result.retentionDays} days (6 months).`
          : `No mock test records older than ${result.retentionDays} days (6 months) found.`
    });
  } catch (err) {
    console.error('Purge old exam results error:', err);
    res.status(500).json({ error: 'Failed to purge old mock test records.' });
  }
});

export default router;
