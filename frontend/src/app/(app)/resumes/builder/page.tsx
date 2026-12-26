"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { JobDescription, ResumeRecord, StructuredResumeData } from "@/types/api";

export default function ResumeBuilderPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [jds, setJds] = useState<JobDescription[]>([]);
  const [title, setTitle] = useState("Placement SDE Resume");
  const [targetJdId, setTargetJdId] = useState("");
  const [skillsInput, setSkillsInput] = useState(
    "Python, TypeScript, React, Next.js, FastAPI, PostgreSQL, REST APIs, Git, Data Structures"
  );
  const [certsInput, setCertsInput] = useState("AWS Cloud Practitioner Essentials");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [data, setData] = useState<StructuredResumeData>({
    contact: {
      full_name: user?.full_name || "",
      email: user?.email || "",
      phone: "+91 98765 43210",
      location: "India",
      linkedin: "linkedin.com/in/your-profile",
      github: "github.com/your-username",
    },
    summary:
      "Final-year Computer Science student passionate about full-stack web engineering, clean API design, and scalable database systems.",
    education: [
      {
        degree: "B.Tech in Computer Science",
        institution: user?.college || "University Institute",
        year: String(user?.graduation_year || 2026),
        gpa: "8.7 CGPA",
      },
    ],
    experience: [
      {
        role: "Software Engineering Intern",
        company: "TechCorp",
        duration: "May 2025 – Jul 2025",
        bullets: [
          "Developed REST API endpoints in FastAPI serving 800+ daily requests with 99.8% uptime.",
          "Reduced database query latency by 30% through SQL indexing and caching.",
        ],
      },
    ],
    projects: [
      {
        name: "Smart Placement Prep App",
        tech_stack: "Next.js, TypeScript, FastAPI, PostgreSQL",
        description: "Full-stack mock interview platform with live scoring.",
        bullets: [
          "Built automated PDF scorecard reports reducing manual feedback time by 60%.",
        ],
      },
    ],
    skills: [],
    certifications: [],
  });

  useEffect(() => {
    apiRequest<JobDescription[]>("/jds").then(setJds).catch(() => {});
  }, []);

  const parsedSkills = skillsInput
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const parsedCerts = certsInput
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        title,
        target_jd_id: targetJdId || null,
        is_primary: true,
        structured_data: {
          ...data,
          skills: parsedSkills,
          certifications: parsedCerts,
        },
      };
      const created = await apiRequest<ResumeRecord>("/resumes/builder", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      router.push(`/resumes/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save resume.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/resumes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Resumes
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            ATS Resume Builder
          </h1>
          <p className="text-xs text-slate-500">
            Live single-column ATS preview with instant AI scoring and ReportLab PDF export.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs  hover:opacity-95 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save &amp; Analyze with AI
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Editor Column */}
        <form onSubmit={handleSave} className="space-y-5">
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Resume Setup</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Target JD</label>
                <select
                  value={targetJdId}
                  onChange={(e) => setTargetJdId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                >
                  <option value="">General Software Role</option>
                  {jds.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} {j.company ? `— ${j.company}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Contact */}
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Contact Details</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["full_name", "email", "phone", "location", "linkedin", "github"] as const).map(
                (field) => (
                  <input
                    key={field}
                    type="text"
                    placeholder={field.replace("_", " ").toUpperCase()}
                    value={data.contact[field]}
                    onChange={(e) =>
                      setData((prev) => ({
                        ...prev,
                        contact: { ...prev.contact, [field]: e.target.value },
                      }))
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  />
                )
              )}
            </div>
          </div>

          {/* Summary */}
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Professional Summary</h2>
            <textarea
              rows={3}
              value={data.summary}
              onChange={(e) => setData((prev) => ({ ...prev, summary: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {/* Experience */}
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Experience</h2>
              <button
                type="button"
                onClick={() =>
                  setData((prev) => ({
                    ...prev,
                    experience: [
                      ...prev.experience,
                      { role: "", company: "", duration: "", bullets: [""] },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            {data.experience.map((exp, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    placeholder="Role"
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, role: e.target.value };
                      setData({ ...data, experience: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Company"
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...data.experience];
                      next[idx] = { ...exp, company: e.target.value };
                      setData({ ...data, experience: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Duration"
                      value={exp.duration}
                      onChange={(e) => {
                        const next = [...data.experience];
                        next[idx] = { ...exp, duration: e.target.value };
                        setData({ ...data, experience: next });
                      }}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          experience: data.experience.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  placeholder="One bullet per line (quantify impact!)"
                  value={exp.bullets.join("\n")}
                  onChange={(e) => {
                    const next = [...data.experience];
                    next[idx] = { ...exp, bullets: e.target.value.split("\n") };
                    setData({ ...data, experience: next });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Projects */}
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Projects</h2>
              <button
                type="button"
                onClick={() =>
                  setData((prev) => ({
                    ...prev,
                    projects: [
                      ...prev.projects,
                      { name: "", tech_stack: "", description: "", bullets: [""] },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            {data.projects.map((proj, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    placeholder="Project Name"
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...data.projects];
                      next[idx] = { ...proj, name: e.target.value };
                      setData({ ...data, projects: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Tech Stack"
                      value={proj.tech_stack}
                      onChange={(e) => {
                        const next = [...data.projects];
                        next[idx] = { ...proj, tech_stack: e.target.value };
                        setData({ ...data, projects: next });
                      }}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          projects: data.projects.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  placeholder="Impact bullets (one per line)"
                  value={proj.bullets.join("\n")}
                  onChange={(e) => {
                    const next = [...data.projects];
                    next[idx] = { ...proj, bullets: e.target.value.split("\n") };
                    setData({ ...data, projects: next });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          {/* Skills & Certs */}
          <div className="liquid-glass spring-press rounded-[22px] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Skills &amp; Certifications</h2>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Skills (comma-separated)
              </label>
              <input
                type="text"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Certifications (comma-separated)
              </label>
              <input
                type="text"
                value={certsInput}
                onChange={(e) => setCertsInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>
          </div>
        </form>

        {/* Live ATS Preview */}
        <div className="xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-600">
                Live ATS Single-Column Preview
              </span>
              <span className="text-[10px] font-medium text-slate-400">Rehearse.A!</span>
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900">
              {data.contact.full_name || "Your Name"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {[
                data.contact.email,
                data.contact.phone,
                data.contact.location,
                data.contact.linkedin,
                data.contact.github,
              ]
                .filter(Boolean)
                .join(" • ")}
            </p>
            <div className="my-4 h-0.5 bg-indigo-600" />

            {data.summary && (
              <div className="mb-4">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Professional Summary
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{data.summary}</p>
              </div>
            )}

            {data.education.length > 0 && (
              <div className="mb-4">
                <h3 className="border-b border-slate-200 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Education
                </h3>
                {data.education.map((edu, i) => (
                  <div key={i} className="mt-1.5 flex justify-between text-xs">
                    <span className="font-semibold text-slate-900">
                      {edu.degree} — <span className="font-normal">{edu.institution}</span>
                    </span>
                    <span className="text-slate-500">
                      {edu.year} {edu.gpa ? `| ${edu.gpa}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {data.experience.length > 0 && (
              <div className="mb-4">
                <h3 className="border-b border-slate-200 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Experience
                </h3>
                {data.experience.map((exp, i) => (
                  <div key={i} className="mt-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        {exp.role} — {exp.company}
                      </span>
                      <span className="text-slate-500">{exp.duration}</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                      {exp.bullets.filter(Boolean).map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {data.projects.length > 0 && (
              <div className="mb-4">
                <h3 className="border-b border-slate-200 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Projects
                </h3>
                {data.projects.map((p, i) => (
                  <div key={i} className="mt-2">
                    <p className="text-xs font-bold text-slate-900">
                      {p.name}{" "}
                      <span className="font-normal text-slate-500">({p.tech_stack})</span>
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-slate-700">
                      {p.bullets.filter(Boolean).map((b, bi) => (
                        <li key={bi}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {parsedSkills.length > 0 && (
              <div className="mb-4">
                <h3 className="border-b border-slate-200 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Technical Skills
                </h3>
                <p className="mt-1 text-xs text-slate-700">{parsedSkills.join(", ")}</p>
              </div>
            )}

            {parsedCerts.length > 0 && (
              <div>
                <h3 className="border-b border-slate-200 pb-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Certifications
                </h3>
                <ul className="mt-1 list-disc pl-4 text-xs text-slate-700">
                  {parsedCerts.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
