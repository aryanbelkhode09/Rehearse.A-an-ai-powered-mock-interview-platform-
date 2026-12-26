"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Play,
  Target,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

interface YoutubeVideoRef {
  video_id?: string;
  title: string;
  channel: string;
  reason: string;
  url: string;
  embed_url?: string;
}

interface ModuleItem {
  id: string;
  title: string;
  description: string;
  weak_area_tag: string;
  module_type: string;
  estimated_min: number;
  xp_reward: number;
  is_personalized: boolean;
  steps: string[];
  youtube_videos?: YoutubeVideoRef[];
  status: string;
  score: number | null;
}

const TAG_FILTERS = ["All", "Clarity", "Communication", "Technical", "Confidence"];

export default function AdaptiveModulesPage() {
  const { refreshUser } = useAuth();
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeVideo, setActiveVideo] = useState<YoutubeVideoRef | null>(null);
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!activeVideo) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveVideo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [activeVideo]);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest<ModuleItem[]>("/modules");
      setModules(data);
      if (data[0] && !expandedId) setExpandedId(data[0].id);
    } finally {
      setLoading(false);
    }
  }, [expandedId]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async () => {
    setGenerating(true);
    setToast("");
    try {
      const created = await apiRequest<ModuleItem>("/modules/generate", {
        method: "POST",
      });
      setModules((prev) => [created, ...prev]);
      setExpandedId(created.id);
      setToast(`Generated personalized ${created.weak_area_tag} module: "${created.title}"!`);
    } finally {
      setGenerating(false);
    }
  };

  const handleComplete = async (mod: ModuleItem) => {
    setCompletingId(mod.id);
    setToast("");
    try {
      const res = await apiRequest<{ xp_earned: number; total_xp: number }>(
        `/modules/${mod.id}/complete`,
        { method: "POST", body: JSON.stringify({ score: 100 }) }
      );
      setModules((prev) =>
        prev.map((m) => (m.id === mod.id ? { ...m, status: "completed", score: 100 } : m))
      );
      await refreshUser();
      setToast(
        res.xp_earned > 0
          ? `Completed "${mod.title}"! +${res.xp_earned} XP added to your streak.`
          : `"${mod.title}" is already completed.`
      );
    } finally {
      setCompletingId(null);
    }
  };

  const visible =
    filter === "All"
      ? modules
      : modules.filter((m) => m.weak_area_tag.toLowerCase() === filter.toLowerCase());

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Adaptive Micro-Learning Modules
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Short, targeted drills generated automatically from your weak areas in past mock interviews.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs  hover:opacity-95 disabled:opacity-60"
        >
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />}
          Generate From Weak Areas
        </button>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {TAG_FILTERS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setFilter(tag)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-bold transition",
              filter === tag
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            )}
          >
            {tag}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm">Loading adaptive modules…</span>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((m) => {
            const expanded = expandedId === m.id;
            const done = m.status === "completed";
            return (
              <div
                key={m.id}
                className={cn(
                  "rounded-xl border bg-white p-5 shadow-sm transition",
                  done ? "border-emerald-200" : "border-slate-200 hover:border-slate-200"
                )}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                        {m.weak_area_tag}
                      </span>
                      {m.is_personalized && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          Personalized
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <Clock className="h-3 w-3" /> {m.estimated_min} min
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600">
                        <Zap className="h-3 w-3" /> +{m.xp_reward} XP
                      </span>
                      {(m.youtube_videos?.length || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                          <Play className="h-2.5 w-2.5 fill-current" />
                          {m.youtube_videos?.length} YouTube video{(m.youtube_videos?.length || 0) > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-base font-bold text-slate-900">{m.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.description}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : m.id)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      {expanded ? "Hide Drill" : "Open Drill"}
                    </button>
                    {done ? (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> Completed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleComplete(m)}
                        disabled={completingId === m.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {completingId === m.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        )}
                        Mark Complete
                      </button>
                    )}
                  </div>
                </div>

                {expanded && (m.steps?.length > 0 || (m.youtube_videos?.length || 0) > 0) && (
                  <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                    {m.steps?.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                          Guided Practice Checklist
                        </p>
                        {m.steps.map((step, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
                          >
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-indigo-700">
                              {i + 1}
                            </span>
                            {step}
                          </div>
                        ))}
                      </div>
                    )}

                    {(m.youtube_videos?.length || 0) > 0 && (
                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-600">
                          <Play className="h-3 w-3 fill-current" />
                          Recommended YouTube Videos ({m.weak_area_tag})
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {m.youtube_videos?.map((vid, i) => {
                            const playable = Boolean(vid.video_id);
                            const thumbUrl = vid.video_id
                              ? `https://i.ytimg.com/vi/${vid.video_id}/hqdefault.jpg`
                              : null;

                            return (
                              <div
                                key={i}
                                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-xs transition hover:border-rose-300 hover:shadow-md"
                              >
                                {playable && thumbUrl ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveVideo(vid)}
                                    className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left"
                                  >
                                    <img
                                      src={thumbUrl}
                                      alt={vid.title}
                                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/35">
                                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition group-hover:scale-110">
                                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                                      </span>
                                    </div>
                                  </button>
                                ) : (
                                  <div className="flex h-24 items-center justify-center bg-rose-50 text-rose-600">
                                    <Play className="h-7 w-7 fill-current" />
                                  </div>
                                )}

                                <div className="flex flex-1 flex-col justify-between p-3.5">
                                  <div>
                                    <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                                      {vid.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] font-semibold text-rose-700">
                                      {vid.channel}
                                    </p>
                                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                      {vid.reason}
                                    </p>
                                  </div>

                                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                                    {playable ? (
                                      <button
                                        type="button"
                                        onClick={() => setActiveVideo(vid)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-rose-700"
                                      >
                                        <Play className="h-3 w-3 fill-current" />
                                        Play Here
                                      </button>
                                    ) : null}
                                    <a
                                      href={vid.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-rose-600 hover:underline"
                                    >
                                      YouTube
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Embedded YouTube Player Modal (portaled to document.body to escape .liquid-pop transform/stacking context) */}
      {mounted &&
        activeVideo &&
        activeVideo.video_id &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeVideo.title}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/90 p-4"
            onClick={() => setActiveVideo(null)}
          >
            <div
              className="w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-950 px-5 py-3.5 text-white">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{activeVideo.title}</p>
                  <p className="truncate text-xs text-slate-400">{activeVideo.channel}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    Open on YouTube
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    aria-label="Close video player"
                    className="rounded-full p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div
                className="relative w-full bg-black"
                style={{ aspectRatio: "16 / 9" }}
              >
                <iframe
                  key={activeVideo.video_id}
                  src={`https://www.youtube.com/embed/${activeVideo.video_id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full border-0"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
