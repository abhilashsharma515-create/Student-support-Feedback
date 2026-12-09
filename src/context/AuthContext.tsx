import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase';
import { apiRequest, setMemorySessionToken } from '../lib/api';
import type { UserProfile } from '../shared/types';

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  geminiConfigured: boolean;
  loginWithGoogle: () => Promise<UserProfile>;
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
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (firebaseUser) {
        try {
          setMemorySessionToken(null);
          await fetchServerProfile();
        } catch {
          if (active) setProfile(null);
        }
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fetchServerProfile]);

  const loginWithGoogle = async (): Promise<UserProfile> => {
    setMemorySessionToken(null);
    await signInWithGoogle();
    return fetchServerProfile();
  };

  const loginWithCredentials = async (input: {
    email: string;
    password: string;
    portal: 'student' | 'admin';
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile }>('/api/auth/login', {
      method: 'POST',
      requireAuth: false,
      body: JSON.stringify(input),
    });
    setMemorySessionToken(res.token);
    setProfile(res.profile);
    return res.profile;
  };

  const registerStudent = async (input: {
    fullName: string;
    email: string;
    password: string;
    department: string;
    academicYear: string;
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile }>('/api/auth/register', {
      method: 'POST',
      requireAuth: false,
      body: JSON.stringify(input),
    });
    setMemorySessionToken(res.token);
    setProfile(res.profile);
    return res.profile;
  };

  const claimFirstAdmin = async (input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<UserProfile> => {
    const res = await apiRequest<{ token: string; profile: UserProfile }>('/api/auth/claim-admin', {
      method: 'POST',
      requireAuth: false,
      body: JSON.stringify(input),
    });
    setMemorySessionToken(res.token);
    setProfile(res.profile);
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
    setMemorySessionToken(null);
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
