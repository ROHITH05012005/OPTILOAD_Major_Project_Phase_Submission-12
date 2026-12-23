import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { auth, db, doc, getDoc, onAuthStateChanged, signOut } from '../services/firebase';
import { ApiClient } from '../services/apiClient';
import { SINGLE_ADMIN_EMAIL } from '../services/rbacAuth';
import { StorageService } from '../services/storage';

interface AuthState {
  isLoggedIn: boolean;
  authLoading: boolean;
  userRole: string | null;
  username: string | null;
  customerId: string | null;
  driverId: string | null;
  userEmail: string | null;
}

interface AuthContextType extends AuthState {
  /** Call this to pop open the sign-in modal from anywhere in the app */
  showAuthModal: () => void;
  hideAuthModal: () => void;
  isAuthModalOpen: boolean;
  /** Call after a successful login to refresh verified state from Cloud Firestore */
  refreshAuth: () => void;
  logout: () => void;
}

const EMPTY_AUTH: AuthState = {
  isLoggedIn: false,
  authLoading: false,
  userRole: null,
  username: null,
  customerId: null,
  driverId: null,
  userEmail: null,
};

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>({
    ...EMPTY_AUTH,
    authLoading: true,
  });

  const hydrateUserFromFirestore = useCallback(async (fbUser: any) => {
    if (!fbUser) {
      setAuthState(EMPTY_AUTH);
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      const data = snap.exists() ? (snap.data() as any) : null;
      const emailLower = (fbUser.email || '').trim().toLowerCase();

      if (!data?.role) {
        // Fallback: check admin email or unverified user
        if (emailLower === SINGLE_ADMIN_EMAIL) {
          setAuthState({
            isLoggedIn: true,
            authLoading: false,
            userRole: 'admin',
            username: 'Operations Administrator',
            customerId: null,
            driverId: null,
            userEmail: fbUser.email || SINGLE_ADMIN_EMAIL,
          });
          void StorageService.hydrate();
          return;
        }
        setAuthState(EMPTY_AUTH);
        return;
      }

      const role = String(data.role).toLowerCase();
      if (role === 'admin' && emailLower !== SINGLE_ADMIN_EMAIL) {
        await signOut(auth).catch(() => {});
        setAuthState(EMPTY_AUTH);
        return;
      }

      setAuthState({
        isLoggedIn: true,
        authLoading: false,
        userRole: role,
        username: data.displayName || fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
        customerId: role === 'customer' ? fbUser.uid : null,
        driverId: role === 'driver' ? data.driverId || fbUser.uid : null,
        userEmail: fbUser.email || data.email || null,
      });
      void StorageService.hydrate();
    } catch {
      setAuthState(EMPTY_AUTH);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      void hydrateUserFromFirestore(fbUser);
    });
    return () => unsub();
  }, [hydrateUserFromFirestore]);

  const refreshAuth = useCallback(() => {
    void hydrateUserFromFirestore(auth.currentUser);
    setIsAuthModalOpen(false);
  }, [hydrateUserFromFirestore]);

  const logout = useCallback(() => {
    ApiClient.setToken(null);
    void signOut(auth).catch(() => {});
    setAuthState(EMPTY_AUTH);
  }, []);

  const showAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const hideAuthModal = useCallback(() => setIsAuthModalOpen(false), []);

  return (
    <AuthContext.Provider
      value={{
        ...authState,
        isAuthModalOpen,
        showAuthModal,
        hideAuthModal,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
};
