"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiRequest, getStoredToken, setStoredToken } from "@/lib/api";
import type { AuthTokenResponse, User } from "@/types/api";

interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
  role?: "student" | "organization";
  college?: string;
  graduation_year?: number;
  target_role?: string;
  org_name?: string;
  org_website?: string;
  org_location?: string;
  org_description?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, role?: "student" | "organization") => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>("/auth/me");
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(
    async (email: string, password: string, role?: "student" | "organization") => {
      const data = await apiRequest<AuthTokenResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, role }),
      });
      setStoredToken(data.access_token);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const register = useCallback(async (input: RegisterInput) => {
    const data = await apiRequest<AuthTokenResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setStoredToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
