import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase';
import { apiRequest, getSessionToken, setSessionToken } from '../lib/api';
import type { UserProfile } from '../shared/types';

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  geminiConfigured: boolean;
  loginWithGoogle: (portal?: 'student' | 'admin') => Promise<UserProfile>;
  loginWithCredentials: (input: {
    email: string;
    password: string;
    portal: 'student' | 'admin';
  }) => Promise<UserProfile>;
  registerStudent: (input: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    academicYear: string;
  }) => Promise<UserProfile>;
  claimFirstAdmin: (input: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<UserProfile>;
  refreshProfile: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [geminiConfigured, setGeminiConfigured] = useState(true);

  const fetchServerProfile = useCallback(async () => {
    const data = await apiRequest<{ profile: UserProfile; geminiConfigured: boolean }>('/api/auth/me');
    setProfile(data.profile);
    setGeminiConfigured(data.geminiConfigured);
    return data.profile;
  }, []);

  useEffect(() => {
    let active = true;

    const restoreLocalSession = async () => {
      if (!getSessionToken()) {
        return false;
      }
      try {
        await fetchServerProfile();
        return true;
      } catch {
        setSessionToken(null);
        if (active) setProfile(null);
        return false;
      }
    };

    const initPromise = restoreLocalSession().then((restored) => {
      if (active && restored) {
        setLoading(false);
      }
      return restored;
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      await initPromise;
      if (!active) return;

      // Preserve active email/password session instead of letting Firebase overwrite it
      if (getSessionToken()) {
        if (active) setLoading(false);
        return;
      }

      if (firebaseUser) {
        try {
          await fetchServerProfile();
        } catch {
          if (active) setProfile(null);
        }
      } else if (active) {
        setProfile(null);
      }

      if (active) setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fetchServerProfile]);

  const loginWithGoogle = async (portal: 'student' | 'admin' = 'student'): Promise<UserProfile> => {
    setSessionToken(null);
    await signInWithGoogle();
    const data = await apiRequest<{ profile: UserProfile; geminiConfigured: boolean }>('/api/auth/me');
    if (portal === 'admin' && data.profile.role !== 'admin') {
      await logOutFirebase().catch(() => {});
      throw new Error(
        'This Google account does not have administrator access. Please sign in on the Student Portal instead.',
      );
    }
    setProfile(data.profile);
    setGeminiConfigured(data.geminiConfigured);
    return data.profile;
  };

  const loginWithCredentials = async (input: {
    email: string;
    password: string;
    portal: 'student' | 'admin';
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile; geminiConfigured?: boolean }>(
      '/api/auth/login',
      {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify(input),
      },
    );
    await logOutFirebase().catch(() => {});
    setSessionToken(res.token);
    setProfile(res.profile);
    if (typeof res.geminiConfigured === 'boolean') {
      setGeminiConfigured(res.geminiConfigured);
    }
    return res.profile;
  };

  const registerStudent = async (input: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    academicYear: string;
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile; geminiConfigured?: boolean }>(
      '/api/auth/register',
      {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify(input),
      },
    );
    await logOutFirebase().catch(() => {});
    setSessionToken(res.token);
    setProfile(res.profile);
    if (typeof res.geminiConfigured === 'boolean') {
      setGeminiConfigured(res.geminiConfigured);
    }
    return res.profile;
  };

  const claimFirstAdmin = async (input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile; geminiConfigured?: boolean }>(
      '/api/auth/claim-admin',
      {
        method: 'POST',
        requireAuth: false,
        body: JSON.stringify(input),
      },
    );
    await logOutFirebase().catch(() => {});
    setSessionToken(res.token);
    setProfile(res.profile);
    if (typeof res.geminiConfigured === 'boolean') {
      setGeminiConfigured(res.geminiConfigured);
    }
    return res.profile;
  };

  const refreshProfile = async () => {
    await fetchServerProfile();
  };

  const updateProfile = async (patch: Partial<UserProfile>): Promise<UserProfile> => {
    const res = await apiRequest<{ profile: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setProfile(res.profile);
    return res.profile;
  };

  const logout = async () => {
    setSessionToken(null);
    setProfile(null);
    try {
      await logOutFirebase();
    } catch {
      // Ignore if not signed in with Firebase
    }
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        geminiConfigured,
        loginWithGoogle,
        loginWithCredentials,
        registerStudent,
        claimFirstAdmin,
        refreshProfile,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
