"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  Camera,
  CheckCircle2,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { Avatar3DFrame } from "@/components/ui/Avatar3DFrame";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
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

function OrgProfileContent() {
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
    org_name: "",
    org_location: "",
    org_website: "",
    org_description: "",
  });

  useEffect(() => {
    setEditing(searchParams.get("edit") === "true");
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      setForm({
        full_name: user.full_name || "",
        org_name: user.org_name || user.full_name || "",
        org_location: user.org_location || "",
        org_website: user.org_website || "",
        org_description: user.org_description || "",
      });
    }
  }, [user]);

  if (!user) return null;

  const displayOrg = user.org_name || user.full_name;
  const initials = displayOrg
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
      setSavedMsg("Organization logo updated!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update logo.");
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
      setSavedMsg("Organization logo removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove logo.");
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
          full_name: form.full_name,
          org_name: form.org_name,
          org_location: form.org_location,
          org_website: form.org_website,
          org_description: form.org_description,
        }),
      });
      await refreshUser();
      setSavedMsg("Organization profile saved!");
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header Card with Logo Upload */}
      <div className="liquid-glass-strong flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6">
        <div className="flex items-center gap-4">
          <div className="relative">
            {user.avatar_url ? (
              <Avatar3DFrame
                src={user.avatar_url}
                alt={displayOrg}
                sizeClass="h-24 w-24"
                roundedClass="rounded-[24px]"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-[24px] bg-gradient-to-br from-cyan-600 to-indigo-600 text-2xl font-extrabold text-white shadow-md">
                {initials}
              </div>
            )}
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
              title="Upload organization logo"
              className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-white bg-slate-900 text-white shadow-md hover:bg-indigo-600 disabled:opacity-60"
            >
              {avatarBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarSelected}
              className="hidden"
            />
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {displayOrg}
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Mail className="h-3.5 w-3.5" />
              {user.email}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-[11px] font-bold text-cyan-800">
                <Building2 className="h-3 w-3" />
                Organization Account
              </span>
              {user.avatar_url && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove Logo
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditing((e) => !e);
            setSavedMsg("");
            setError("");
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          {editing ? "Cancel" : "Edit Profile"}
        </button>
      </div>

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          {savedMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {editing ? (
        <form onSubmit={handleSave} className="liquid-glass rounded-[26px] p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Edit Organization Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Organization Name
              </label>
              <input
                type="text"
                required
                value={form.org_name}
                onChange={(e) => setForm({ ...form, org_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Recruiter Contact Name
              </label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Location
              </label>
              <input
                type="text"
                value={form.org_location}
                onChange={(e) => setForm({ ...form, org_location: e.target.value })}
                placeholder="Bengaluru, India"
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Website
              </label>
              <input
                type="url"
                value={form.org_website}
                onChange={(e) => setForm({ ...form, org_website: e.target.value })}
                placeholder="https://company.com"
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              About Organization
            </label>
            <textarea
              rows={3}
              value={form.org_description}
              onChange={(e) => setForm({ ...form, org_description: e.target.value })}
              placeholder="Tell students about your engineering culture and hiring mission…"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-2.5 text-xs font-bold text-white shadow-md disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Changes
            </button>
          </div>
        </form>
      ) : (
        <div className="liquid-glass rounded-[26px] p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Organization Overview</h2>
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-2xl bg-white/70 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Recruiter</p>
              <p className="mt-1 font-bold text-slate-900">{user.full_name}</p>
            </div>
            <div className="rounded-2xl bg-white/70 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Location</p>
              <p className="mt-1 inline-flex items-center gap-1.5 font-bold text-slate-900">
                <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                {user.org_location || "Not set"}
              </p>
            </div>
            <div className="rounded-2xl bg-white/70 p-4 sm:col-span-2">
              <p className="text-xs font-semibold uppercase text-slate-400">Website</p>
              {user.org_website ? (
                <a
                  href={user.org_website}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  {user.org_website}
                </a>
              ) : (
                <p className="mt-1 font-medium text-slate-500">Not set</p>
              )}
            </div>
            <div className="rounded-2xl bg-white/70 p-4 sm:col-span-2">
              <p className="text-xs font-semibold uppercase text-slate-400">About</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {user.org_description || "Click Edit Profile to add a description about your organization."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrgProfilePage() {
  return (
    <Suspense>
      <OrgProfileContent />
    </Suspense>
  );
}
