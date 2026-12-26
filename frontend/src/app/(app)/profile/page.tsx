"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Flame,
  GraduationCap,
  Loader2,
  Mail,
  Pencil,
  Save,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  Avatar3DFrame,
  PRESET_3D_AVATARS,
  getDefault3DAvatar,
} from "@/components/ui/Avatar3DFrame";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { User } from "@/types/api";

function resizeImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function ProfileContent() {
  const { user, refreshUser } = useAuth();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState(searchParams.get("edit") === "true");
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    college: "",
    graduation_year: "2026",
    target_role: "",
    experience_level: "fresher",
  });

  useEffect(() => {
    setEditing(searchParams.get("edit") === "true");
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      setForm({
        full_name: user.full_name || "",
        college: user.college || "",
        graduation_year: String(user.graduation_year || 2026),
        target_role: user.target_role || "Software Engineer",
        experience_level: user.experience_level || "fresher",
      });
    }
  }, [user]);

  if (!user) return null;

  const initials = user.full_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WebP, or GIF).");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("Please choose an image smaller than 6 MB.");
      return;
    }

    setAvatarBusy(true);
    setError("");
    setSavedMsg("");
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      await apiRequest<User>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: dataUrl }),
      });
      await refreshUser();
      setSavedMsg("Profile photo updated!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile photo.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    setError("");
    setSavedMsg("");
    try {
      await apiRequest<User>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: null }),
      });
      await refreshUser();
      setSavedMsg("Profile photo removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove photo.");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSavedMsg("");
    try {
      await apiRequest<User>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: form.full_name.trim(),
          college: form.college.trim() || null,
          graduation_year: Number(form.graduation_year) || 2026,
          target_role: form.target_role.trim() || "Software Engineer",
          experience_level: form.experience_level,
        }),
      });
      await refreshUser();
      setEditing(false);
      setSavedMsg("Profile updated successfully!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const activeAvatarSrc = user.avatar_url || getDefault3DAvatar(user.email || user.id);

  const handleSelect3DAvatar = async (src: string) => {
    setAvatarBusy(true);
    setError("");
    setSavedMsg("");
    try {
      await apiRequest<User>("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ avatar_url: src }),
      });
      await refreshUser();
      setSavedMsg("3D avatar updated!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update 3D avatar.");
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarSelected}
        className="hidden"
      />

      <div className="liquid-glass-strong flex flex-col justify-between gap-5 rounded-[26px] p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex items-center gap-5">
          <div className="group relative shrink-0">
            <Avatar3DFrame
              src={activeAvatarSrc}
              alt={user.full_name}
              sizeClass="h-24 w-24"
              roundedClass="rounded-[26px]"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarBusy}
              title="Upload custom photo"
              className="absolute -bottom-1.5 -right-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-md transition hover:scale-105 hover:bg-indigo-600 disabled:opacity-60"
            >
              {avatarBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {user.full_name}
            </h1>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-slate-600">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {user.email}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/80 px-2.5 py-0.5 text-amber-700">
                <Flame className="h-3 w-3" /> {user.current_streak}d streak (best {user.longest_streak}d)
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/80 px-2.5 py-0.5 text-indigo-700">
                <Zap className="h-3 w-3" /> {user.xp_points} XP
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={avatarBusy}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/75 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs backdrop-blur-md transition hover:bg-white disabled:opacity-60"
          >
            <Camera className="h-3.5 w-3.5 text-indigo-600" />
            Upload Photo
          </button>
          {user.avatar_url && (
            <button
              type="button"
              onClick={handleRemoveAvatar}
              disabled={avatarBusy}
              title="Reset to default 3D avatar"
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/80 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {!editing ? (
            <button
              type="button"
              onClick={() => {
                setSavedMsg("");
                setEditing(true);
              }}
              className="spring-press inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white/70 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-white"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* 3D Avatar Studio Picker */}
      <div className="liquid-glass rounded-[24px] p-5 sm:p-6">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              Choose Your 3D Avatar
            </h2>
            <p className="text-xs text-slate-500">
              Hover your avatar above for live 3D tilt &amp; gloss — or pick a studio preset below.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase text-indigo-700">
            Interactive 3D
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PRESET_3D_AVATARS.map((av) => {
            const selected = activeAvatarSrc === av.src;
            return (
              <button
                key={av.id}
                type="button"
                disabled={avatarBusy}
                onClick={() => handleSelect3DAvatar(av.src)}
                className={cn(
                  "spring-press flex flex-col items-center gap-2 rounded-2xl border p-3 transition disabled:opacity-60",
                  selected
                    ? "border-indigo-500 bg-indigo-50/80 shadow-sm ring-2 ring-indigo-500/30"
                    : "border-white/75 bg-white/60 hover:bg-white/90"
                )}
              >
                <Avatar3DFrame
                  src={av.src}
                  alt={av.label}
                  sizeClass="h-16 w-16"
                  roundedClass="rounded-[18px]"
                />
                <span
                  className={cn(
                    "text-xs font-bold",
                    selected ? "text-indigo-700" : "text-slate-700"
                  )}
                >
                  {selected ? `✓ ${av.label}` : av.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/85 px-4 py-3 text-sm font-semibold text-emerald-700 backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/85 px-4 py-3 text-sm text-rose-700 backdrop-blur-md">
          {error}
        </div>
      )}

      {editing ? (
        <form onSubmit={handleSave} className="liquid-glass rounded-[24px] p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900">Edit Account Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Target Role
              </label>
              <input
                type="text"
                value={form.target_role}
                onChange={(e) => setForm({ ...form, target_role: e.target.value })}
                placeholder="Full-Stack Software Engineer"
                className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                College / University
              </label>
              <input
                type="text"
                value={form.college}
                onChange={(e) => setForm({ ...form, college: e.target.value })}
                placeholder="VIT Vellore"
                className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Graduation Year
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2035}
                  value={form.graduation_year}
                  onChange={(e) => setForm({ ...form, graduation_year: e.target.value })}
                  className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Level
                </label>
                <select
                  value={form.experience_level}
                  onChange={(e) => setForm({ ...form, experience_level: e.target.value })}
                  className="w-full rounded-xl border border-white/70 bg-white/75 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                >
                  <option value="intern">Intern</option>
                  <option value="fresher">Fresher</option>
                  <option value="junior">Junior</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="spring-press inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { label: "Target Role", value: user.target_role || "Software Engineer", icon: Briefcase },
            { label: "College / University", value: user.college || "Not specified", icon: GraduationCap },
            { label: "Graduation Batch", value: user.graduation_year ? `Class of ${user.graduation_year}` : "—", icon: Calendar },
            { label: "Experience Level", value: user.experience_level, icon: Zap },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="liquid-glass rounded-[22px] p-5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Icon className="h-3.5 w-3.5 text-indigo-600" />
                  {item.label}
                </div>
                <p className="mt-2 text-base font-bold capitalize text-slate-900">
                  {item.value}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
