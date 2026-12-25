import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Trash2, ShieldCheck, CheckCircle2, CreditCard, Smartphone, Landmark, ArrowRight, Lock } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CartCheckoutPage({ mode = 'cart' }) {
  const { user, refreshCart } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const directId = searchParams.get('direct');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentConfig, setPaymentConfig] = useState({ razorpayEnabled: false, mode: 'locked_demo' });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState(null);

  const canPurchase = Boolean(
    paymentConfig.razorpayEnabled || (user && user.role === 'admin')
  );

  useEffect(() => {
    apiRequest('/orders/payment-config')
      .then((cfg) => setPaymentConfig(cfg))
      .catch(() => {});
  }, []);

  async function loadItems() {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (mode === 'checkout' && directId) {
        const all = await apiRequest('/catalog/materials');
        const found = (all.materials || []).find((m) => String(m.id) === String(directId));
        if (found) {
          setItems([{ ...found, material_id: found.id }]);
          setTotal(Number(found.price_inr));
        }
      } else {
        const data = await apiRequest('/cart');
        setItems(data.items || []);
        setTotal(Number(data.total || 0));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, [user, mode, directId]);

  async function removeFromCart(materialId) {
    await apiRequest(`/cart/${materialId}`, { method: 'DELETE' });
    await refreshCart();
    await loadItems();
  }

  async function handleRazorpayCheckout() {
    setSubmitting(true);
    setError('');
    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded) {
        throw new Error('Unable to load Razorpay Checkout script. Check your internet connection.');
      }

      const orderPayload = await apiRequest('/orders/razorpay/create-order', {
        method: 'POST',
        body: JSON.stringify({
          directMaterialId: mode === 'checkout' && directId ? Number(directId) : null
        })
      });

      const options = {
        key: orderPayload.keyId,
        amount: orderPayload.amountPaise,
        currency: orderPayload.currency,
        name: 'NISE Digital Knowledge Platform',
        description: `Order ${orderPayload.orderNumber}`,
        order_id: orderPayload.rzpOrderId,
        prefill: orderPayload.prefill,
        theme: { color: '#4D0AA4' },
        handler: async (rzpResponse) => {
          try {
            const verifyRes = await apiRequest('/orders/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                orderId: orderPayload.orderId,
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature
              })
            });
            await refreshCart();
            setOrderSuccess(verifyRes.order);
          } catch (vErr) {
            setError(vErr.message);
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => setSubmitting(false)
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setError(resp.error?.description || 'Payment failed or cancelled.');
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  async function handleCheckout(e) {
    e.preventDefault();
    if (paymentConfig.razorpayEnabled) {
      return handleRazorpayCheckout();
    }
    setSubmitting(true);
    setError('');
    try {
      const data = await apiRequest('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod,
          directMaterialId: mode === 'checkout' && directId ? Number(directId) : null
        })
      });
      await refreshCart();
      setOrderSuccess(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="container" style={{ padding: '48px 20px', maxWidth: 560 }}>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px' }}>Login Required</h2>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 20 }}>
            Please sign in with your NISE student account to view your cart and unlock materials in My Library.
          </p>
          <Link to={`/login?redirect=${mode === 'checkout' ? '/checkout' : '/cart'}`} className="btn btn-primary">
            Login to Continue
          </Link>
        </div>
      </div>
    );
  }

  if (orderSuccess) {
    return (
      <div className="container" style={{ padding: '48px 20px', maxWidth: 580 }}>
        <div className="card" style={{ padding: 36, textAlign: 'center', borderTop: '5px solid var(--nise-green)' }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#DCFCE7', color: '#16A34A', display: 'grid', placeItems: 'center', margin: '0 auto 16px' }}>
            <CheckCircle2 size={36} />
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: 26 }}>Payment Successful!</h1>
          <p style={{ color: 'var(--nise-muted)', margin: '0 0 22px' }}>
            Backend verification passed. {orderSuccess.unlockedCount} DRM-protected resource(s) have been unlocked in your library.
          </p>

          <div style={{ background: '#F8FAFC', borderRadius: 12, padding: 16, textAlign: 'left', fontSize: 13.5, marginBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>Order Number</span><strong>{orderSuccess.orderNumber}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>Transaction ID</span><strong>{orderSuccess.txnId}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>Payment Method</span><strong>{orderSuccess.paymentMethodDetail || orderSuccess.paymentMethod}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Amount Paid</span><strong style={{ color: 'var(--nise-purple)' }}>₹{Number(orderSuccess.totalAmount).toFixed(0)}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/library" className="btn btn-primary">
              Go to My Library <ArrowRight size={16} />
            </Link>
            <Link to="/catalog" className="btn btn-outline">
              Browse More Materials
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 32 }}>
      <h1 style={{ margin: '0 0 20px', fontSize: 28, fontWeight: 800 }}>
        {mode === 'checkout' ? 'Secure Checkout' : 'Your Cart'}
      </h1>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>Loading...</div>
      ) : items.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center' }}>
          <h3 style={{ margin: '0 0 8px' }}>Your cart is empty</h3>
          <p style={{ color: 'var(--nise-muted)', marginBottom: 20 }}>Explore MSBTE & Industry safety resources to add to your library.</p>
          <Link to="/catalog" className="btn btn-primary">Explore Catalog</Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 24, alignItems: 'start' }}>
          <div className="card" style={{ padding: 22 }}>
            <h3 style={{ margin: '0 0 16px' }}>Selected Materials ({items.length})</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {items.map((item) => (
                <div
                  key={item.material_id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    paddingBottom: 14,
                    borderBottom: '1px solid var(--nise-border)'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{item.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--nise-muted)' }}>
                      {item.material_type} • {item.page_count} pages • {item.license_days} days license
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <strong style={{ color: 'var(--nise-purple)', fontSize: 16 }}>
                      ₹{Number(item.price_inr).toFixed(0)}
                    </strong>
                    {mode === 'cart' && (
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.material_id)}
                        className="btn btn-ghost btn-sm"
                        title="Remove"
                      >
                        <Trash2 size={15} color="#DC2626" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleCheckout} className="card" style={{ padding: 24 }}>
            <h3 style={{ margin: '0 0 6px' }}>
              {paymentConfig.razorpayEnabled ? 'Payment Summary' : 'Choose Payment Method'}
            </h3>
            <p style={{ fontSize: 12.5, color: 'var(--nise-muted)', margin: '0 0 16px' }}>
              {paymentConfig.razorpayEnabled
                ? `Instant unlock in My Library (${paymentConfig.mode === 'live' ? 'Live' : 'Test Mode'}) — supports UPI, GPay, PhonePe, Cards & NetBanking.`
                : 'Payment gateway setup is currently pending.'}
            </p>

            {!paymentConfig.razorpayEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                {[
                  { id: 'UPI', label: 'UPI (GPay / PhonePe / BHIM)', Icon: Smartphone },
                  { id: 'CARD', label: 'Credit / Debit Card', Icon: CreditCard },
                  { id: 'NETBANKING', label: 'Net Banking', Icon: Landmark }
                ].map(({ id, label, Icon }) => (
                  <label
                    key={id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '12px 14px',
                      borderRadius: 10,
                      border: paymentMethod === id ? '2px solid var(--nise-purple)' : '1.5px solid var(--nise-border)',
                      background: paymentMethod === id ? 'var(--nise-purple-soft)' : '#fff',
                      cursor: 'pointer',
                      fontWeight: 600,
                      fontSize: 14
                    }}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === id}
                      onChange={() => setPaymentMethod(id)}
                    />
                    <Icon size={17} color="#4D0AA4" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 800, padding: '14px 0', borderTop: '1px solid var(--nise-border)', marginBottom: 14 }}>
              <span>Total Payable</span>
              <span style={{ color: 'var(--nise-purple)' }}>₹{total.toFixed(0)}</span>
            </div>

            {!canPurchase && (
              <div className="alert alert-warning" style={{ fontSize: 13 }}>
                <Lock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                Checkout is temporarily unavailable while payment gateway configuration is being updated.
              </div>
            )}

            {mode === 'cart' ? (
              <button
                type="button"
                disabled={!canPurchase}
                onClick={() => navigate('/checkout')}
                className="btn btn-orange"
                style={{ width: '100%' }}
              >
                {canPurchase ? 'Proceed to Checkout' : 'Checkout Locked'}
              </button>
            ) : (
              <button type="submit" disabled={submitting || !canPurchase} className="btn btn-orange" style={{ width: '100%' }}>
                {canPurchase ? <ShieldCheck size={17} /> : <Lock size={17} />}
                {!canPurchase
                  ? 'Purchase Locked'
                  : submitting
                    ? 'Processing Payment...'
                    : `Pay ₹${total.toFixed(0)}`}
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
