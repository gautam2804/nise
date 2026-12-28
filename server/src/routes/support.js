import express from 'express';
import { query } from '../config/db.js';
import { authenticate, optionalAuth, verifyUnlockTicketToken } from '../middleware/auth.js';
import { CONTACT_RECEIVER_EMAIL, sendEmailToNise } from '../services/mailer.js';
import { extractCourseCode, normalizeCourseTrack } from '../utils/courses.js';

const router = express.Router();

function generateTicketNumber(prefix = 'TKT') {
  return `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
}

// General Contact Us Enquiry (public or logged-in) -> Saves to DB & mails directly to info@niseskill.com
router.post('/contact', optionalAuth, async (req, res) => {
  try {
    const {
      fullName = '',
      email = '',
      mobile = '',
      city = '',
      subject = 'Course & Material Enquiry',
      message = ''
    } = req.body;

    const cleanName = String(fullName || req.user?.full_name || '').trim();
    const cleanEmail = String(email || req.user?.email || '').trim().toLowerCase();
    const cleanMobile = String(mobile || req.user?.mobile || '').trim();
    const cleanCity = String(city || req.user?.city || '').trim();
    const cleanSubject = String(subject || 'Course & Material Enquiry').trim();
    const cleanMessage = String(message || '').trim();

    if (!cleanName || !cleanEmail || !cleanMobile) {
      return res.status(400).json({ error: 'Full Name, Email Address, and Mobile Number are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (cleanMessage.length < 10) {
      return res.status(400).json({ error: 'Please write your message in at least 10 characters.' });
    }

    const refNumber = generateTicketNumber('ENQ');
    const storedReason = cleanCity ? `[${cleanSubject} • ${cleanCity}] ${cleanMessage}` : `[${cleanSubject}] ${cleanMessage}`;

    const ins = await query(
      `INSERT INTO support_tickets
       (ticket_number, user_id, student_code, student_name, email, mobile, category, attempted_device_label, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
      [
        refNumber,
        req.user?.id || null,
        req.user?.student_code || '',
        cleanName.slice(0, 140),
        cleanEmail.slice(0, 180),
        cleanMobile.slice(0, 20),
        cleanSubject.slice(0, 50),
        cleanCity.slice(0, 140),
        storedReason.slice(0, 1200)
      ]
    );

    const [ticket] = await query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [ins.insertId]);

    const mailStatus = await sendEmailToNise({
      subject: `[NISE Enquiry ${refNumber}] ${cleanSubject} — ${cleanName}`,
      replyTo: cleanEmail,
      intro: 'A new Contact Us enquiry was submitted on the NISE Digital Knowledge Platform:',
      rows: [
        ['Reference ID', refNumber],
        ['Enquiry Type', cleanSubject],
        ['Name', cleanName],
        ['Student ID', req.user?.student_code || 'Guest / New Student'],
        ['Email', cleanEmail],
        ['Mobile / WhatsApp', cleanMobile],
        ['City', cleanCity || 'Not specified'],
        ['Message', cleanMessage]
      ]
    });

    res.status(201).json({
      ok: true,
      ticket,
      emailDelivered: mailStatus.sent,
      receiver: CONTACT_RECEIVER_EMAIL,
      message: mailStatus.sent
        ? `Thank you! Your message (${refNumber}) has been sent directly to ${CONTACT_RECEIVER_EMAIL}.`
        : `Thank you! Your enquiry (${refNumber}) has been recorded for ${CONTACT_RECEIVER_EMAIL} and our team will contact you shortly.`
    });
  } catch (err) {
    console.error('Contact enquiry error:', err);
    res.status(500).json({ error: 'Unable to send your enquiry right now. Please try again.' });
  }
});

router.post('/device-unlock-ticket', optionalAuth, async (req, res) => {
  try {
    const {
      unlockTicketAuthToken = '',
      targetDeviceId = null,
      attemptedDeviceLabel = '',
      category = 'DEVICE_UNLOCK',
      reason = '',
      studentCode = '',
      email = '',
      mobile = ''
    } = req.body;

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 10) {
      return res.status(400).json({ error: 'Please explain your issue in at least 10 characters (e.g. which device was logged in by mistake).' });
    }

    let targetUser = req.user || null;
    let detectedAttemptedLabel = String(attemptedDeviceLabel || '').trim();

    if (!targetUser && unlockTicketAuthToken) {
      const decoded = verifyUnlockTicketToken(unlockTicketAuthToken);
      if (!decoded) {
        return res.status(401).json({ error: 'Your unlock verification expired. Please try logging in again to raise a ticket.' });
      }
      const rows = await query('SELECT * FROM users WHERE id = ? AND is_active = 1 LIMIT 1', [decoded.userId]);
      if (rows.length) {
        targetUser = rows[0];
        if (!detectedAttemptedLabel && decoded.attemptedDeviceLabel) {
          detectedAttemptedLabel = decoded.attemptedDeviceLabel;
        }
      }
    }

    // Contact Support page verification using Student ID + Email + Mobile
    if (!targetUser) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanMobile = String(mobile || '').trim();
      const cleanCode = String(studentCode || '').trim().toUpperCase();
      if (!cleanEmail || !cleanMobile) {
        return res.status(400).json({
          error: 'Registered Email and Mobile Number are required to verify your student account.'
        });
      }
      const rows = await query(
        `SELECT * FROM users
         WHERE email = ? AND mobile = ? ${cleanCode ? 'AND student_code = ?' : ''}
         LIMIT 1`,
        cleanCode ? [cleanEmail, cleanMobile, cleanCode] : [cleanEmail, cleanMobile]
      );
      if (!rows.length) {
        return res.status(404).json({
          error: 'No student account matched that Email, Mobile Number, and Student ID combination.'
        });
      }
      targetUser = rows[0];
    }

    // Prevent spam of duplicate OPEN device unlock tickets
    if (category === 'DEVICE_UNLOCK') {
      const existingOpen = await query(
        `SELECT ticket_number, created_at FROM support_tickets
         WHERE user_id = ? AND category = 'DEVICE_UNLOCK' AND status IN ('OPEN', 'IN_REVIEW')
         ORDER BY created_at DESC LIMIT 1`,
        [targetUser.id]
      );
      if (existingOpen.length) {
        return res.status(409).json({
          code: 'TICKET_ALREADY_OPEN',
          ticketNumber: existingOpen[0].ticket_number,
          error: `You already have an open Device Unlock Ticket (${existingOpen[0].ticket_number}). Our support team is reviewing it — please call +91 9858616158 with this ticket number for urgent approval.`
        });
      }
    }

    let validTargetDeviceId = null;
    if (targetDeviceId) {
      const devs = await query(
        'SELECT id FROM user_devices WHERE id = ? AND user_id = ? AND is_active = 1 LIMIT 1',
        [Number(targetDeviceId), targetUser.id]
      );
      if (devs.length) validTargetDeviceId = devs[0].id;
    }

    const ticketNumber = generateTicketNumber('TKT');
    const ins = await query(
      `INSERT INTO support_tickets
       (ticket_number, user_id, student_code, student_name, email, mobile, category, target_device_id, attempted_device_label, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
      [
        ticketNumber,
        targetUser.id,
        targetUser.student_code || '',
        targetUser.full_name,
        targetUser.email,
        targetUser.mobile || '',
        String(category || 'DEVICE_UNLOCK').slice(0, 50),
        validTargetDeviceId,
        detectedAttemptedLabel.slice(0, 140),
        cleanReason.slice(0, 1200)
      ]
    );

    const [ticket] = await query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [ins.insertId]);

    const mailStatus = await sendEmailToNise({
      subject: `[NISE Device Unlock Ticket ${ticketNumber}] ${targetUser.full_name} (${targetUser.student_code})`,
      replyTo: targetUser.email,
      intro: 'A student submitted a Device Unlock Support Ticket:',
      rows: [
        ['Ticket Number', ticketNumber],
        ['Student Name', targetUser.full_name],
        ['Student ID', targetUser.student_code],
        ['Email', targetUser.email],
        ['Mobile', targetUser.mobile],
        ['Target Device ID', validTargetDeviceId ? `Slot ID #${validTargetDeviceId}` : 'Reset All Devices'],
        ['Blocked Attempted Browser', detectedAttemptedLabel || 'N/A'],
        ['Reason', cleanReason]
      ]
    });

    res.status(201).json({
      ok: true,
      ticket,
      emailDelivered: mailStatus.sent,
      receiver: CONTACT_RECEIVER_EMAIL,
      message: `Support Ticket ${ticketNumber} created and forwarded to ${CONTACT_RECEIVER_EMAIL}! NISE Admin will review and unlock your device slot.`
    });
  } catch (err) {
    console.error('Support ticket error:', err);
    res.status(500).json({ error: 'Unable to submit support ticket. Please try again.' });
  }
});

// Authenticated Student: Submit a Course Change Request for Admin Approval
router.post('/course-change-ticket', authenticate, async (req, res) => {
  try {
    const { requestedCourseTrack = '', reason = '' } = req.body;
    const normalized = normalizeCourseTrack(requestedCourseTrack);
    if (!normalized) {
      return res.status(400).json({ error: 'Please select a valid target diploma course (ADIS, FR, FS, or EZ).' });
    }
    const currentCode = extractCourseCode(req.user.course_track);
    if (currentCode === normalized.code) {
      return res.status(400).json({ error: `Your account is already enrolled in ${normalized.label}.` });
    }

    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 8) {
      return res.status(400).json({ error: 'Please provide a brief reason (at least 8 characters) for changing your course.' });
    }

    const existingOpen = await query(
      `SELECT ticket_number, requested_course_track FROM support_tickets
       WHERE user_id = ? AND category = 'COURSE_CHANGE' AND status IN ('OPEN', 'IN_REVIEW')
       ORDER BY created_at DESC LIMIT 1`,
      [req.user.id]
    );
    if (existingOpen.length) {
      return res.status(409).json({
        code: 'TICKET_ALREADY_OPEN',
        ticketNumber: existingOpen[0].ticket_number,
        error: `You already have an open Course Change Request (${existingOpen[0].ticket_number}) for ${existingOpen[0].requested_course_track}. Please wait for NISE Admin approval.`
      });
    }

    const ticketNumber = generateTicketNumber('CRS');
    const ins = await query(
      `INSERT INTO support_tickets
       (ticket_number, user_id, student_code, student_name, email, mobile, category, requested_course_track, reason, status)
       VALUES (?, ?, ?, ?, ?, ?, 'COURSE_CHANGE', ?, ?, 'OPEN')`,
      [
        ticketNumber,
        req.user.id,
        req.user.student_code || '',
        req.user.full_name,
        req.user.email,
        req.user.mobile || '',
        normalized.label,
        cleanReason.slice(0, 1200)
      ]
    );

    const [ticket] = await query('SELECT * FROM support_tickets WHERE id = ? LIMIT 1', [ins.insertId]);

    const mailStatus = await sendEmailToNise({
      subject: `[NISE Course Change Request ${ticketNumber}] ${req.user.full_name} (${req.user.student_code})`,
      replyTo: req.user.email,
      intro: 'A student submitted a Course Selection Update request for Admin approval:',
      rows: [
        ['Ticket Number', ticketNumber],
        ['Student Name', req.user.full_name],
        ['Student ID', req.user.student_code],
        ['Current Course', req.user.course_track],
        ['Requested Course', normalized.label],
        ['Reason', cleanReason]
      ]
    });

    res.status(201).json({
      ok: true,
      ticket,
      emailDelivered: mailStatus.sent,
      message: `Course Change Request ${ticketNumber} (${normalized.label}) submitted! Your resources will update as soon as NISE Admin approves it.`
    });
  } catch (err) {
    console.error('Course change ticket error:', err);
    res.status(500).json({ error: 'Unable to submit course change request. Please try again.' });
  }
});

router.get('/my-tickets', authenticate, async (req, res) => {
  const tickets = await query(
    `SELECT id, ticket_number, category, target_device_id, attempted_device_label, requested_course_track, reason, status, admin_notes, created_at, resolved_at
     FROM support_tickets
     WHERE user_id = ?
     ORDER BY created_at DESC LIMIT 20`,
    [req.user.id]
  );
  res.json({ tickets });
});

export default router;
