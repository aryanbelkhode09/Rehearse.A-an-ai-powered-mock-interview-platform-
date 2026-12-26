"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Loader2,
  Map as MapIcon,
  Mic2,
  Trash2,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

interface RoadmapTask {
  id: string;
  title: string;
  kind: string;
  xp: number;
}

interface RoadmapStage {
  id: string;
  stage_number: number;
  level: string;
  title: string;
  weeks: string;
  goal: string;
  recommended_persona: string;
  tasks: RoadmapTask[];
  mock_cta: {
    label: string;
    role_title: string;
    interviewer_mode: string;
  };
}

interface RoadmapRecord {
  id: string;
  dream_role: string;
  current_level: string;
  duration_weeks: number;
  stages: RoadmapStage[];
  completed_task_ids: string[];
  completed_count: number;
  total_tasks: number;
  progress_pct: number;
}

export default function DreamJobRoadmapPage() {
  const { user, refreshUser } = useAuth();
  const [presets, setPresets] = useState<string[]>([]);
  const [roadmaps, setRoadmaps] = useState<RoadmapRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dreamRole, setDreamRole] = useState(
    user?.target_role || "Full-Stack Software Engineer"
  );
  const [customMode, setCustomMode] = useState(false);
  const [currentLevel, setCurrentLevel] = useState("beginner");
  const [durationWeeks, setDurationWeeks] = useState(8);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        preset_roles: string[];
        roadmaps: RoadmapRecord[];
      }>("/roadmap");
      setPresets(res.preset_roles);
      setRoadmaps(res.roadmaps);
      if (res.roadmaps[0]) setActiveId((prev) => prev || res.roadmaps[0].id);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (user?.target_role) {
      setDreamRole(user.target_role);
    }
  }, [user?.target_role]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dreamRole.trim()) return;
    setGenerating(true);
    try {
      const created = await apiRequest<RoadmapRecord>("/roadmap/generate", {
        method: "POST",
        body: JSON.stringify({
          dream_role: dreamRole.trim(),
          current_level: currentLevel,
          duration_weeks: durationWeeks,
        }),
      });
      setRoadmaps((prev) => [created, ...prev]);
      setActiveId(created.id);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (roadmapId: string, taskId: string) => {
    const updated = await apiRequest<RoadmapRecord>(
      `/roadmap/${roadmapId}/toggle-task`,
      {
        method: "PATCH",
        body: JSON.stringify({ task_id: taskId }),
      }
    );
    setRoadmaps((prev) => prev.map((r) => (r.id === roadmapId ? updated : r)));
    await refreshUser();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/roadmap/${id}`, { method: "DELETE" });
    setRoadmaps((prev) => {
      const next = prev.filter((r) => r.id !== id);
      if (activeId === id) setActiveId(next[0]?.id || null);
      return next;
    });
  };

  const activeRoadmap = roadmaps.find((r) => r.id === activeId) || roadmaps[0] || null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Builder Card */}
      <section className="liquid-glass-strong rounded-[26px] p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          <MapIcon className="h-3.5 w-3.5" />
          AI Career Path Generator
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Dream Job Roadmap (Basic → Advanced)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose a course or career track from the dropdown and get a step-by-step path — foundations, guided labs, portfolio projects, DSA, and embedded mock interviews with the right AI persona.
        </p>

        <form onSubmit={handleGenerate} className="mt-5 grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Select Course / Career Track
            </label>
            <select
              value={customMode ? "__custom__" : presets.includes(dreamRole) ? dreamRole : "__custom__"}
              onChange={(e) => {
                const val = e.target.value;
                if (val === "__custom__") {
                  setCustomMode(true);
                } else {
                  setCustomMode(false);
                  setDreamRole(val);
                }
              }}
              className="w-full rounded-xl border border-white/80 bg-white/85 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
            >
              {presets.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
              <option value="__custom__">Custom Course / Role…</option>
            </select>
            {(customMode || (dreamRole && !presets.includes(dreamRole) && presets.length > 0)) && (
              <input
                type="text"
                required
                value={dreamRole}
                onChange={(e) => setDreamRole(e.target.value)}
                placeholder="Type your custom course or target role…"
                className="mt-2 w-full rounded-xl border border-white/80 bg-white/85 px-3.5 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Current Level
            </label>
            <select
              value={currentLevel}
              onChange={(e) => setCurrentLevel(e.target.value)}
              className="w-full rounded-xl border border-white/80 bg-white/80 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
              Timeline
            </label>
            <select
              value={durationWeeks}
              onChange={(e) => setDurationWeeks(Number(e.target.value))}
              className="w-full rounded-xl border border-white/80 bg-white/80 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value={4}>4 Weeks (Sprint)</option>
              <option value={8}>8 Weeks (Balanced)</option>
              <option value={12}>12 Weeks (Deep Mastery)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4">
            <div className="flex flex-wrap gap-1.5">
              {presets.slice(0, 6).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setCustomMode(false);
                    setDreamRole(p);
                  }}
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold transition",
                    !customMode && dreamRole === p
                      ? "bg-indigo-600 text-white"
                      : "border border-white/80 bg-white/70 text-slate-600 hover:bg-white"
                  )}
                >
                  {p}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={generating}
              className="liquid-sheen spring-press inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/20 disabled:opacity-60"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapIcon className="h-4 w-4" />}
              Generate Roadmap
            </button>
          </div>
        </form>
      </section>

      {/* Saved Roadmap Tabs */}
      {roadmaps.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {roadmaps.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveId(r.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-bold transition",
                activeRoadmap?.id === r.id
                  ? "bg-slate-900 text-white"
                  : "liquid-glass text-slate-700 hover:bg-white"
              )}
            >
              {r.dream_role} ({r.progress_pct}%)
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex h-44 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : !activeRoadmap ? (
        <div className="liquid-glass rounded-[24px] py-14 text-center text-sm text-slate-500">
          Pick a dream job above and click <span className="font-bold text-indigo-600">Generate Roadmap</span> to build your personalized plan.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Roadmap Progress */}
          <div className="liquid-glass rounded-[22px] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {activeRoadmap.dream_role}
                </h2>
                <p className="text-xs capitalize text-slate-500">
                  {activeRoadmap.current_level} · {activeRoadmap.duration_weeks}-week plan ·{" "}
                  {activeRoadmap.completed_count}/{activeRoadmap.total_tasks} milestones completed
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-lg font-extrabold text-indigo-700">
                  {activeRoadmap.progress_pct}%
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(activeRoadmap.id)}
                  title="Delete roadmap"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-cyan-500 transition-all"
                style={{ width: `${activeRoadmap.progress_pct}%` }}
              />
            </div>
          </div>

          {/* 4 Stages Timeline */}
          <div className="grid gap-5 md:grid-cols-2">
            {activeRoadmap.stages.map((stage) => (
              <div key={stage.id} className="liquid-glass flex flex-col justify-between rounded-[24px] p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                      {stage.level}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {stage.weeks}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-extrabold text-slate-900">
                    {stage.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{stage.goal}</p>

                  <div className="mt-4 space-y-2">
                    {stage.tasks.map((task) => {
                      const done = activeRoadmap.completed_task_ids.includes(task.id);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleToggleTask(activeRoadmap.id, task.id)}
                          className={cn(
                            "flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition",
                            done
                              ? "border-emerald-200 bg-emerald-50/75 text-emerald-800 line-through"
                              : "border-white/80 bg-white/65 text-slate-700 hover:bg-white"
                          )}
                        >
                          {done ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span className="flex-1 font-medium">{task.title}</span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-amber-600 no-underline">
                            <Zap className="h-3 w-3" />+{task.xp}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Embedded Mock Interview CTA pre-filled with Dream Role + Persona */}
                <Link
                  href={`/interviews?role=${encodeURIComponent(stage.mock_cta.role_title)}&mode=${encodeURIComponent(stage.mock_cta.interviewer_mode)}`}
                  className="liquid-sheen spring-press mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm"
                >
                  <Mic2 className="h-3.5 w-3.5" />
                  {stage.mock_cta.label}
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
