import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BookOpen, Menu, ShoppingCart, ShieldCheck, User, LogOut, X, LayoutDashboard, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { user, cartCount, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    navigate('/');
  }

  return (
    <div className="nise-header-wrap no-print-drm">
      <div className="nise-top-stripe" />
      <header className="nise-header">
        <div className="container nise-header-inner">
          {/* Logo always redirects to React Platform Home */}
          <Link to="/" className="nise-brand" onClick={() => setMobileOpen(false)}>
            <div className="nise-brand-logo">
              <img
                src="/nise-logo.png"
                alt="NISE - National Institute of Skill Education"
                style={{ height: 46, width: 'auto', display: 'block', objectFit: 'contain' }}
              />
              <span
                className="nise-brand-sub hide-mobile"
                style={{
                  borderLeft: '1.5px solid #CBD5E1',
                  paddingLeft: 10,
                  lineHeight: 1.2
                }}
              >
                Digital Knowledge
                <br />
                Platform
              </span>
            </div>
          </Link>

          <nav className="nise-nav">
            <NavLink to="/" end className={({ isActive }) => `nise-nav-link ${isActive ? 'active' : ''}`}>
              Home
            </NavLink>
            <NavLink to="/catalog" className={({ isActive }) => `nise-nav-link ${isActive ? 'active' : ''}`}>
              Resources
            </NavLink>
            <NavLink to="/library" className={({ isActive }) => `nise-nav-link ${isActive ? 'active' : ''}`}>
              My Library
            </NavLink>
            <NavLink to="/mock-test" className={({ isActive }) => `nise-nav-link ${isActive ? 'active' : ''}`}>
              Mock Test
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={({ isActive }) => `nise-nav-link ${isActive ? 'active' : ''}`}>
                Admin Panel
              </NavLink>
            )}
          </nav>

          <div className="nise-header-actions">
            <Link to="/cart" className="btn btn-ghost btn-sm" title="Shopping Cart">
              <ShoppingCart size={16} />
              <span className="hide-mobile">Cart</span>
              {cartCount > 0 && <span className="badge badge-orange">{cartCount}</span>}
            </Link>

            {user ? (
              <>
                <Link
                  to={user.role === 'admin' ? '/admin' : '/library'}
                  className="btn btn-outline btn-sm hide-mobile"
                  title={`${user.full_name} (${user.student_code})`}
                >
                  {user.role === 'admin' ? <LayoutDashboard size={15} /> : <User size={15} />}
                  <span>{user.full_name.split(' ')[0]}</span>
                </Link>
                <button type="button" onClick={handleLogout} className="btn btn-ghost btn-sm hide-mobile" title="Logout">
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm hide-mobile">
                  Login
                </Link>
                <Link to="/register" className="btn btn-orange btn-sm hide-mobile">
                  Register
                </Link>
              </>
            )}

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div
            className="container"
            style={{
              paddingBottom: 16,
              borderTop: '1px solid var(--nise-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 12
            }}
          >
            <Link to="/" onClick={() => setMobileOpen(false)} className="nise-nav-link">
              Home
            </Link>
            <Link to="/catalog" onClick={() => setMobileOpen(false)} className="nise-nav-link">
              Resources & 16 Categories
            </Link>
            <Link to="/library" onClick={() => setMobileOpen(false)} className="nise-nav-link">
              <BookOpen size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
              My Library (Protected Reader)
            </Link>
            <Link to="/mock-test" onClick={() => setMobileOpen(false)} className="nise-nav-link">
              <ClipboardCheck size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
              MCQ Mock Test Portal
            </Link>
            {user?.role === 'admin' && (
              <Link to="/admin" onClick={() => setMobileOpen(false)} className="nise-nav-link">
                <ShieldCheck size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
                Admin Dashboard
              </Link>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              {user ? (
                <button type="button" onClick={handleLogout} className="btn btn-outline btn-sm" style={{ flex: 1 }}>
                  Logout ({user.full_name.split(' ')[0]})
                </button>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn btn-outline btn-sm" style={{ flex: 1 }}>
                    Login
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="btn btn-orange btn-sm" style={{ flex: 1 }}>
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>
    </div>
  );
}
