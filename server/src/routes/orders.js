import express from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { getConnection, query } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { extractCourseCode } from '../utils/courses.js';

const router = express.Router();

export function isRazorpayActive() {
  return (
    process.env.RAZORPAY_ENABLED === 'true' &&
    Boolean(process.env.RAZORPAY_KEY_ID) &&
    Boolean(process.env.RAZORPAY_KEY_SECRET)
  );
}

function getRazorpayClient() {
  if (!isRazorpayActive()) {
    throw new Error('Razorpay is not enabled or keys are missing in server/.env.');
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
}

function isPurchaseAllowedForUser(user) {
  if (isRazorpayActive()) return true;
  if (!user) return false;
  return user.role === 'admin';
}

function safeTimingEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function extractRazorpayMethodInfo(p) {
  if (!p || !p.method) {
    return { method: 'RAZORPAY', detail: 'Razorpay Checkout', summary: null };
  }
  const rawMethod = String(p.method).toLowerCase();
  const method = rawMethod.toUpperCase();
  let detail = method;

  if (rawMethod === 'upi') {
    detail = p.vpa ? `UPI (${p.vpa})` : 'UPI / QR';
  } else if (rawMethod === 'card') {
    const net = p.card?.network || '';
    const cardType = p.card?.type ? `${p.card.type.charAt(0).toUpperCase()}${p.card.type.slice(1)} Card` : 'Card';
    const last4 = p.card?.last4 ? `•••• ${p.card.last4}` : '';
    const issuer = p.card?.issuer ? `(${p.card.issuer})` : '';
    detail = [net, cardType, last4, issuer].filter(Boolean).join(' ').trim();
  } else if (rawMethod === 'netbanking') {
    detail = p.bank ? `NetBanking (${p.bank})` : 'NetBanking';
  } else if (rawMethod === 'wallet') {
    detail = p.wallet ? `Wallet (${p.wallet})` : 'Wallet';
  } else if (rawMethod === 'paylater') {
    detail = p.wallet ? `Pay Later (${p.wallet})` : 'Pay Later';
  } else if (rawMethod === 'emi') {
    detail = p.bank ? `EMI (${p.bank})` : 'EMI';
  }

  return {
    method: method.slice(0, 48),
    detail: detail.slice(0, 145),
    summary: {
      method: p.method,
      bank: p.bank || null,
      wallet: p.wallet || null,
      vpa: p.vpa || null,
      card: p.card ? { network: p.card.network, type: p.card.type, last4: p.card.last4, issuer: p.card.issuer } : null,
      fee: p.fee || null,
      tax: p.tax || null
    }
  };
}

async function resolveCheckoutItems(conn, user, directMaterialId) {
  let rows = [];
  if (directMaterialId) {
    const [resRows] = await conn.execute(
      'SELECT id, title, price_inr, license_days, msbte_course FROM materials WHERE id = ? AND is_active = 1',
      [directMaterialId]
    );
    rows = resRows;
  } else {
    const [resRows] = await conn.execute(
      `SELECT m.id, m.title, m.price_inr, m.license_days, m.msbte_course
       FROM cart_items ci
       JOIN materials m ON m.id = ci.material_id
       WHERE ci.user_id = ? AND m.is_active = 1`,
      [user.id]
    );
    rows = resRows;
  }
  if (user.role !== 'admin') {
    const lockedCourse = extractCourseCode(user.course_track);
    rows = rows.filter((r) => lockedCourse && r.msbte_course === lockedCourse);
  }
  return rows;
}

async function issueLicensesForOrder(conn, { orderId, userId, studentCode, clearCart = true }) {
  const [items] = await conn.execute(
    `SELECT oi.material_id, m.license_days
     FROM order_items oi
     JOIN materials m ON m.id = oi.material_id
     WHERE oi.order_id = ?`,
    [orderId]
  );

  for (const item of items) {
    const licenseKey = `LIC-${studentCode}-${item.material_id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const licenseDays = Number(item.license_days || process.env.DEFAULT_LICENSE_DAYS || 365);

    await conn.execute(
      `INSERT INTO user_licenses (user_id, material_id, order_id, license_key, expires_at, is_revoked)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), 0)
       ON DUPLICATE KEY UPDATE
         order_id = VALUES(order_id),
         license_key = VALUES(license_key),
         expires_at = DATE_ADD(NOW(), INTERVAL ? DAY),
         is_revoked = 0`,
      [userId, item.material_id, orderId, licenseKey, licenseDays, licenseDays]
    );
  }

  if (clearCart) {
    await conn.execute('DELETE FROM cart_items WHERE user_id = ?', [userId]);
  }
  return items.length;
}

// Public payment config for frontend UI
router.get('/orders/payment-config', (_req, res) => {
  const enabled = isRazorpayActive();
  res.json({
    razorpayEnabled: enabled,
    keyId: enabled ? process.env.RAZORPAY_KEY_ID : null,
    currency: 'INR',
    mode: enabled
      ? String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_')
        ? 'live'
        : 'test'
      : 'locked_demo'
  });
});

router.get('/cart', authenticate, async (req, res) => {
  try {
    const items = await query(
      `SELECT ci.id AS cart_item_id, m.id AS material_id, m.title, m.slug, m.material_type,
              m.page_count, m.price_inr, m.license_days, m.cover_color, c.name AS category_name
       FROM cart_items ci
       JOIN materials m ON m.id = ci.material_id
       JOIN categories c ON c.id = m.category_id
       WHERE ci.user_id = ? AND m.is_active = 1
       ORDER BY ci.created_at DESC`,
      [req.user.id]
    );
    const total = items.reduce((sum, i) => sum + Number(i.price_inr), 0);
    res.json({ items, total });
  } catch (err) {
    console.error('Cart error:', err);
    res.status(500).json({ error: 'Failed to load cart.' });
  }
});

router.post('/cart', authenticate, async (req, res) => {
  try {
    if (!isPurchaseAllowedForUser(req.user)) {
      return res.status(403).json({
        error: 'Purchases are temporarily unavailable while payment gateway setup is being finalized.'
      });
    }
    const { materialId } = req.body;
    if (!materialId) return res.status(400).json({ error: 'materialId is required.' });

    const matRows = await query('SELECT id, msbte_course FROM materials WHERE id = ? AND is_active = 1 LIMIT 1', [materialId]);
    if (!matRows.length) return res.status(404).json({ error: 'Material not found.' });
    if (req.user.role !== 'admin') {
      const lockedCourse = extractCourseCode(req.user.course_track);
      if (!lockedCourse || matRows[0].msbte_course !== lockedCourse) {
        return res.status(403).json({
          code: 'COURSE_RESTRICTED',
          error: `This resource belongs to ${matRows[0].msbte_course} and cannot be added under your enrolled course (${lockedCourse || req.user.course_track}).`
        });
      }
    }

    const existingLicense = await query(
      'SELECT id FROM user_licenses WHERE user_id = ? AND material_id = ? AND is_revoked = 0 AND expires_at > NOW()',
      [req.user.id, materialId]
    );
    if (existingLicense.length) {
      return res.status(400).json({ error: 'You already have an active license for this resource in My Library.' });
    }

    await query(
      'INSERT IGNORE INTO cart_items (user_id, material_id) VALUES (?, ?)',
      [req.user.id, materialId]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Add to cart error:', err);
    res.status(500).json({ error: 'Failed to add to cart.' });
  }
});

router.delete('/cart/:materialId', authenticate, async (req, res) => {
  await query('DELETE FROM cart_items WHERE user_id = ? AND material_id = ?', [
    req.user.id,
    req.params.materialId
  ]);
  res.json({ ok: true });
});

// Step 1 of Razorpay Flow: Create local PENDING order + Razorpay Order
router.post('/orders/razorpay/create-order', authenticate, async (req, res) => {
  if (!isRazorpayActive()) {
    return res.status(400).json({ error: 'Razorpay is not enabled yet in server/.env.' });
  }
  const conn = await getConnection();
  try {
    const { directMaterialId = null } = req.body;
    const rzp = getRazorpayClient();

    await conn.beginTransaction();
    const itemsToBuy = await resolveCheckoutItems(conn, req.user, directMaterialId);
    if (!itemsToBuy.length) {
      await conn.rollback();
      return res.status(400).json({ error: 'No items found to checkout.' });
    }

    const totalAmount = itemsToBuy.reduce((sum, item) => sum + Number(item.price_inr), 0);
    const amountPaise = Math.round(totalAmount * 100);
    const orderNumber = `NISE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const [orderRes] = await conn.execute(
      `INSERT INTO orders (order_number, user_id, total_amount, payment_method, payment_method_detail, payment_status, order_status)
       VALUES (?, ?, ?, 'RAZORPAY', 'Pending Checkout', 'PENDING', 'CREATED')`,
      [orderNumber, req.user.id, totalAmount]
    );
    const orderId = orderRes.insertId;

    for (const item of itemsToBuy) {
      await conn.execute(
        'INSERT INTO order_items (order_id, material_id, price_inr) VALUES (?, ?, ?)',
        [orderId, item.id, item.price_inr]
      );
    }

    const rzpOrder = await rzp.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: orderNumber,
      notes: {
        orderId: String(orderId),
        orderNumber,
        userId: String(req.user.id),
        studentCode: req.user.student_code
      }
    });

    await conn.execute(
      `INSERT INTO payments (order_id, gateway, gateway_txn_id, amount, status, raw_payload)
       VALUES (?, 'RAZORPAY', ?, ?, 'INITIATED', ?)`,
      [orderId, rzpOrder.id, totalAmount, JSON.stringify({ rzpOrderId: rzpOrder.id })]
    );

    await conn.commit();

    res.status(201).json({
      orderId,
      orderNumber,
      rzpOrderId: rzpOrder.id,
      amountPaise,
      totalAmount,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
      prefill: {
        name: req.user.full_name,
        email: req.user.email,
        contact: req.user.mobile
      }
    });
  } catch (err) {
    await conn.rollback();
    console.error('Razorpay create-order error:', err);
    res.status(500).json({ error: err.error?.description || err.message || 'Failed to create Razorpay order.' });
  } finally {
    conn.release();
  }
});

// Step 2 of Razorpay Flow: Verify HMAC Signature & Unlock My Library
router.post('/orders/razorpay/verify', authenticate, async (req, res) => {
  if (!isRazorpayActive()) {
    return res.status(400).json({ error: 'Razorpay is not enabled yet.' });
  }
  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing Razorpay verification fields.' });
  }

  const expectedSig = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (!safeTimingEqualHex(expectedSig, String(razorpay_signature))) {
    return res.status(400).json({ error: 'Invalid payment signature. Verification failed.' });
  }

  // Fetch exact payment instrument (Card / UPI / NetBanking / Wallet) from Razorpay API
  let fetchedPayment = null;
  try {
    const rzp = getRazorpayClient();
    fetchedPayment = await rzp.payments.fetch(razorpay_payment_id);
  } catch {
    // Fallback to generic RAZORPAY if fetch call temporarily fails
  }
  const methodInfo = extractRazorpayMethodInfo(fetchedPayment);

  const conn = await getConnection();
  try {
    await conn.beginTransaction();

    const orders = await query('SELECT * FROM orders WHERE id = ? AND user_id = ? LIMIT 1', [orderId, req.user.id]);
    if (!orders.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'Order not found.' });
    }
    const order = orders[0];

    await conn.execute(
      "UPDATE orders SET payment_method = ?, payment_method_detail = ?, payment_status = 'PAID', order_status = 'COMPLETED' WHERE id = ?",
      [methodInfo.method, methodInfo.detail, order.id]
    );
    await conn.execute(
      `UPDATE payments
       SET gateway_txn_id = ?, status = 'VERIFIED', raw_payload = ?, verified_at = NOW()
       WHERE order_id = ? AND gateway = 'RAZORPAY'`,
      [
        razorpay_payment_id,
        JSON.stringify({ razorpay_order_id, razorpay_payment_id, ...methodInfo.summary }),
        order.id
      ]
    );

    const unlockedCount = await issueLicensesForOrder(conn, {
      orderId: order.id,
      userId: req.user.id,
      studentCode: req.user.student_code,
      clearCart: true
    });

    await conn.commit();

    res.json({
      order: {
        id: order.id,
        orderNumber: order.order_number,
        totalAmount: order.total_amount,
        paymentMethod: methodInfo.method,
        paymentMethodDetail: methodInfo.detail,
        paymentStatus: 'PAID',
        txnId: razorpay_payment_id,
        unlockedCount
      }
    });
  } catch (err) {
    await conn.rollback();
    console.error('Razorpay verify error:', err);
    res.status(500).json({ error: 'Payment verification failed.' });
  } finally {
    conn.release();
  }
});

// Razorpay Server-to-Server Webhook Handler (mounted with express.raw in index.js)
export async function razorpayWebhookHandler(req, res) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET not configured.' });
    }

    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    if (!safeTimingEqualHex(expected, String(signature || ''))) {
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const paymentEntity = event.payload?.payment?.entity;
      const rzpOrderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;
      const rzpPaymentId = paymentEntity?.id;
      const orderNumber = paymentEntity?.notes?.orderNumber || event.payload?.order?.entity?.receipt;

      if (orderNumber || rzpOrderId) {
        const orderRows = orderNumber
          ? await query('SELECT o.*, u.student_code FROM orders o JOIN users u ON u.id = o.user_id WHERE o.order_number = ? LIMIT 1', [orderNumber])
          : await query(
              `SELECT o.*, u.student_code FROM payments p
               JOIN orders o ON o.id = p.order_id
               JOIN users u ON u.id = o.user_id
               WHERE p.gateway_txn_id = ? LIMIT 1`,
              [rzpOrderId]
            );

        if (orderRows.length && orderRows[0].payment_status !== 'PAID') {
          const ord = orderRows[0];
          const methodInfo = extractRazorpayMethodInfo(paymentEntity);
          const conn = await getConnection();
          try {
            await conn.beginTransaction();
            await conn.execute(
              "UPDATE orders SET payment_method = ?, payment_method_detail = ?, payment_status = 'PAID', order_status = 'COMPLETED' WHERE id = ?",
              [methodInfo.method, methodInfo.detail, ord.id]
            );
            if (rzpPaymentId) {
              await conn.execute(
                "UPDATE payments SET gateway_txn_id = ?, status = 'VERIFIED', raw_payload = ?, verified_at = NOW() WHERE order_id = ?",
                [rzpPaymentId, JSON.stringify({ rzpOrderId, rzpPaymentId, ...methodInfo.summary }), ord.id]
              );
            } else {
              await conn.execute(
                "UPDATE payments SET status = 'VERIFIED', raw_payload = ?, verified_at = NOW() WHERE order_id = ?",
                [JSON.stringify({ rzpOrderId, ...methodInfo.summary }), ord.id]
              );
            }
            await issueLicensesForOrder(conn, {
              orderId: ord.id,
              userId: ord.user_id,
              studentCode: ord.student_code,
              clearCart: true
            });
            await conn.commit();
          } catch (e) {
            await conn.rollback();
            throw e;
          } finally {
            conn.release();
          }
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('Razorpay webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}

// Simulated Demo Checkout (only active for Admin while Razorpay is disabled)
router.post('/orders/checkout', authenticate, async (req, res) => {
  if (!isPurchaseAllowedForUser(req.user)) {
    return res.status(403).json({
      error: 'Purchases are temporarily unavailable while payment gateway setup is being finalized.'
    });
  }
  const conn = await getConnection();
  try {
    const { paymentMethod = 'UPI', directMaterialId = null } = req.body;
    const validMethods = ['UPI', 'CARD', 'NETBANKING', 'DEMO'];
    const method = validMethods.includes(paymentMethod) ? paymentMethod : 'UPI';

    await conn.beginTransaction();

    const itemsToBuy = await resolveCheckoutItems(conn, req.user, directMaterialId);
    if (!itemsToBuy.length) {
      await conn.rollback();
      return res.status(400).json({ error: 'No items found to checkout.' });
    }

    const totalAmount = itemsToBuy.reduce((sum, item) => sum + Number(item.price_inr), 0);
    const orderNumber = `NISE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const [orderRes] = await conn.execute(
      `INSERT INTO orders (order_number, user_id, total_amount, payment_method, payment_method_detail, payment_status, order_status)
       VALUES (?, ?, ?, ?, ?, 'PAID', 'COMPLETED')`,
      [orderNumber, req.user.id, totalAmount, method, `${method} (Demo Test)`]
    );
    const orderId = orderRes.insertId;

    const txnId = `SIM_${method}_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    await conn.execute(
      `INSERT INTO payments (order_id, gateway, gateway_txn_id, amount, status, raw_payload, verified_at)
       VALUES (?, 'SIMULATED_FREE_TEST', ?, ?, 'VERIFIED', ?, NOW())`,
      [orderId, txnId, totalAmount, JSON.stringify({ mode: 'test_checkout', method, verifiedBy: 'backend' })]
    );

    for (const item of itemsToBuy) {
      await conn.execute(
        'INSERT INTO order_items (order_id, material_id, price_inr) VALUES (?, ?, ?)',
        [orderId, item.id, item.price_inr]
      );
    }

    const unlockedCount = await issueLicensesForOrder(conn, {
      orderId,
      userId: req.user.id,
      studentCode: req.user.student_code,
      clearCart: !directMaterialId
    });

    await conn.commit();

    res.status(201).json({
      order: {
        id: orderId,
        orderNumber,
        totalAmount,
        paymentMethod: method,
        paymentStatus: 'PAID',
        txnId,
        unlockedCount
      }
    });
  } catch (err) {
    await conn.rollback();
    console.error('Checkout error:', err);
    res.status(500).json({ error: 'Checkout failed. Please try again.' });
  } finally {
    conn.release();
  }
});

router.get('/orders/my', authenticate, async (req, res) => {
  try {
    const orders = await query(
      `SELECT o.*, p.gateway_txn_id, p.verified_at
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.user_id = ?
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json({ orders });
  } catch (err) {
    console.error('My orders error:', err);
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

export default router;
