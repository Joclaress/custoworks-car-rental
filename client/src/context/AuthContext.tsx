import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '../types';
import { api } from '../lib/api';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, phone: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCurrentUser = async () => {
    try {
      if (api.getToken()) {
        const res = await api.get<{ user: User }>('/auth/me');
        setUser(res.user);
      } else {
        // Try refresh cookie or stored refresh token
        const storedRefresh = api.getRefreshToken();
        const res = await api.post<{ user: User; accessToken: string; refreshToken?: string }>(
          '/auth/refresh',
          storedRefresh ? { refreshToken: storedRefresh } : {}
        );
        api.setToken(res.accessToken);
        if (res.refreshToken) api.setRefreshToken(res.refreshToken);
        setUser(res.user);
      }
    } catch {
      api.setToken(null);
      api.setRefreshToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post<{ user: User; accessToken: string; refreshToken?: string }>('/auth/login', {
      email,
      password,
    });
    api.setToken(res.accessToken);
    if (res.refreshToken) api.setRefreshToken(res.refreshToken);
    setUser(res.user);
    return res.user;
  };

  const register = async (fullName: string, email: string, phone: string, password: string) => {
    const res = await api.post<{ user: User; accessToken: string; refreshToken?: string }>('/auth/register', {
      fullName,
      email,
      phone,
      password,
    });
    api.setToken(res.accessToken);
    if (res.refreshToken) api.setRefreshToken(res.refreshToken);
    setUser(res.user);
  };

  const logout = async () => {
    try {
      const storedRefresh = api.getRefreshToken();
      await api.post('/auth/logout', storedRefresh ? { refreshToken: storedRefresh } : {});
    } catch {
      /* ignore */
    } finally {
      api.setToken(null);
      api.setRefreshToken(null);
      setUser(null);
    }
  };

  const updateUser = (updated: User) => {
    setUser(updated);
  };

  const refreshUser = async () => {
    await fetchCurrentUser();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

