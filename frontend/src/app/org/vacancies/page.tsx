"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Briefcase,
  ExternalLink,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { OrgVacancy } from "@/types/api";

function OrgVacanciesContent() {
  const searchParams = useSearchParams();
  const [vacancies, setVacancies] = useState<OrgVacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(searchParams.get("new") === "true");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    title: "",
    location: "Bengaluru, India",
    work_mode: "hybrid",
    job_type: "full_time",
    skills: "Python, React, SQL, FastAPI",
    apply_url: "",
    description: "",
  });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ vacancies: OrgVacancy[] }>("/org/vacancies");
      setVacancies(res.vacancies);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchParams.get("new") === "true") setShowForm(true);
  }, [searchParams]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const skillsList = form.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await apiRequest<OrgVacancy>("/org/vacancies", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          location: form.location,
          work_mode: form.work_mode,
          job_type: form.job_type,
          required_skills: skillsList,
          apply_url: form.apply_url.trim() || undefined,
          description: form.description,
        }),
      });
      setVacancies((prev) => [created, ...prev]);
      setForm({
        title: "",
        location: "Bengaluru, India",
        work_mode: "hybrid",
        job_type: "full_time",
        skills: "",
        apply_url: "",
        description: "",
      });
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post vacancy.");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (vacancy: OrgVacancy) => {
    const nextStatus = vacancy.status === "open" ? "closed" : "open";
    const updated = await apiRequest<OrgVacancy>(`/org/vacancies/${vacancy.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    setVacancies((prev) => prev.map((v) => (v.id === vacancy.id ? updated : v)));
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/org/vacancies/${id}`, { method: "DELETE" });
    setVacancies((prev) => prev.filter((v) => v.id !== id));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Posted Vacancies
          </h1>
          <p className="text-sm text-slate-600">
            Open vacancies appear live inside students&apos; Rehearse.A! Career Hub.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="spring-press inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Close Form" : "Post New Vacancy"}
        </button>
      </div>

      {/* Post Vacancy Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="liquid-glass-strong space-y-4 rounded-[26px] p-6"
        >
          <h2 className="text-base font-bold text-slate-900">Publish a New Vacancy</h2>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Role Title *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Software Engineer Intern"
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Location
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Bengaluru, India"
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Job Type
              </label>
              <select
                value={form.job_type}
                onChange={(e) => setForm({ ...form, job_type: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              >
                <option value="full_time">Full-Time</option>
                <option value="internship">Internship</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Work Mode
              </label>
              <select
                value={form.work_mode}
                onChange={(e) => setForm({ ...form, work_mode: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              >
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
                <option value="onsite">On-site</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Required Skills (comma-separated)
            </label>
            <input
              type="text"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="Python, React, TypeScript, SQL, Docker"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Company Portal / Apply URL (Optional)
            </label>
            <input
              type="url"
              value={form.apply_url}
              onChange={(e) => setForm({ ...form, apply_url: e.target.value })}
              placeholder="https://jobs.lever.co/your-company/role-id"
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Leave blank to use this role&apos;s built-in Rehearse.A! Application Portal, or paste your exact external ATS/careers page URL.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Role Description
            </label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the team, responsibilities, and what great candidates bring..."
              className="w-full rounded-xl border border-slate-200 bg-white/85 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Publish Vacancy
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex h-60 items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm">Loading vacancies…</span>
        </div>
      ) : vacancies.length === 0 ? (
        <div className="liquid-glass rounded-[24px] p-12 text-center">
          <Briefcase className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-800">No vacancies posted yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Click &quot;Post New Vacancy&quot; to publish your first role to students.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {vacancies.map((v) => (
            <div key={v.id} className="liquid-glass flex flex-col justify-between rounded-[24px] p-6">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{v.title}</h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {v.location}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold capitalize">
                        {v.work_mode}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                        {v.job_type === "internship" ? "Internship" : "Full-Time"}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleStatus(v)}
                    className={cn(
                      "rounded-full px-3 py-1 text-[11px] font-bold uppercase transition",
                      v.status === "open"
                        ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                        : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                    )}
                  >
                    {v.status}
                  </button>
                </div>

                {v.description && (
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {v.description}
                  </p>
                )}

                {v.required_skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {v.required_skills.map((sk) => (
                      <span
                        key={sk}
                        className="rounded-lg border border-slate-200/80 bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-200/70 pt-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/org/applicants?job_id=${v.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
                  >
                    <Users className="h-3.5 w-3.5" />
                    {v.applicants_count} Applicant{v.applicants_count === 1 ? "" : "s"}
                    {v.avg_match_score > 0 ? ` · Avg ${v.avg_match_score}/100` : ""}
                  </Link>
                  {v.apply_url && (
                    <a
                      href={v.apply_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 hover:text-cyan-800"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Portal Link
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(v.id)}
                  title="Delete vacancy"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrgVacanciesPage() {
  return (
    <Suspense>
      <OrgVacanciesContent />
    </Suspense>
  );
}
