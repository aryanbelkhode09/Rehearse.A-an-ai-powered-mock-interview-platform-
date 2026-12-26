"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Play,
  Trophy,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useVoiceAgent } from "@/hooks/useVoiceAgent";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 items-center justify-center bg-slate-900 text-xs text-slate-400">
      Loading Code Editor…
    </div>
  ),
});

interface ChallengeDetail {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  prompt_text: string;
  starter_code: string | null;
  test_cases: Array<{ input: string; expected: string }>;
  time_limit_sec: number;
  xp_reward: number;
}

interface AttemptResult {
  id: string;
  score: number;
  filler_count: number | null;
  xp_earned: number;
  feedback: {
    summary?: string;
    stdout?: string;
    stderr?: string;
    word_count?: number;
    speaking_wpm?: number;
    passed_tests?: number;
    total_tests?: number;
  };
}

export default function ArenaChallengeRoomPage() {
  const params = useParams<{ challengeId: string }>();
  const challengeId = params?.challengeId;
  const { refreshUser } = useAuth();
  const voice = useVoiceAgent();

  const [challenge, setChallenge] = useState<ChallengeDetail | null>(null);
  const [code, setCode] = useState("");
  const [remainingSec, setRemainingSec] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!challengeId) return;
    apiRequest<ChallengeDetail>(`/arena/challenges/${challengeId}`)
      .then((c) => {
        setChallenge(c);
        // NO auto code: Arena Arcade challenges always start blank
        setCode("");
        setRemainingSec(c.time_limit_sec);
      })
      .finally(() => setLoading(false));
  }, [challengeId]);

  useEffect(() => {
    if (!challenge || result || remainingSec <= 0) return;
    const t = setInterval(() => setRemainingSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [challenge, result, remainingSec]);

  if (loading || !challenge) {
    return (
      <div className="flex h-80 items-center justify-center gap-2 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm">Entering Arena Challenge…</span>
      </div>
    );
  }

  const isCoding = challenge.category === "timed_coding" || challenge.category === "debugging";
  const elapsed = Math.max(1, challenge.time_limit_sec - remainingSec);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError("");
    voice.stopListening();
    try {
      const payload = isCoding
        ? { language: "python", source_code: code, duration_sec: elapsed }
        : {
            transcript: `${voice.transcript} ${voice.interim}`.trim(),
            duration_sec: elapsed,
          };
      const res = await apiRequest<AttemptResult>(
        `/arena/challenges/${challenge.id}/attempt`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
      setResult(res);
      await refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/arena"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Arena Hub
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {challenge.title}
          </h1>
          <p className="text-xs text-slate-500 capitalize">
            {challenge.category.replace("_", " ")} · {challenge.difficulty} · +{challenge.xp_reward} XP
          </p>
        </div>

        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-xl border px-4 py-2 font-mono text-lg font-semibold",
            remainingSec <= 15
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : "border-slate-200 bg-white text-slate-900 shadow-sm"
          )}
        >
          <Clock className="h-4 w-4 text-indigo-600" />
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </div>
      </div>

      {/* Prompt Card */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm leading-relaxed text-slate-800">
        {challenge.prompt_text}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Interactive Area */}
      {isCoding ? (
        <div className="overflow-hidden liquid-glass rounded-[22px]">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-xs font-bold text-slate-700">Python 3 Editor</span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Submit &amp; Score
            </button>
          </div>
          <div className="h-[340px] bg-[#1e1e1e]">
            <MonacoEditor
              height="340px"
              language="python"
              theme="vs-dark"
              value={code}
              onChange={(v) => setCode(v || "")}
              options={{ minimap: { enabled: false }, fontSize: 13, automaticLayout: true }}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4 liquid-glass liquid-sheen rounded-[24px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {voice.supported && (
                <button
                  type="button"
                  onClick={voice.listening ? voice.stopListening : voice.startListening}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
                    voice.listening
                      ? "bg-rose-600 text-white "
                      : "bg-indigo-600 text-white hover:bg-indigo-700"
                  )}
                >
                  {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {voice.listening ? "Stop Recording" : "Start Speaking"}
                </button>
              )}
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-bold",
                  voice.liveFillerCount === 0
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-100 text-amber-700"
                )}
              >
                Live Fillers: {voice.liveFillerCount}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || !`${voice.transcript} ${voice.interim}`.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Score My Delivery
            </button>
          </div>

          <textarea
            rows={5}
            value={voice.interim ? `${voice.transcript} ${voice.interim}`.trim() : voice.transcript}
            onChange={(e) => voice.setTranscript(e.target.value)}
            placeholder="Use the microphone above (Chrome/Edge) or type your spoken answer here to test filler-word detection…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:bg-white"
          />
        </div>
      )}

      {/* Result Banner */}
      {result && (
        <div className="rounded-xl border border-emerald-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white text-white shadow-sm">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Score: {result.score}/100
                </h2>
                <p className="text-xs text-slate-600">{result.feedback.summary}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-bold text-amber-700">
              <Zap className="h-4 w-4" /> +{result.xp_earned} XP Earned!
            </span>
          </div>

          {result.feedback.stdout && (
            <pre className="mt-4 max-h-32 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-emerald-300">
              {result.feedback.stdout}
            </pre>
          )}
          {result.feedback.word_count !== undefined && (
            <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
              <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700">
                Words: {result.feedback.word_count}
              </span>
              {result.feedback.speaking_wpm && (
                <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-slate-700">
                  Pace: {result.feedback.speaking_wpm} WPM
                </span>
              )}
              <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-700">
                Fillers: {result.filler_count ?? 0}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
