"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bug,
  Clock,
  Code2,
  Loader2,
  MessageSquare,
  Mic,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";

interface ArenaChallengeItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  difficulty: string;
  prompt_text: string;
  time_limit_sec: number;
  xp_reward: number;
  attempts_count: number;
  best_score: number | null;
}

const CATEGORIES = [
  { id: "all", label: "All Challenges", icon: Swords },
  { id: "timed_coding", label: "Timed Coding", icon: Code2 },
  { id: "debugging", label: "Debugging Games", icon: Bug },
  { id: "extempore", label: "Extempore Prompts", icon: Mic },
  { id: "filler_elimination", label: "Filler Elimination", icon: MessageSquare },
];

export default function ArenaHubPage() {
  const [challenges, setChallenges] = useState<ArenaChallengeItem[]>([]);
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = category === "all" ? "" : `?category=${category}`;
    apiRequest<ArenaChallengeItem[]>(`/arena/challenges${qs}`)
      .then(setChallenges)
      .finally(() => setLoading(false));
  }, [category]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="rounded-xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-amber-300">
          <Trophy className="h-3.5 w-3.5" />
          Gamified Practice Arena
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Rehearse.A! Arena Hub
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
          Sharpen placement speed with timed coding drills, bug-hunting games, extempore prompts, and zero-filler speaking sprints.
        </p>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                active
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {cat.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center gap-2 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span className="text-sm">Loading Arena challenges…</span>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {challenges.map((c) => {
            const isCoding = c.category === "timed_coding" || c.category === "debugging";
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between liquid-glass spring-press rounded-[22px] p-5 transition hover:border-slate-200 hover:shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
                        isCoding
                          ? "bg-slate-100 text-slate-700"
                          : "bg-slate-100 text-slate-700"
                      )}
                    >
                      {c.category.replace("_", " ")}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold capitalize text-slate-600">
                      {c.difficulty}
                    </span>
                  </div>

                  <h2 className="mt-3 text-base font-bold text-slate-900">{c.title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-3">
                    {c.prompt_text}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.round(c.time_limit_sec / 60 * 10) / 10}m
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                      <Zap className="h-3.5 w-3.5" />+{c.xp_reward} XP
                    </span>
                    {c.best_score !== null && (
                      <span
                        className={cn(
                          "ml-auto rounded-full border px-2 py-0.5 text-[10px] font-bold",
                          getScoreBadgeClasses(c.best_score)
                        )}
                      >
                        Best {c.best_score}
                      </span>
                    )}
                  </div>
                </div>

                <Link
                  href={`/arena/${c.id}`}
                  className="mt-5 block rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-center text-xs font-bold text-white shadow-sm transition hover:opacity-95"
                >
                  {c.attempts_count > 0 ? "Play Again" : "Start Challenge"}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
