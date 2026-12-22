import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [backendMode, setBackendMode] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshUnread = useCallback(async () => {
    if (!getStoredToken()) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await api.getNotifications();
      setUnreadCount(data.unread_count || 0);
    } catch {
      // silent
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api.me();
      setUser(data.user);
      setBackendMode(data.backend_mode);
      refreshUnread();
    } catch {
      setStoredToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshUnread]);

  useEffect(() => {
    api.health()
      .then((h) => setBackendMode(h.backend_mode))
      .catch(() => {});
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const data = await api.login({ email, password });
    setStoredToken(data.token);
    setUser(data.user);
    refreshUnread();
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.register(payload);
    setStoredToken(data.token);
    setUser(data.user);
    refreshUnread();
    return data.user;
  };

  const logout = () => {
    setStoredToken('');
    setUser(null);
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        backendMode,
        unreadCount,
        setUnreadCount,
        refreshUnread,
        refreshUser,
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
