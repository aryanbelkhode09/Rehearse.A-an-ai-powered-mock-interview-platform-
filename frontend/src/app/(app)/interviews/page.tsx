"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Briefcase,
  Camera,
  CheckCircle2,
  Code2,
  Flame,
  HeartHandshake,
  Loader2,
  Maximize2,
  Mic,
  Monitor,
  Play,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Avatar3DFrame, getInterviewer3DAvatar } from "@/components/ui/Avatar3DFrame";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type {
  InterviewerPersona,
  JobDescription,
  LiveInterviewSession,
  RecentSessionItem,
  ResumeRecord,
} from "@/types/api";

const FALLBACK_PERSONAS: InterviewerPersona[] = [
  {
    id: "friendly_hr",
    name: "The Friendly HR",
    agent_name: "Maya",
    tagline: "Supportive, encouraging and constructive.",
    tone: "warm",
    accent: "from-emerald-500 to-teal-500",
    badge: "Supportive",
    sample_style: "Gentle follow-ups that build confidence.",
  },
  {
    id: "strict_recruiter",
    name: "The Strict Recruiter",
    agent_name: "Vikram",
    tagline: "Challenges vague answers and expects specifics.",
    tone: "direct",
    accent: "from-rose-500 to-orange-500",
    badge: "Brutally Honest",
    sample_style: "Pushes for exact metrics and proof.",
  },
  {
    id: "senior_executive",
    name: "The Senior Executive",
    agent_name: "Arthur",
    tagline: "Tests business thinking and decision-making.",
    tone: "strategic",
    accent: "from-slate-700 to-indigo-700",
    badge: "Strategic",
    sample_style: "Focuses on ROI, trade-offs & scale.",
  },
  {
    id: "startup_founder",
    name: "The Startup Founder",
    agent_name: "Arjun",
    tagline: "Tests creativity, adaptability and entrepreneurial thinking.",
    tone: "fast",
    accent: "from-violet-600 to-cyan-500",
    badge: "High Ownership",
    sample_style: "Rewards speed and scrappy ownership.",
  },
];

function getPersonaIcon(id: string) {
  switch (id) {
    case "strict_recruiter":
      return Flame;
    case "senior_executive":
      return Briefcase;
    case "startup_founder":
      return Rocket;
    default:
      return HeartHandshake;
  }
}

function InterviewsSetupContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [jds, setJds] = useState<JobDescription[]>([]);
  const [personas, setPersonas] = useState<InterviewerPersona[]>(FALLBACK_PERSONAS);
  const [recentSessions, setRecentSessions] = useState<RecentSessionItem[]>([]);
  const [roleTitle, setRoleTitle] = useState(
    searchParams.get("role") || user?.target_role || "Full-Stack Software Engineer"
  );
  const [selectedMode, setSelectedMode] = useState(
    searchParams.get("mode") || "friendly_hr"
  );
  const [resumeId, setResumeId] = useState("");
  const [jdId, setJdId] = useState("");

  const [camOk, setCamOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [screenOk, setScreenOk] = useState(false);
  const [fullOk, setFullOk] = useState(false);
  const [checking, setChecking] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest<ResumeRecord[]>("/resumes").catch(() => []),
      apiRequest<JobDescription[]>("/jds").catch(() => []),
      apiRequest<{ personas: InterviewerPersona[] }>("/interviews/personas").catch(() => ({
        personas: FALLBACK_PERSONAS,
      })),
      apiRequest<RecentSessionItem[]>("/interviews/sessions").catch(() => []),
    ]).then(([r, j, p, sessions]) => {
      setResumes(r);
      setJds(j);
      if (p.personas?.length) setPersonas(p.personas);
      setRecentSessions(sessions);
      if (r[0]) setResumeId(r[0].id);
      if (j[0]) setJdId(j[0].id);
    });
  }, []);

  const checkCamMic = async () => {
    setChecking(true);
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCamOk(stream.getVideoTracks().length > 0);
      setMicOk(stream.getAudioTracks().length > 0);
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setError("Could not access webcam or microphone. Allow permissions in your browser settings (or continue in text/demo mode inside the room).");
    } finally {
      setChecking(false);
    }
  };

  const checkScreenShare = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      setScreenOk(true);
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setError("Screen sharing permission was cancelled or unavailable.");
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setFullOk(true);
      } else {
        await document.exitFullscreen();
        setFullOk(false);
      }
    } catch {
      // ignore
    }
  };

  const handleLaunch = async () => {
    if (!roleTitle.trim()) return;
    setStarting(true);
    setError("");
    try {
      // Request fullscreen directly inside the user click gesture so the room starts locked
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      const session = await apiRequest<LiveInterviewSession>("/interviews/sessions", {
        method: "POST",
        body: JSON.stringify({
          role_title: roleTitle.trim(),
          interviewer_mode: selectedMode,
          resume_id: resumeId || null,
          jd_id: jdId || null,
        }),
      });
      router.push(`/interviews/${session.id}/room`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start interview session.");
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50/90 px-3 py-1 text-xs font-bold text-indigo-700">
          3-Round Proctored AI Voice Engine
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          Launch Your Mock Interview
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose one of 4 AI interviewer personalities, verify hardware readiness, and start your live Rehearse.A! session.
        </p>
      </div>

      {/* 4 AI Interviewer Personas */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            Choose Your AI Interviewer
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Changes tone, follow-ups &amp; feedback style
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {personas.map((p) => {
            const Icon = getPersonaIcon(p.id);
            const active = selectedMode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedMode(p.id)}
                className={cn(
                  "liquid-glass spring-press flex flex-col items-start rounded-[22px] p-5 text-left transition",
                  active
                    ? "bg-white/95 ring-2 ring-indigo-600"
                    : "hover:bg-white/85"
                )}
              >
                <div className="flex w-full items-center justify-between">
                  <Avatar3DFrame
                    src={getInterviewer3DAvatar(p.id)}
                    alt={p.agent_name}
                    sizeClass="h-14 w-14"
                    roundedClass="rounded-[16px]"
                  />
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase",
                      active
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600"
                    )}
                  >
                    {active ? "Selected" : p.badge}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-slate-900">
                  {p.name}
                </h3>
                <p className="text-[11px] font-semibold text-indigo-600">
                  AI Interviewer · {p.agent_name}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {p.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3-Round Overview */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            num: 1,
            title: "Technical Round",
            desc: "Voice-to-voice architecture questions + blank Monaco Live Coding editor (no auto code).",
            icon: Code2,
            accent: "from-cyan-500 to-blue-500",
          },
          {
            num: 2,
            title: "HR Round",
            desc: "Behavioural questions, STAR stories, teamwork, and culture fit.",
            icon: Users,
            accent: "from-indigo-500 to-violet-500",
          },
          {
            num: 3,
            title: "Managerial Round",
            desc: "Production outages, trade-offs, system design, and career goals.",
            icon: ShieldAlert,
            accent: "from-emerald-500 to-teal-500",
          },
        ].map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.num} className="liquid-glass rounded-[22px] p-5">
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${r.accent} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                  Round {r.num}
                </span>
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">{r.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{r.desc}</p>
            </div>
          );
        })}
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-800 backdrop-blur-md">
          {error}
        </div>
      )}

      {/* Setup + Pre-flight */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="liquid-glass space-y-4 rounded-[24px] p-6">
          <h2 className="text-base font-bold text-slate-900">1. Session Configuration</h2>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
              Target Role Title
            </label>
            <input
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="Full-Stack Software Engineer"
              className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
              Attach Resume (for tailored questions)
            </label>
            <select
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="">No resume attached</option>
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} (ATS {r.ats_score ?? "—"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-slate-600">
              Target Job Description
            </label>
            <select
              value={jdId}
              onChange={(e) => setJdId(e.target.value)}
              className="w-full rounded-xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="">General Fresher Role</option>
              {jds.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} {j.company ? `— ${j.company}` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="liquid-glass flex flex-col justify-between space-y-4 rounded-[24px] p-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. Proctoring &amp; Hardware Pre-Flight
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Proctoring monitors tab switches, window blur, fullscreen exit, missing face, and screen share.
            </p>

            <div className="mt-4 space-y-2.5">
              {[
                { label: "Webcam Access", ok: camOk, icon: Camera, action: checkCamMic, btn: "Test Cam & Mic" },
                { label: "Microphone Access (Voice STT)", ok: micOk, icon: Mic, action: checkCamMic, btn: checking ? "Checking…" : "Allow Mic" },
                { label: "Screen Share Ready", ok: screenOk, icon: Monitor, action: checkScreenShare, btn: "Verify Share" },
                { label: "Fullscreen Mode", ok: fullOk, icon: Maximize2, action: toggleFullscreen, btn: "Enter Fullscreen" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs",
                      item.ok
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-800"
                        : "border-white/70 bg-white/60 text-slate-700"
                    )}
                  >
                    <span className="inline-flex items-center gap-2 font-semibold">
                      {item.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Icon className="h-4 w-4 text-slate-400" />
                      )}
                      {item.label}
                    </span>
                    {!item.ok ? (
                      <button
                        type="button"
                        onClick={item.action}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 shadow-xs ring-1 ring-slate-200 hover:bg-indigo-50"
                      >
                        {item.btn}
                      </button>
                    ) : (
                      <span className="font-bold text-emerald-700">Ready</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLaunch}
            disabled={starting || !roleTitle.trim()}
            className="liquid-sheen spring-press flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 disabled:opacity-60"
          >
            {starting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Launch with {personas.find((p) => p.id === selectedMode)?.agent_name || "AI"} (
            {personas.find((p) => p.id === selectedMode)?.name || "Interviewer"})
          </button>
        </div>
      </div>

      {/* Past Recorded Interviews & Replay */}
      {recentSessions.length > 0 && (
        <section className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recorded Interviews &amp; Replay
              </h2>
              <p className="text-xs text-slate-500">
                Replay any completed session side-by-side with its AI scorecard, transcripts, and soft-skill breakdown.
              </p>
            </div>
            <Link
              href="/reports"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700"
            >
              View All Scorecards →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {recentSessions.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="liquid-glass flex flex-col justify-between rounded-[22px] p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {new Date(s.created_at).toLocaleDateString()}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                        s.overall_score !== null
                          ? getScoreBadgeClasses(s.overall_score)
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      )}
                    >
                      {s.overall_score ?? "—"} / 100
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{s.role_title}</h3>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Integrity {s.integrity_score}%
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-200/70 pt-3">
                  <Link
                    href={`/reports/${s.id}?replay=1#replay`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Replay Interview
                  </Link>
                  <Link
                    href={`/reports/${s.id}`}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                  >
                    Scorecard
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function InterviewsSetupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <InterviewsSetupContent />
    </Suspense>
  );
}
