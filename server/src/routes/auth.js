import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { authenticate, signAuthToken, signUnlockTicketToken } from '../middleware/auth.js';

const router = express.Router();
const CAPTCHA_SECRET = process.env.JWT_SECRET || 'dev_nise_captcha_secret';

function createCaptchaChallenge() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  const exp = Math.floor(Date.now() / 1000) + 300;
  const payload = Buffer.from(JSON.stringify({ code, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', CAPTCHA_SECRET).update(payload).digest('base64url');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="44" viewBox="0 0 150 44">
    <rect width="150" height="44" rx="8" fill="#EEF2FF"/>
    <line x1="8" y1="14" x2="142" y2="30" stroke="#C7D2FE" stroke-width="1.5"/>
    <line x1="12" y1="34" x2="136" y2="10" stroke="#FED7AA" stroke-width="1.5"/>
    <text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" font-family="monospace" font-size="22" font-weight="bold" letter-spacing="4" fill="#4D0AA4">${code}</text>
  </svg>`;
  return {
    captchaToken: `${payload}.${sig}`,
    svgDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  };
}

function verifyCaptchaChallenge(token, input) {
  if (!token || !input || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', CAPTCHA_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return false;
  }
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (data.exp < Math.floor(Date.now() / 1000)) return false;
  return data.code.toUpperCase() === String(input).trim().toUpperCase();
}

function generateStudentCode() {
  return `NISE-${Math.floor(100000 + Math.random() * 900000)}`;
}

router.get('/captcha', (_req, res) => {
  res.json(createCaptchaChallenge());
});

router.post('/register', async (req, res) => {
  try {
    const {
      fullName,
      email,
      mobile,
      courseTrack = 'General',
      city = '',
      password,
      context = 'storefront'
    } = req.body;

    if (!fullName || !email || !mobile || !password) {
      return res.status(400).json({ error: 'Full name, email, mobile, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanMobile = String(mobile).trim();

    const existing = await query(
      'SELECT id, email, mobile FROM users WHERE email = ? OR mobile = ? LIMIT 1',
      [cleanEmail, cleanMobile]
    );

    if (existing.length > 0) {
      if (context === 'mock_test') {
        return res.status(409).json({
          alreadyRegistered: true,
          code: 'ALREADY_REGISTERED_MOCK_TEST',
          email: existing[0].email,
          error: 'You are already registered with NISE! Please proceed directly to login for the MCQ Mock Test.'
        });
      }
      return res.status(409).json({
        alreadyRegistered: true,
        error: 'An account with this email or mobile number already exists. Please log in.'
      });
    }

    const hash = await bcrypt.hash(password, 10);
    const studentCode = generateStudentCode();
    const maxDevices = Number(process.env.DEFAULT_MAX_DEVICES || 2);

    const result = await query(
      `INSERT INTO users (student_code, full_name, email, mobile, course_track, city, password_hash, role, max_devices)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'student', ?)`,
      [studentCode, fullName.trim(), cleanEmail, cleanMobile, courseTrack, city.trim(), hash, maxDevices]
    );

    const userId = result.insertId;
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const deviceFingerprint = String(req.body.deviceFingerprint || req.headers['x-device-fingerprint'] || req.headers['user-agent'] || 'web').slice(0, 190);
    const deviceHardwareSig = String(req.body.deviceHardwareSig || req.headers['x-device-hw'] || '').slice(0, 190);
    const deviceLabel = String(req.body.deviceLabel || 'Web Browser').slice(0, 140);
    const deviceType = String(req.body.deviceType || 'Desktop').slice(0, 28);

    const devIns = await query(
      `INSERT INTO user_devices (user_id, device_fingerprint, device_hardware_sig, device_label, device_type, ip_address, slot_number, is_locked, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1)`,
      [userId, deviceFingerprint, deviceHardwareSig, deviceLabel, deviceType, req.ip || '']
    );

    await query(
      `INSERT INTO user_sessions (user_id, device_id, session_token, device_fingerprint, device_label, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, devIns.insertId, sessionToken, deviceFingerprint, deviceLabel, req.ip || '']
    );

    const token = signAuthToken({ userId, role: 'student', sessionToken });
    const [user] = await query(
      'SELECT id, student_code, full_name, email, mobile, course_track, city, role, max_devices FROM users WHERE id = ?',
      [userId]
    );

    res.status(201).json({
      token,
      user,
      deviceStatus: {
        justLockedNewDevice: true,
        slotNumber: 1,
        lockedCount: 1,
        maxDevices: maxDevices,
        deviceLabel
      }
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const {
      identifier,
      password,
      captchaToken,
      captchaInput,
      requireCaptcha = false,
      deviceFingerprint: bodyFp,
      deviceHardwareSig: bodyHw,
      deviceLabel: bodyLabel = 'Web Browser',
      deviceType: bodyType = 'Desktop'
    } = req.body;

    const deviceFingerprint = String(bodyFp || req.headers['x-device-fingerprint'] || 'web-default').slice(0, 190);
    const deviceHardwareSig = String(bodyHw || req.headers['x-device-hw'] || '').slice(0, 190);
    const deviceLabel = String(bodyLabel || 'Web Browser').slice(0, 140);
    const deviceType = String(bodyType || 'Desktop').slice(0, 28);

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Email / Mobile / Student ID and password are required.' });
    }

    if (requireCaptcha) {
      if (!verifyCaptchaChallenge(captchaToken, captchaInput)) {
        return res.status(400).json({ error: 'Invalid or expired CAPTCHA. Please try again.', code: 'INVALID_CAPTCHA' });
      }
    }

    const cleanId = String(identifier).trim();
    const users = await query(
      `SELECT * FROM users
       WHERE LOWER(email) = ? OR mobile = ? OR UPPER(student_code) = ? OR (role = 'admin' AND LOWER(full_name) = ?)
       LIMIT 1`,
      [cleanId.toLowerCase(), cleanId, cleanId.toUpperCase(), cleanId.toLowerCase()]
    );

    if (!users.length) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = users[0];
    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is disabled. Contact NISE support.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    let deviceStatus = null;
    let boundDeviceId = null;

    if (user.role === 'student') {
      const lockedDevices = await query(
        `SELECT id, slot_number, device_fingerprint, device_hardware_sig, device_label, device_type, ip_address, locked_at, last_seen_at
         FROM user_devices
         WHERE user_id = ? AND is_active = 1
         ORDER BY slot_number ASC, id ASC`,
        [user.id]
      );

      const fpMatch = lockedDevices.find((d) => d.device_fingerprint === deviceFingerprint);

      if (fpMatch) {
        if (fpMatch.device_hardware_sig && deviceHardwareSig && fpMatch.device_hardware_sig !== deviceHardwareSig) {
          return res.status(403).json({
            code: 'DEVICE_SIGNATURE_MISMATCH',
            error: 'Device security signature mismatch. Copying browser storage or sharing sessions across devices is prohibited by NISE DRM.',
            unlockTicketAuthToken: signUnlockTicketToken({ userId: user.id, attemptedDeviceLabel: deviceLabel }),
            lockedDevices: lockedDevices.map((d) => ({
              id: d.id,
              slot_number: d.slot_number,
              device_label: d.device_label,
              device_type: d.device_type,
              locked_at: d.locked_at,
              last_seen_at: d.last_seen_at
            })),
            maxDevices: user.max_devices
          });
        }

        boundDeviceId = fpMatch.id;
        const nextHardwareSig = deviceHardwareSig || fpMatch.device_hardware_sig || '';
        await query(
          'UPDATE user_devices SET last_seen_at = NOW(), ip_address = ?, device_hardware_sig = ? WHERE id = ?',
          [req.ip || '', nextHardwareSig, boundDeviceId]
        );
        // Rotate previous browser session token only for this same locked device
        await query(
          'UPDATE user_sessions SET is_active = 0 WHERE user_id = ? AND device_fingerprint = ?',
          [user.id, deviceFingerprint]
        );

        deviceStatus = {
          justLockedNewDevice: false,
          slotNumber: fpMatch.slot_number,
          lockedCount: lockedDevices.length,
          maxDevices: user.max_devices,
          deviceLabel: fpMatch.device_label
        };
      } else {
        if (lockedDevices.length >= user.max_devices) {
          return res.status(403).json({
            code: 'DEVICE_LOCKED_LIMIT_REACHED',
            maxDevices: user.max_devices,
            lockedDevices: lockedDevices.map((d) => ({
              id: d.id,
              slot_number: d.slot_number,
              device_label: d.device_label,
              device_type: d.device_type,
              locked_at: d.locked_at,
              last_seen_at: d.last_seen_at
            })),
            attemptedDeviceLabel: deviceLabel,
            unlockTicketAuthToken: signUnlockTicketToken({ userId: user.id, attemptedDeviceLabel: deviceLabel }),
            error: `Account Locked: All ${user.max_devices} device slots for your NISE Student ID (${user.student_code}) are permanently locked. Self-removal is disabled to stop credential sharing. If you logged in on a wrong device by mistake, raise a Device Unlock Ticket for Admin approval.`
          });
        }

        const usedSlots = new Set(lockedDevices.map((d) => Number(d.slot_number)));
        let nextSlot = 1;
        while (usedSlots.has(nextSlot)) nextSlot += 1;

        const devIns = await query(
          `INSERT INTO user_devices (user_id, device_fingerprint, device_hardware_sig, device_label, device_type, ip_address, slot_number, is_locked, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
          [user.id, deviceFingerprint, deviceHardwareSig, deviceLabel, deviceType, req.ip || '', nextSlot]
        );
        boundDeviceId = devIns.insertId;

        deviceStatus = {
          justLockedNewDevice: true,
          slotNumber: nextSlot,
          lockedCount: lockedDevices.length + 1,
          maxDevices: user.max_devices,
          deviceLabel
        };
      }
    }

    const sessionToken = crypto.randomBytes(32).toString('hex');
    await query(
      `INSERT INTO user_sessions (user_id, device_id, session_token, device_fingerprint, device_label, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [user.id, boundDeviceId, sessionToken, deviceFingerprint, deviceLabel, req.ip || '']
    );

    const token = signAuthToken({ userId: user.id, role: user.role, sessionToken });
    const safeUser = {
      id: user.id,
      student_code: user.student_code,
      full_name: user.full_name,
      email: user.email,
      mobile: user.mobile,
      course_track: user.course_track,
      city: user.city,
      role: user.role,
      max_devices: user.max_devices
    };

    res.json({ token, user: safeUser, deviceStatus });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  const currentFp = String(req.deviceFingerprint || req.headers['x-device-fingerprint'] || '');
  const devices = await query(
    `SELECT id, slot_number, device_label, device_type, ip_address, is_locked, locked_at, last_seen_at,
            (device_fingerprint = ?) AS is_current
     FROM user_devices
     WHERE user_id = ? AND is_active = 1
     ORDER BY slot_number ASC, id ASC`,
    [currentFp, req.user.id]
  );
  const sessions = await query(
    'SELECT id, device_label, ip_address, last_seen_at, created_at, (session_token = ?) AS is_current FROM user_sessions WHERE user_id = ? AND is_active = 1 ORDER BY last_seen_at DESC',
    [req.sessionToken || '', req.user.id]
  );
  const tickets = await query(
    `SELECT id, ticket_number, category, target_device_id, attempted_device_label, requested_course_track, reason, status, admin_notes, created_at, resolved_at
     FROM support_tickets
     WHERE user_id = ?
     ORDER BY created_at DESC LIMIT 10`,
    [req.user.id]
  );
  res.json({ user: req.user, devices, sessions, tickets });
});

router.post('/logout', authenticate, async (req, res) => {
  // Logging out only ends this browser auth token — locked devices in user_devices STAY permanently bound!
  if (req.sessionToken) {
    await query('UPDATE user_sessions SET is_active = 0 WHERE user_id = ? AND session_token = ?', [
      req.user.id,
      req.sessionToken
    ]);
  }
  res.json({ ok: true });
});

router.delete('/sessions/:sessionId', authenticate, async (_req, res) => {
  return res.status(403).json({
    code: 'DEVICE_LOCK_ENFORCED',
    error: 'Students cannot remove or sign out locked devices. Please raise a Device Unlock Ticket for NISE Admin approval.'
  });
});

export default router;
