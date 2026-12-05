import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { authApi, refreshCsrfToken, type User } from '../lib/api';
import {
  enterDemoNamespace,
  isClientDemoMode,
  isDemoShowcaseUserEmail,
  type DemoRoleKey,
} from '../lib/demo-mode';
import { clearOfflineUser, getOfflineUser, saveOfflineUser } from '../lib/offline-quiz';
import { queryClient } from '../lib/queryClient';

type UserRole = 'admin' | 'teacher' | 'student' | 'parent';

interface AuthContextType {
  role: UserRole;
  isAuthenticated: boolean;
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  demoLogin: (roleKey: DemoRoleKey) => Promise<User | null>;
  register: (name: string, email: string, password: string) => Promise<boolean | 'pending'>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [, setLocation] = useLocation();

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
    setIsAuthenticated(true);
    saveOfflineUser(updatedUser);
  };

  // Check if user is already logged in on mount.
  // We also pre-fetch the CSRF token here to warm up the session before
  // the user interacts with any form. This eliminates the "first login fails"
  // race condition where the session store hasn't been fully initialised yet.
  useEffect(() => {
    const checkAuth = async () => {
      // AWAIT the CSRF token fetch before anything else.
      // This ensures the SQLite session store finishes its first write
      // before the loading spinner disappears and the user can click "Login".
      // Without this await, a race condition occurs: the CSRF fetch and the
      // login request both try to write to sessions.db simultaneously, causing
      // SQLite to return SQLITE_BUSY and the login to fail with a 500 error
      // on the first attempt only.
      await refreshCsrfToken().catch(() => { /* server unreachable — will fail gracefully on submit */ });

      try {
        const { user } = await authApi.getCurrentUser();
        setUser(user);
        setIsAuthenticated(true);
        saveOfflineUser(user);
      } catch (error) {
        const cachedUser = typeof navigator !== 'undefined' && !navigator.onLine
          ? getOfflineUser()
          : null;
        setUser(cachedUser);
        setIsAuthenticated(Boolean(cachedUser));
      } finally {
        setLoading(false);
      }
    };

    void checkAuth();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const { user } = await authApi.login(email, password);
      await refreshCsrfToken().catch(() => { /* refreshed on the next mutation */ });
      queryClient.clear();
      setUser(user);
      setIsAuthenticated(true);
      saveOfflineUser(user);
      // Yönlendirme auth.tsx'de yapılıyor, burada yapma
      return true;
    } catch (error) {
      console.error('Login failed:', error);
      return false;
    }
  };

  const demoLogin = async (roleKey: DemoRoleKey): Promise<User | null> => {
    try {
      const { user } = await authApi.demoLogin(roleKey);
      await refreshCsrfToken().catch(() => { /* refreshed on the next mutation */ });
      queryClient.clear();
      setUser(user);
      setIsAuthenticated(true);
      saveOfflineUser(user);
      return user;
    } catch (error) {
      console.error('Demo login failed:', error);
      return null;
    }
  };

  const register = async (name: string, email: string, password: string): Promise<boolean | 'pending'> => {
    try {
      const { user, pending } = await authApi.register(name, email, password);
      // Onaylı kayıt modunda hesap yönetici onayına kadar pasiftir; oturum açılmaz.
      if (pending || !user) return 'pending';
      await refreshCsrfToken().catch(() => { /* refreshed on the next mutation */ });
      queryClient.clear();
      setUser(user);
      setIsAuthenticated(true);
      saveOfflineUser(user);
      return true;
    } catch (error: any) {
      console.error('Registration failed:', error);
      return false;
    }
  };

  const logout = async () => {
    const stayInDemo =
      isClientDemoMode() ||
      Boolean(user && (user.isDemoUser || isDemoShowcaseUserEmail(user.email)));
    try {
      await authApi.logout();
    } catch (error) {
      console.error('Logout failed:', error);
    } finally {
      setUser(null);
      setIsAuthenticated(false);
      queryClient.clear();
      clearOfflineUser();
      if (stayInDemo) {
        enterDemoNamespace('/');
      } else {
        // Ana sayfaya yönlendir (misafir kullanıcı home page'ini görecek)
        setLocation('/');
      }
    }
  };

  return (
    <AuthContext.Provider value={{ 
      role: user?.role || 'student',
      user, 
      isAuthenticated,
      loading,
      login,
      demoLogin,
      register,
      logout,
      updateUser
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
