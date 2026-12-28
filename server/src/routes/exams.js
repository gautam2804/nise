import express from 'express';
import crypto from 'crypto';
import { query } from '../config/db.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { extractCourseCode } from '../utils/courses.js';

const router = express.Router();
const DEFAULT_RETENTION_DAYS = Number(process.env.MOCK_TEST_RETENTION_DAYS || 180);
const REQUIRED_EXAM_CATEGORY_SLUGS = ['textbooks', 'question-banks'];

async function getActiveOwnedMaterialIds(userId) {
  if (!userId) return new Set();
  const rows = await query(
    'SELECT material_id, expires_at FROM user_licenses WHERE user_id = ? AND is_revoked = 0',
    [userId]
  );
  const now = new Date();
  const owned = new Set();
  for (const r of rows) {
    if (parseDbDate(r.expires_at) > now) {
      owned.add(Number(r.material_id));
    }
  }
  return owned;
}

async function getSubjectAccessMap(user) {
  const reqMaterials = await query(
    `SELECT m.id, m.title, m.slug, m.subject_code, m.material_type, m.price_inr, m.original_price_inr,
            c.slug AS category_slug, c.name AS category_name
     FROM materials m
     JOIN categories c ON c.id = m.category_id
     WHERE m.is_active = 1 AND c.slug IN ('textbooks', 'question-banks') AND m.subject_code <> ''
     ORDER BY m.subject_code ASC, CASE WHEN c.slug = 'textbooks' THEN 0 ELSE 1 END ASC`
  );

  const ownedIds = user && user.role !== 'admin' ? await getActiveOwnedMaterialIds(user.id) : new Set();
  const bySubject = {};

  for (const m of reqMaterials) {
    const code = String(m.subject_code || '').trim();
    if (!code) continue;
    if (!bySubject[code]) {
      bySubject[code] = {
        subjectCode: code,
        isUnlocked: false,
        hasTextbook: false,
        hasMcqBook: false,
        requiredMaterials: [],
        missingMaterials: []
      };
    }
    const isOwned = user?.role === 'admin' ? true : ownedIds.has(Number(m.id));
    const item = {
      id: m.id,
      title: m.title,
      slug: m.slug,
      subject_code: code,
      material_type: m.material_type,
      category_slug: m.category_slug,
      category_name: m.category_name,
      price_inr: Number(m.price_inr),
      original_price_inr: m.original_price_inr ? Number(m.original_price_inr) : null,
      is_owned: isOwned
    };
    bySubject[code].requiredMaterials.push(item);
    if (!isOwned) bySubject[code].missingMaterials.push(item);
    if (m.category_slug === 'textbooks' && isOwned) bySubject[code].hasTextbook = true;
    if (m.category_slug === 'question-banks' && isOwned) bySubject[code].hasMcqBook = true;
  }

  for (const entry of Object.values(bySubject)) {
    entry.isUnlocked = user?.role === 'admin' ? true : Boolean(entry.hasTextbook && entry.hasMcqBook);
  }

  return bySubject;
}

async function checkSubjectExamAccess(user, subjectCode) {
  const code = String(subjectCode || '').trim();
  const map = await getSubjectAccessMap(user);
  return (
    map[code] || {
      subjectCode: code,
      isUnlocked: user?.role === 'admin',
      hasTextbook: false,
      hasMcqBook: false,
      requiredMaterials: [],
      missingMaterials: []
    }
  );
}

function parseDbDate(val) {
  if (!val) return new Date(0);
  if (val instanceof Date) return val;
  const s = String(val);
  if (s.includes('T') || s.endsWith('Z')) return new Date(s);
  return new Date(`${s.replace(' ', 'T')}Z`);
}

function cryptoShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function applyOptionOrder(q, orderStr, includeAnswer = false) {
  const order = typeof orderStr === 'string' && orderStr.length === 4 ? orderStr.split('') : ['A', 'B', 'C', 'D'];
  const orig = { A: q.option_a, B: q.option_b, C: q.option_c, D: q.option_d };
  const out = {
    id: q.id,
    question_text: q.question_text,
    option_a: orig[order[0]],
    option_b: orig[order[1]],
    option_c: orig[order[2]],
    option_d: orig[order[3]]
  };
  if (includeAnswer) {
    const letters = ['A', 'B', 'C', 'D'];
    const idx = order.indexOf(q.correct_option);
    out.correct_option = idx >= 0 ? letters[idx] : q.correct_option;
    out.selected_option = q.selected_option;
    out.status = q.status;
  }
  return out;
}

export async function purgeExpiredMockTestAttempts(retentionDays = DEFAULT_RETENTION_DAYS) {
  const days = Math.max(1, Number(retentionDays || 180));
  const cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  const res = await query(
    'DELETE FROM exam_attempts WHERE COALESCE(submitted_at, started_at) < ?',
    [cutoff]
  );
  return { deletedAttempts: Number(res.affectedRows || 0), cutoff, retentionDays: days };
}

async function finalizeAndGradeAttempt(attempt, exam) {
  let rawRows = await query(
    `SELECT mq.id, mq.question_text, mq.option_a, mq.option_b, mq.option_c, mq.option_d,
            mq.correct_option, ea.selected_option, ea.status, ea.option_order
     FROM exam_answers ea
     JOIN mock_questions mq ON mq.id = ea.question_id
     WHERE ea.attempt_id = ?
     ORDER BY ea.display_order ASC, mq.id ASC`,
    [attempt.id]
  );

  if (!rawRows.length) {
    rawRows = await query(
      `SELECT mq.id, mq.question_text, mq.option_a, mq.option_b, mq.option_c, mq.option_d,
              mq.correct_option, NULL AS selected_option, 'NOT_ANSWERED' AS status, 'ABCD' AS option_order
       FROM mock_questions mq
       WHERE mq.mock_test_id = ?
       ORDER BY mq.id ASC`,
      [attempt.mock_test_id]
    );
  }

  const rows = rawRows.map((r) => applyOptionOrder(r, r.option_order, true));
  const total = rows.length;
  const correctCount = rows.filter((r) => r.selected_option && r.selected_option === r.correct_option).length;
  const marksPerQ = Number(exam.marks_per_question || 2);
  const totalMarks = total * marksPerQ;
  const obtainedMarks = correctCount * marksPerQ;
  const scorePercent = total > 0 ? Number(((correctCount / total) * 100).toFixed(2)) : 0;
  const passed = scorePercent >= Number(exam.passing_percent || 40);

  if (attempt.status !== 'SUBMITTED') {
    await query(
      `UPDATE exam_attempts
       SET status = 'SUBMITTED',
           total_questions = ?,
           correct_count = ?,
           obtained_marks = ?,
           total_marks = ?,
           score_percent = ?,
           passed = ?,
           submitted_at = NOW(),
           expires_at = DATE_ADD(NOW(), INTERVAL ? DAY)
       WHERE id = ?`,
      [total, correctCount, obtainedMarks, totalMarks, scorePercent, passed ? 1 : 0, DEFAULT_RETENTION_DAYS, attempt.id]
    );
  }

  const [freshAttempt] = await query('SELECT submitted_at, expires_at FROM exam_attempts WHERE id = ? LIMIT 1', [attempt.id]);

  return {
    attemptId: attempt.id,
    examId: exam.id,
    examTitle: exam.title,
    courseCode: exam.course_code,
    subjectCode: exam.subject_code,
    subjectName: exam.subject_name,
    totalQuestions: total,
    correctCount,
    marksPerQuestion: marksPerQ,
    obtainedMarks,
    totalMarks,
    scorePercent,
    passed,
    passingPercent: Number(exam.passing_percent || 40),
    submittedAt: freshAttempt?.submitted_at || attempt.submitted_at || new Date().toISOString(),
    expiresAt: freshAttempt?.expires_at || attempt.expires_at || null,
    review: rows
  };
}

router.get('/', optionalAuth, async (req, res) => {
  try {
    const isStudent = Boolean(req.user && req.user.role !== 'admin');
    const lockedCourse = isStudent ? extractCourseCode(req.user.course_track) || '__NONE__' : null;
    const rawTests = await query(
      `
      SELECT mt.*, COUNT(mq.id) AS question_count
      FROM mock_tests mt
      LEFT JOIN mock_questions mq ON mq.mock_test_id = mt.id
      WHERE mt.is_active = 1 ${lockedCourse ? 'AND mt.course_code = ?' : ''}
      GROUP BY mt.id
      ORDER BY mt.id ASC
    `,
      lockedCourse ? [lockedCourse] : []
    );

    const subjectAccess = await getSubjectAccessMap(req.user);
    const tests = rawTests.map((t) => {
      const acc = subjectAccess[String(t.subject_code || '').trim()] || {
        isUnlocked: req.user?.role === 'admin',
        requiredMaterials: [],
        missingMaterials: []
      };
      return {
        ...t,
        is_unlocked: Boolean(acc.isUnlocked),
        required_materials: acc.requiredMaterials,
        missing_materials: acc.missingMaterials
      };
    });

    let myAttempts = [];
    if (req.user) {
      const rawAttempts = await query(
        `SELECT ea.*, mt.title AS exam_title, mt.course_code, mt.subject_code, mt.subject_name,
                mt.marks_per_question, mt.total_marks AS exam_total_marks, mt.passing_percent
         FROM exam_attempts ea
         JOIN mock_tests mt ON mt.id = ea.mock_test_id
         WHERE ea.user_id = ?
         ORDER BY ea.started_at DESC`,
        [req.user.id]
      );
      myAttempts = rawAttempts.map((a) => {
        const marksPerQ = Number(a.marks_per_question || 2);
        const totalQ = Number(a.total_questions || 35);
        const totalM = Number(a.total_marks || a.exam_total_marks || totalQ * marksPerQ);
        const obtainedM = a.obtained_marks > 0 || a.correct_count === 0 ? Number(a.obtained_marks || 0) : Number(a.correct_count) * marksPerQ;
        const pct = Number(a.score_percent || 0);
        const isPassed = typeof a.passed === 'number' ? a.passed === 1 : pct >= Number(a.passing_percent || 40);
        return {
          ...a,
          obtained_marks: obtainedM,
          total_marks: totalM,
          passed: isPassed
        };
      });
    }

    res.json({ tests, myAttempts, subjectAccess });
  } catch (err) {
    console.error('Exams list error:', err);
    res.status(500).json({ error: 'Failed to load mock tests.' });
  }
});

router.post('/:examId/start', authenticate, async (req, res) => {
  try {
    const tests = await query('SELECT * FROM mock_tests WHERE id = ? AND is_active = 1 LIMIT 1', [req.params.examId]);
    if (!tests.length) return res.status(404).json({ error: 'Mock test not found.' });
    const exam = tests[0];

    if (req.user.role !== 'admin') {
      const lockedCourse = extractCourseCode(req.user.course_track);
      if (!lockedCourse || exam.course_code !== lockedCourse) {
        return res.status(403).json({
          code: 'COURSE_RESTRICTED',
          error: `This mock test is for ${exam.course_code}. Your enrolled course is ${lockedCourse || req.user.course_track}.`
        });
      }
    }

    const access = await checkSubjectExamAccess(req.user, exam.subject_code);
    if (!access.isUnlocked) {
      return res.status(403).json({
        code: 'EXAM_MATERIALS_REQUIRED',
        subjectCode: exam.subject_code,
        subjectName: exam.subject_name,
        requiredMaterials: access.requiredMaterials,
        missingMaterials: access.missingMaterials,
        error: `To unlock ${exam.subject_name || 'this subject'} (${exam.subject_code}) mock tests for free, please purchase both the Textbook and MCQ Question Bank for Subject ${exam.subject_code}.`
      });
    }

    // Enforce strict 1 attempt per mock test (no retest allowed)
    const submitted = await query(
      "SELECT id FROM exam_attempts WHERE mock_test_id = ? AND user_id = ? AND status = 'SUBMITTED' ORDER BY id DESC LIMIT 1",
      [exam.id, req.user.id]
    );
    if (submitted.length) {
      return res.status(403).json({
        code: 'TEST_ALREADY_COMPLETED',
        attemptId: submitted[0].id,
        error: 'Only 1 attempt is allowed per mock test. Retests are disabled — loading your saved result.'
      });
    }

    const allQuestions = await query(
      `SELECT id, question_text, option_a, option_b, option_c, option_d
       FROM mock_questions WHERE mock_test_id = ?`,
      [exam.id]
    );

    if (!allQuestions.length) {
      return res.status(400).json({ error: 'This mock test has no questions configured yet.' });
    }

    // Resume existing in-progress attempt if not expired; finalize if expired so student cannot reset timer
    const existing = await query(
      "SELECT * FROM exam_attempts WHERE mock_test_id = ? AND user_id = ? AND status = 'IN_PROGRESS' ORDER BY id DESC LIMIT 1",
      [exam.id, req.user.id]
    );

    let attempt = null;
    if (existing.length) {
      const elapsedSec = Math.floor((Date.now() - parseDbDate(existing[0].started_at).getTime()) / 1000);
      const totalSec = exam.duration_minutes * 60;
      if (elapsedSec >= 0 && elapsedSec < totalSec) {
        attempt = existing[0];
      } else {
        await finalizeAndGradeAttempt(existing[0], exam);
        return res.status(403).json({
          code: 'TEST_ALREADY_COMPLETED',
          attemptId: existing[0].id,
          error: 'Your allotted exam time expired and your attempt has been submitted. Only 1 attempt is allowed per mock test.'
        });
      }
    }

    let servedQuestions = [];

    if (!attempt) {
      const targetCount = Number(exam.question_target || allQuestions.length);
      const picked = cryptoShuffle(allQuestions).slice(0, Math.min(targetCount, allQuestions.length));
      const marksPerQ = Number(exam.marks_per_question || 2);
      const totalMarks = picked.length * marksPerQ;

      const ins = await query(
        "INSERT INTO exam_attempts (mock_test_id, user_id, status, total_questions, total_marks) VALUES (?, ?, 'IN_PROGRESS', ?, ?)",
        [exam.id, req.user.id, picked.length, totalMarks]
      );
      const [created] = await query('SELECT * FROM exam_attempts WHERE id = ?', [ins.insertId]);
      attempt = created;

      for (let idx = 0; idx < picked.length; idx += 1) {
        const q = picked[idx];
        const optionOrder = cryptoShuffle(['A', 'B', 'C', 'D']).join('');
        await query(
          "INSERT INTO exam_answers (attempt_id, question_id, display_order, option_order, status) VALUES (?, ?, ?, ?, 'NOT_ANSWERED')",
          [attempt.id, q.id, idx + 1, optionOrder]
        );
        servedQuestions.push(applyOptionOrder(q, optionOrder, false));
      }
    } else {
      const savedRows = await query(
        `SELECT mq.id, mq.question_text, mq.option_a, mq.option_b, mq.option_c, mq.option_d,
                ea.display_order, ea.option_order
         FROM exam_answers ea
         JOIN mock_questions mq ON mq.id = ea.question_id
         WHERE ea.attempt_id = ?
         ORDER BY ea.display_order ASC, mq.id ASC`,
        [attempt.id]
      );
      if (savedRows.length) {
        const needsShuffle = savedRows.every((r) => Number(r.display_order || 0) === 0);
        if (needsShuffle) {
          const reshuffled = cryptoShuffle(savedRows);
          for (let idx = 0; idx < reshuffled.length; idx += 1) {
            const row = reshuffled[idx];
            const optionOrder = cryptoShuffle(['A', 'B', 'C', 'D']).join('');
            await query(
              'UPDATE exam_answers SET display_order = ?, option_order = ? WHERE attempt_id = ? AND question_id = ?',
              [idx + 1, optionOrder, attempt.id, row.id]
            );
            servedQuestions.push(applyOptionOrder(row, optionOrder, false));
          }
        } else {
          servedQuestions = savedRows.map((row) => applyOptionOrder(row, row.option_order, false));
        }
      }
    }

    const savedAnswers = await query(
      'SELECT question_id, selected_option, status FROM exam_answers WHERE attempt_id = ?',
      [attempt.id]
    );

    const elapsedSec = Math.max(0, Math.floor((Date.now() - parseDbDate(attempt.started_at).getTime()) / 1000));
    const remainingSeconds = Math.max(0, exam.duration_minutes * 60 - elapsedSec);

    res.json({
      exam,
      attempt,
      remainingSeconds,
      questions: servedQuestions,
      answers: savedAnswers
    });
  } catch (err) {
    console.error('Start exam error:', err);
    res.status(500).json({ error: 'Failed to start mock test.' });
  }
});

router.put('/attempts/:attemptId/answer', authenticate, async (req, res) => {
  try {
    const { questionId, selectedOption = null, status = 'ANSWERED' } = req.body;
    const attempts = await query(
      `SELECT ea.*, mt.subject_code, mt.subject_name
       FROM exam_attempts ea
       JOIN mock_tests mt ON mt.id = ea.mock_test_id
       WHERE ea.id = ? AND ea.user_id = ? AND ea.status = 'IN_PROGRESS' LIMIT 1`,
      [req.params.attemptId, req.user.id]
    );
    if (!attempts.length) {
      return res.status(404).json({ error: 'Active exam attempt not found.' });
    }
    const access = await checkSubjectExamAccess(req.user, attempts[0].subject_code);
    if (!access.isUnlocked) {
      return res.status(403).json({
        code: 'EXAM_MATERIALS_REQUIRED',
        error: `Active licenses for both Textbook and MCQ Book (${attempts[0].subject_code}) are required to continue this exam.`
      });
    }

    const validStatus = ['NOT_ANSWERED', 'ANSWERED', 'MARKED_REVIEW'].includes(status) ? status : 'ANSWERED';
    const upd = await query(
      'UPDATE exam_answers SET selected_option = ?, status = ? WHERE attempt_id = ? AND question_id = ?',
      [selectedOption, validStatus, attempts[0].id, questionId]
    );
    if (!upd.affectedRows) {
      await query(
        `INSERT INTO exam_answers (attempt_id, question_id, selected_option, status)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE selected_option = VALUES(selected_option), status = VALUES(status)`,
        [attempts[0].id, questionId, selectedOption, validStatus]
      );
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Save answer error:', err);
    res.status(500).json({ error: 'Failed to save response.' });
  }
});

router.post('/attempts/:attemptId/submit', authenticate, async (req, res) => {
  try {
    const attempts = await query(
      'SELECT * FROM exam_attempts WHERE id = ? AND user_id = ? LIMIT 1',
      [req.params.attemptId, req.user.id]
    );
    if (!attempts.length) return res.status(404).json({ error: 'Exam attempt not found.' });
    const attempt = attempts[0];

    const [exam] = await query('SELECT * FROM mock_tests WHERE id = ?', [attempt.mock_test_id]);
    const access = await checkSubjectExamAccess(req.user, exam?.subject_code);
    if (!access.isUnlocked) {
      return res.status(403).json({
        code: 'EXAM_MATERIALS_REQUIRED',
        error: `Active licenses for both Textbook and MCQ Book (${exam?.subject_code}) are required to submit this exam.`
      });
    }
    const result = await finalizeAndGradeAttempt(attempt, exam);

    res.json({ result });
  } catch (err) {
    console.error('Submit exam error:', err);
    res.status(500).json({ error: 'Failed to submit exam.' });
  }
});

router.get('/attempts/:attemptId/result', authenticate, async (req, res) => {
  try {
    const attempts = await query(
      `SELECT ea.*, u.full_name AS candidate_name, u.student_code AS candidate_code, u.email AS candidate_email
       FROM exam_attempts ea
       JOIN users u ON u.id = ea.user_id
       WHERE ea.id = ? AND (ea.user_id = ? OR ? = 'admin')
       LIMIT 1`,
      [req.params.attemptId, req.user.id, req.user.role]
    );
    if (!attempts.length) {
      return res.status(404).json({ error: 'Mock test result not found.' });
    }
    const attempt = attempts[0];
    if (attempt.status !== 'SUBMITTED') {
      return res.status(400).json({ error: 'This mock test attempt has not been submitted yet.' });
    }
    const [exam] = await query('SELECT * FROM mock_tests WHERE id = ?', [attempt.mock_test_id]);
    const result = await finalizeAndGradeAttempt(attempt, exam);
    res.json({
      result,
      candidate: {
        full_name: attempt.candidate_name,
        student_code: attempt.candidate_code,
        email: attempt.candidate_email
      }
    });
  } catch (err) {
    console.error('Get attempt result error:', err);
    res.status(500).json({ error: 'Failed to load mock test result.' });
  }
});

export default router;
