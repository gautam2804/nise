import { createContext, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  getDeviceFingerprint,
  getDeviceHardwareSig,
  getDeviceLabel,
  getDeviceType,
  getStoredToken,
  setStoredToken
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cartCount, setCartCount] = useState(0);
  const [deviceNotice, setDeviceNotice] = useState(null);

  async function refreshCart() {
    const tok = getStoredToken();
    if (!tok) {
      setCartCount(0);
      return;
    }
    try {
      const data = await apiRequest('/cart');
      setCartCount(data.items?.length || 0);
    } catch {
      setCartCount(0);
    }
  }

  async function loadMe() {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      await refreshCart();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMe();
  }, []);

  async function login({ identifier, password, captchaToken, captchaInput, requireCaptcha = false }) {
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password,
          captchaToken,
          captchaInput,
          requireCaptcha,
          deviceFingerprint: getDeviceFingerprint(),
          deviceHardwareSig: getDeviceHardwareSig(),
          deviceLabel: getDeviceLabel(),
          deviceType: getDeviceType()
        })
      });
      setStoredToken(data.token);
      setUser(data.user);
      setDeviceNotice(data.deviceStatus || null);
      await refreshCart();
      return data.user;
    } catch (err) {
      const isServerUnreachable = !err.status || err.status >= 502;
      if (isServerUnreachable) {
        throw new Error('Unable to reach NISE server. Please try again in a moment.');
      }
      throw err;
    }
  }

  async function register(payload) {
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        deviceFingerprint: getDeviceFingerprint(),
        deviceHardwareSig: getDeviceHardwareSig(),
        deviceLabel: getDeviceLabel(),
        deviceType: getDeviceType()
      })
    });
    setStoredToken(data.token);
    setUser(data.user);
    setDeviceNotice(data.deviceStatus || null);
    await refreshCart();
    return data.user;
  }

  async function logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setDeviceNotice(null);
    setCartCount(0);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        cartCount,
        deviceNotice,
        setDeviceNotice,
        setCartCount,
        refreshCart,
        login,
        register,
        logout,
        reloadUser: loadMe
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
