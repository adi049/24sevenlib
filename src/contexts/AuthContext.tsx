import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import supabase from '../lib/supabase';
import { settingsService } from '../services/api';

export type ErpRole = 'admin' | 'manager' | 'staff' | 'member';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: ErpRole;
  phone?: string;
  branch_name?: string;
  is_active: boolean;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  role: ErpRole;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  profile: null,
  role: 'staff',
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

function inferFallbackProfile(currentUser: User): UserProfile {
  const email = (currentUser.email || '').toLowerCase();
  let role: ErpRole = 'staff';
  if (email === 'admin@24sevenlibrary.com') role = 'admin';
  else if (email === 'manager@24sevenlibrary.com') role = 'manager';
  else if (email === 'member@24sevenlibrary.com') role = 'member';

  return {
    id: currentUser.id,
    email: currentUser.email || '',
    full_name: currentUser.user_metadata?.full_name || email.split('@')[0] || 'User',
    role,
    branch_name: 'Main 24x7 Flagship Hub',
    is_active: true,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const lastSyncedUserId = useRef<string | null>(null);

  const syncUserProfile = useCallback(async (currentUser: User | null, force = false) => {
    if (!currentUser) {
      lastSyncedUserId.current = null;
      setProfile(null);
      return;
    }
    if (!force && lastSyncedUserId.current === currentUser.id) return;
    lastSyncedUserId.current = currentUser.id;

    try {
      const synced = await settingsService.syncProfile();
      setProfile(synced);
    } catch (err) {
      console.warn('API profile sync fallback:', err);
      try {
        const { data: directProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', currentUser.id)
          .maybeSingle();
        setProfile((directProfile as UserProfile) || inferFallbackProfile(currentUser));
      } catch {
        setProfile(inferFallbackProfile(currentUser));
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    // Safety guard: never leave UI stuck on loading spinner if storage/locks stall
    const safetyTimer = setTimeout(() => {
      if (mounted) setLoading(false);
    }, 3000);

    supabase.auth
      .getSession()
      .then(({ data: { session: s } }) => {
        if (!mounted) return;
        setSession(s);
        setUser(s?.user ?? null);
        setLoading(false);
        clearTimeout(safetyTimer);
        if (s?.user) {
          void syncUserProfile(s.user);
        }
      })
      .catch((err) => {
        console.error('getSession failed:', err);
        if (mounted) {
          setLoading(false);
          clearTimeout(safetyTimer);
        }
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!mounted) return;
      setSession(s);
      setUser(s?.user ?? null);
      setLoading(false);
      if (s?.user) {
        void syncUserProfile(s.user);
      } else {
        lastSyncedUserId.current = null;
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, [syncUserProfile]);

  const refreshProfile = async () => {
    await syncUserProfile(user, true);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    lastSyncedUserId.current = null;
    setProfile(null);
  };

  const role: ErpRole = profile?.role || (user ? inferFallbackProfile(user).role : 'staff');

  return (
    <AuthContext.Provider value={{ user, session, profile, role, loading, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
