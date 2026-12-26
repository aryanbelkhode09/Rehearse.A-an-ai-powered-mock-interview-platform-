"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, GraduationCap, Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

type LoginRole = "student" | "organization";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [role, setRole] = useState<LoginRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleRoleChange = (nextRole: LoginRole) => {
    setRole(nextRole);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password, role);
      router.push(user.role === "organization" ? "/org/dashboard" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    const demoEmail = role === "organization" ? "hr@acme-tech.dev" : "demo@rehearse.a!";
    setEmail(demoEmail);
    setPassword("demo@123");
    setSubmitting(true);
    try {
      const user = await login(demoEmail, "demo@123", role);
      router.push(user.role === "organization" ? "/org/dashboard" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12 text-slate-900">
      <div className="macos-wallpaper-dark">
        <div className="macos-orb macos-orb-1" />
        <div className="macos-orb macos-orb-2" />
        <div className="macos-orb macos-orb-3" />
      </div>

      <div className="liquid-pop relative z-10 w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <BrandLogo dark />
          </Link>
        </div>

        <div className="liquid-glass-strong rounded-[28px] p-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {role === "student"
              ? "Continue your placement streak on Rehearse.A!"
              : "Manage vacancies and review matched student resumes."}
          </p>

          {/* Role Switcher: Student vs Organization */}
          <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => handleRoleChange("student")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                role === "student"
                  ? "bg-white text-indigo-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <GraduationCap className="h-4 w-4" />
              Student
            </button>
            <button
              type="button"
              onClick={() => handleRoleChange("organization")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition",
                role === "organization"
                  ? "bg-white text-cyan-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Building2 className="h-4 w-4" />
              Organization
            </button>
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={submitting}
            className={cn(
              "mt-4 flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60",
              role === "student"
                ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                : "border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100"
            )}
          >
            {role === "student"
              ? "Quick Enter Demo Student (Aarav Sharma)"
              : "Quick Enter Demo Organization (Acme Tech Labs)"}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or sign in as {role}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                {role === "organization" ? "Work Email" : "Email"}
              </label>
              <input
                type="text"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={role === "organization" ? "hr@acme-tech.dev" : "demo@rehearse.a!"}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Sign in as {role === "student" ? "Student" : "Organization"}{" "}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            New to Rehearse.A!?{" "}
            <Link
              href={`/register?role=${role}`}
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Create {role === "organization" ? "organization" : "free student"} account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
