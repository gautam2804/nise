import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_nise_jwt_secret_change_me';

export function signAuthToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function signUnlockTicketToken({ userId, attemptedDeviceLabel = '' }) {
  return jwt.sign(
    { purpose: 'DEVICE_UNLOCK_TICKET', userId, attemptedDeviceLabel },
    JWT_SECRET,
    { expiresIn: '20m' }
  );
}

export function verifyUnlockTicketToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded?.purpose !== 'DEVICE_UNLOCK_TICKET' || !decoded?.userId) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function verifySessionAndDevice(decoded, req) {
  const users = await query(
    'SELECT id, student_code, full_name, email, mobile, course_track, city, role, max_devices, is_active FROM users WHERE id = ? LIMIT 1',
    [decoded.userId]
  );

  if (!users.length || !users[0].is_active) {
    return { error: 'Account inactive or not found.', code: 'ACCOUNT_INACTIVE' };
  }

  const user = users[0];
  const headerFp = String(req.headers['x-device-fingerprint'] || '').trim();
  const headerHw = String(req.headers['x-device-hw'] || '').trim();

  if (decoded.sessionToken) {
    const sessions = await query(
      'SELECT id, is_active, device_fingerprint FROM user_sessions WHERE user_id = ? AND session_token = ? LIMIT 1',
      [decoded.userId, decoded.sessionToken]
    );
    if (!sessions.length || !sessions[0].is_active) {
      return {
        error: 'This device session has been signed out or unlocked by Admin. Please log in again.',
        code: 'SESSION_REVOKED'
      };
    }

    const session = sessions[0];
    if (user.role === 'student') {
      if (!headerFp || (session.device_fingerprint && headerFp !== session.device_fingerprint)) {
        return {
          error: 'Device verification mismatch. Sharing or copying sessions across devices is blocked by NISE DRM.',
          code: 'SESSION_REVOKED'
        };
      }

      const devices = await query(
        'SELECT id, device_hardware_sig, is_active FROM user_devices WHERE user_id = ? AND device_fingerprint = ? AND is_active = 1 LIMIT 1',
        [user.id, session.device_fingerprint]
      );

      if (!devices.length) {
        await query('UPDATE user_sessions SET is_active = 0 WHERE id = ?', [session.id]);
        return {
          error: 'This device has been unlocked or reset by NISE Admin. Please log in again to register your authorized device.',
          code: 'SESSION_REVOKED'
        };
      }

      const dev = devices[0];
      if (dev.device_hardware_sig && headerHw && dev.device_hardware_sig !== headerHw) {
        return {
          error: 'Hardware signature mismatch for this locked device. Contact NISE support if you changed devices.',
          code: 'SESSION_REVOKED'
        };
      }

      await query('UPDATE user_devices SET last_seen_at = NOW() WHERE id = ?', [dev.id]);
    }

    await query('UPDATE user_sessions SET last_seen_at = NOW() WHERE id = ?', [session.id]);
  } else if (user.role === 'student') {
    return { error: 'Device-bound session required. Please log in again.', code: 'SESSION_REVOKED' };
  }

  return { user, sessionToken: decoded.sessionToken || null, deviceFingerprint: headerFp };
}

export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const verified = await verifySessionAndDevice(decoded, req);
    if (verified.error) {
      return res.status(401).json({ error: verified.error, code: verified.code || 'SESSION_REVOKED' });
    }

    req.user = verified.user;
    req.sessionToken = verified.sessionToken;
    req.deviceFingerprint = verified.deviceFingerprint;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired login token.' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!token) return next();
    const decoded = jwt.verify(token, JWT_SECRET);
    const verified = await verifySessionAndDevice(decoded, req);
    if (verified.error) {
      req.authRevoked = true;
      req.authRevokedMessage = verified.error;
      return next();
    }
    req.user = verified.user;
    req.sessionToken = verified.sessionToken;
    req.deviceFingerprint = verified.deviceFingerprint;
  } catch {
    // Ignore invalid optional tokens on public routes
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}
