import { useEffect, useMemo, useState } from 'react';
import { AuthContext } from './auth-context';
import api, { AUTH_TOKEN_KEY } from '../services/api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(window.localStorage.getItem(AUTH_TOKEN_KEY)));

  useEffect(() => {
    let active = true;
    const token = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
      return () => {
        active = false;
      };
    }

    api
      .get('/api/v1/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function login(identifier, password) {
    const { data } = await api.post('/api/v1/auth/login', { identifier, password });
    window.localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    setUser(data.user);
    return data.user;
  }

  async function registerFarmer(details) {
    const { data } = await api.post('/api/v1/auth/register', details);
    window.localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    try {
      await api.post('/api/v1/auth/logout');
    } finally {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      setUser(null);
    }
  }

  const value = useMemo(
    () => ({ user, loading, login, registerFarmer, logout }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
