"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { UserDTO } from "@/lib/types";

interface AuthContextValue {
  user: UserDTO | null;
  unreadNotifications: number;
  loading: boolean;
  refresh: () => Promise<void>;
  setUnreadNotifications: (count: number) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  unreadNotifications: 0,
  loading: true,
  refresh: async () => {},
  setUnreadNotifications: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        setUnreadNotifications(Number(data.unreadNotifications) || 0);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setUnreadNotifications(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        unreadNotifications,
        loading,
        refresh,
        setUnreadNotifications,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
