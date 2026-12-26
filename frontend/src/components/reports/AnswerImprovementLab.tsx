"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Send,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { InterviewerPersona } from "@/types/api";

interface ReplayAnnotation {
  timestamp: string;
  severity: "high" | "warning" | "positive" | string;
  note: string;
}

interface LabItem {
  round_number: number;
  round_type: string;
  timestamp: string;
  question: string;
  original_answer: string;
  original_score: number;
  potential_score: number;
  mistakes: string[];
  improved_answer: string;
  excellent_answer: string;
  evaluator_note: string;
}

interface LabResponse {
  session_id: string;
  role_title: string;
  evaluator_persona: InterviewerPersona;
  available_personas: InterviewerPersona[];
  summary: {
    answers_reviewed: number;
    total_mistakes: number;
    avg_original_score: number;
    avg_potential_score: number;
  };
  replay_annotations: ReplayAnnotation[];
  items: LabItem[];
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

function getSpeechCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function countFillers(text: string): number {
  const matches = text.toLowerCase().match(/\b(um+|uh+|er+|ah+|like|basically|actually|you know|sort of|kind of)\b/g);
  return matches ? matches.length : 0;
}

export function AnswerImprovementLab({ sessionId }: { sessionId: string }) {
  const [evaluatorMode, setEvaluatorMode] = useState<string>("");
  const [data, setData] = useState<LabResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [recordingIdx, setRecordingIdx] = useState<number | null>(null);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceDrafts, setVoiceDrafts] = useState<Record<number, string>>({});
  const [voiceInterim, setVoiceInterim] = useState<Record<number, string>>({});
  const [retryBusy, setRetryBusy] = useState<number | null>(null);
  const [retryResults, setRetryResults] = useState<
    Record<number, { score: number; evaluator_note: string; mistakes: string[] }>
  >({});

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeIdxRef = useRef<number | null>(null);

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechCtor()));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const stopRecording = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    activeIdxRef.current = null;
    setRecordingIdx(null);
  }, []);

  const startRecording = useCallback(
    (idx: number) => {
      const Ctor = getSpeechCtor();
      if (!Ctor) {
        setSpeechSupported(false);
        return;
      }
      stopRecording();
      setVoiceDrafts((prev) => ({ ...prev, [idx]: "" }));
      setVoiceInterim((prev) => ({ ...prev, [idx]: "" }));
      setRecordingSec(0);
      activeIdxRef.current = idx;
      setRecordingIdx(idx);

      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-IN";

      rec.onresult = (event) => {
        if (activeIdxRef.current !== idx) return;
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) finalChunk += `${text} `;
          else interimChunk += text;
        }
        if (finalChunk.trim()) {
          setVoiceDrafts((prev) => ({
            ...prev,
            [idx]: `${prev[idx] || ""} ${finalChunk}`.replace(/\s+/g, " ").trim(),
          }));
        }
        setVoiceInterim((prev) => ({ ...prev, [idx]: interimChunk.trim() }));
      };

      rec.onerror = () => {
        if (activeIdxRef.current === idx) stopRecording();
      };
      rec.onend = () => {
        if (activeIdxRef.current === idx) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          activeIdxRef.current = null;
          setRecordingIdx(null);
          setVoiceInterim((prev) => ({ ...prev, [idx]: "" }));
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
        timerRef.current = window.setInterval(() => {
          setRecordingSec((s) => s + 1);
        }, 1000);
      } catch {
        stopRecording();
      }
    },
    [stopRecording]
  );

  const load = useCallback(
    async (modeOverride?: string) => {
      setLoading(true);
      try {
        const qs = modeOverride ? `?evaluator_mode=${modeOverride}` : "";
        const res = await apiRequest<LabResponse>(
          `/interviews/sessions/${sessionId}/improvement-lab${qs}`
        );
        setData(res);
        setEvaluatorMode(modeOverride || res.evaluator_persona.id);
      } finally {
        setLoading(false);
      }
    },
    [sessionId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmitVoice = async (idx: number, item: LabItem) => {
    if (recordingIdx === idx) stopRecording();
    const revised = `${voiceDrafts[idx] || ""} ${voiceInterim[idx] || ""}`
      .replace(/\s+/g, " ")
      .trim();
    if (!revised) return;
    setRetryBusy(idx);
    try {
      const res = await apiRequest<{
        score: number;
        evaluator_note: string;
        mistakes: string[];
      }>(`/interviews/sessions/${sessionId}/improvement-lab/retry`, {
        method: "POST",
        body: JSON.stringify({
          question: item.question,
          revised_answer: revised,
          round_type: item.round_type,
          evaluator_mode: evaluatorMode,
        }),
      });
      setRetryResults((prev) => ({ ...prev, [idx]: res }));
      setVoiceInterim((prev) => ({ ...prev, [idx]: "" }));
    } finally {
      setRetryBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="liquid-glass flex h-44 items-center justify-center rounded-[24px] p-6">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!data || data.items.length === 0) return null;

  return (
    <section id="improvement-lab" className="space-y-5">
      {/* Header + Evaluator Switcher */}
      <div className="liquid-glass-strong rounded-[24px] p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
              Interview Replay &amp; Answer Improvement Lab
            </span>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900">
              See What Went Wrong — &amp; Practice Again
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Switch the evaluator personality below to re-judge the exact same answers through a different recruiter lens.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-xs font-bold text-amber-800">
              {data.summary.total_mistakes} mistake{data.summary.total_mistakes === 1 ? "" : "s"} flagged
            </span>
            <span className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-emerald-800">
              Score Lift: {data.summary.avg_original_score} → {data.summary.avg_potential_score}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {data.available_personas.map((p) => {
            const active = evaluatorMode === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => load(p.id)}
                className={cn(
                  "spring-press rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                  active
                    ? `bg-gradient-to-r ${p.accent} text-white shadow-md`
                    : "border border-white/80 bg-white/70 text-slate-700 hover:bg-white"
                )}
              >
                {p.name} ({p.agent_name})
              </button>
            );
          })}
        </div>
      </div>

      {/* Interview Replay Timestamped Annotations */}
      <div className="liquid-glass rounded-[24px] p-5">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="h-4 w-4 text-indigo-600" />
          Interview Replay — AI Annotations
        </h3>
        <div className="mt-3 space-y-2">
          {data.replay_annotations.map((ann, idx) => (
            <div
              key={idx}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-xs",
                ann.severity === "high"
                  ? "border-rose-200 bg-rose-50/80 text-rose-800"
                  : ann.severity === "warning"
                  ? "border-amber-200 bg-amber-50/80 text-amber-800"
                  : "border-emerald-200 bg-emerald-50/80 text-emerald-800"
              )}
            >
              <span className="shrink-0 rounded-md bg-white/85 px-2 py-0.5 font-mono text-[11px] font-bold">
                {ann.timestamp}
              </span>
              <span className="font-medium">{ann.note}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 3-Version Answer Improvement Cards */}
      <div className="space-y-4">
        {data.items.map((item, idx) => {
          const retry = retryResults[idx];
          const isRecording = recordingIdx === idx;
          const combinedVoice = `${voiceDrafts[idx] || ""} ${voiceInterim[idx] || ""}`
            .replace(/\s+/g, " ")
            .trim();
          const wordCount = combinedVoice ? combinedVoice.split(" ").filter(Boolean).length : 0;
          const fillerCount = combinedVoice ? countFillers(combinedVoice) : 0;

          return (
            <div key={idx} className="liquid-glass rounded-[24px] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 pb-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-indigo-600">
                    {item.timestamp} · Round {item.round_number} ({item.round_type})
                  </span>
                  <h3 className="mt-0.5 text-sm font-bold text-slate-900">
                    Q: {item.question}
                  </h3>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                    getScoreBadgeClasses(item.original_score)
                  )}
                >
                  {item.original_score} → {item.potential_score}
                </span>
              </div>

              {/* Evaluator Critique Banner */}
              <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/75 px-3.5 py-2.5 text-xs text-indigo-900">
                <span className="font-bold">
                  {data.evaluator_persona.name} ({data.evaluator_persona.agent_name}):{" "}
                </span>
                {item.evaluator_note}
              </div>

              {/* 3 Versions Grid */}
              <div className="grid gap-3 lg:grid-cols-3">
                <div className="rounded-2xl border border-rose-200/80 bg-rose-50/55 p-4 text-xs">
                  <p className="font-bold text-rose-800">1. Your original answer</p>
                  <p className="mt-2 leading-relaxed text-slate-700">{item.original_answer}</p>
                  {item.mistakes.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t border-rose-200/70 pt-2 text-[11px] font-medium text-rose-700">
                      {item.mistakes.map((m, mi) => (
                        <li key={mi} className="flex items-start gap-1.5">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/55 p-4 text-xs">
                  <p className="font-bold text-amber-800">2. Improved answer (your facts)</p>
                  <p className="mt-2 leading-relaxed text-slate-700">{item.improved_answer}</p>
                  <p className="mt-3 text-[10px] font-medium text-amber-700">
                    Preserves your real experience with cleaner structure &amp; zero fillers.
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/55 p-4 text-xs">
                  <p className="font-bold text-emerald-800">3. Excellent answer example</p>
                  <p className="mt-2 leading-relaxed text-slate-700">{item.excellent_answer}</p>
                  <p className="mt-3 text-[10px] font-medium text-emerald-700">
                    Never invent stats — swap brackets with your real outcomes.
                  </p>
                </div>
              </div>

              {/* Voice-Only Practice Again Bar */}
              <div className="rounded-2xl border border-white/80 bg-white/65 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                    <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
                    Practice answering again (Voice Only)
                  </p>
                  {combinedVoice && (
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                        {wordCount} word{wordCount === 1 ? "" : "s"} captured
                      </span>
                      {fillerCount > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">
                          {fillerCount} filler{fillerCount === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!speechSupported ? (
                  <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                    Voice recording requires Chrome or Edge. Please open this scorecard in Chrome or Edge to submit your spoken answer.
                  </p>
                ) : (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => (isRecording ? stopRecording() : startRecording(idx))}
                        className={cn(
                          "spring-press inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition",
                          isRecording
                            ? "bg-rose-600 text-white hover:bg-rose-700"
                            : "bg-indigo-600 text-white hover:bg-indigo-700"
                        )}
                      >
                        {isRecording ? (
                          <>
                            <MicOff className="h-4 w-4 animate-pulse" />
                            Stop Recording ({recordingSec}s)
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4" />
                            {wordCount > 0 ? "Record Again" : "Speak Upgraded Answer"}
                          </>
                        )}
                      </button>

                      {wordCount > 0 && !isRecording && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoiceDrafts((prev) => ({ ...prev, [idx]: "" }));
                            setVoiceInterim((prev) => ({ ...prev, [idx]: "" }));
                          }}
                          title="Clear recorded answer"
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Clear
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={retryBusy === idx || !combinedVoice}
                      onClick={() => handleSubmitVoice(idx, item)}
                      className="spring-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
                    >
                      {retryBusy === idx ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Submit Voice Answer
                    </button>
                  </div>
                )}

                {isRecording && (
                  <p className="mt-2 inline-flex items-center gap-2 text-[11px] font-medium text-rose-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                    Listening — speak clearly without fillers and include a real outcome number. Click &quot;Stop Recording&quot; or &quot;Submit Voice Answer&quot; when done.
                  </p>
                )}

                {!isRecording && !combinedVoice && speechSupported && (
                  <p className="mt-2 text-[11px] text-slate-500">
                    No typing needed — tap <strong>Speak Upgraded Answer</strong> to record and submit your improved reply by voice.
                  </p>
                )}

                {retry && (
                  <div className="mt-2.5 space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Voice Retry Score: {retry.score}/100 — {retry.evaluator_note}
                    </span>
                    {retry.mistakes.length > 0 && (
                      <ul className="list-disc pl-5 text-[11px] text-amber-800">
                        {retry.mistakes.map((m, mi) => (
                          <li key={mi}>{m}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
