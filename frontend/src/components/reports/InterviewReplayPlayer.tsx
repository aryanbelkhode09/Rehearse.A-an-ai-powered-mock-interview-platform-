"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiFetchAudio } from "@/lib/api";
import { getInterviewRecording } from "@/lib/interviewRecordingStore";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { InterviewReport } from "@/types/api";

interface ReplayTurn {
  id: string;
  roundNumber: number;
  roundType: string;
  roundScore: number | null;
  sender: "interviewer" | "candidate" | string;
  content: string;
  speakingWpm: number | null;
  fillerCount: number;
  createdAt: string;
}

interface InterviewReplayPlayerProps {
  report: InterviewReport;
  autoPlaySignal?: number;
}

export function InterviewReplayPlayer({
  report,
  autoPlaySignal = 0,
}: InterviewReplayPlayerProps) {
  const turns = useMemo<ReplayTurn[]>(() => {
    const list: ReplayTurn[] = [];
    for (const r of report.rounds) {
      for (const m of r.messages) {
        list.push({
          id: m.id,
          roundNumber: r.round_number,
          roundType: r.round_type,
          roundScore: r.round_score,
          sender: m.sender,
          content: m.content,
          speakingWpm: m.speaking_wpm,
          fillerCount: m.filler_word_count,
          createdAt: m.created_at,
        });
      }
    }
    return list;
  }, [report.rounds]);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [checkedVideo, setCheckedVideo] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const playingRef = useRef(false);
  const rateRef = useRef(1);
  const mutedRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSignalRef = useRef(0);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    rateRef.current = rate;
    if (audioRef.current) audioRef.current.playbackRate = rate;
    if (videoRef.current) videoRef.current.playbackRate = rate;
  }, [rate]);
  useEffect(() => {
    mutedRef.current = muted;
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

  // Load locally recorded webcam/mic .webm from browser IndexedDB if available
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    getInterviewRecording(report.id).then((blob) => {
      if (cancelled) return;
      if (blob && blob.size > 0) {
        url = URL.createObjectURL(blob);
        setVideoUrl(url);
      }
      setCheckedVideo(true);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [report.id]);

  const stopAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const speakTurn = useCallback(
    async (index: number) => {
      const turn = turns[index];
      if (!turn) {
        setPlaying(false);
        return;
      }
      stopAudio();

      const advance = () => {
        if (!playingRef.current) return;
        if (index + 1 < turns.length) {
          setActiveIdx(index + 1);
        } else {
          setPlaying(false);
        }
      };

      if (mutedRef.current) {
        const delayMs = Math.max(1600, Math.min(5000, turn.content.length * 38)) / rateRef.current;
        const timer = window.setTimeout(advance, delayMs);
        abortRef.current = {
          abort: () => window.clearTimeout(timer),
        } as unknown as AbortController;
        return;
      }

      // Distinct voices: interviewer vs candidate
      const personaId = turn.sender === "interviewer" ? "friendly_hr" : "strict_recruiter";
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const { blob } = await apiFetchAudio(
          "/tts/speak",
          { text: turn.content.slice(0, 1800), persona_id: personaId },
          controller.signal
        );
        if (controller.signal.aborted || !playingRef.current) return;
        const objUrl = URL.createObjectURL(blob);
        audioObjectUrlRef.current = objUrl;
        const audio = new Audio(objUrl);
        audio.playbackRate = rateRef.current;
        audio.muted = mutedRef.current;
        audioRef.current = audio;
        audio.onended = advance;
        audio.onerror = advance;
        await audio.play();
      } catch {
        if (controller.signal.aborted || !playingRef.current) return;
        // Browser speechSynthesis fallback
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(turn.content);
          utter.rate = rateRef.current;
          utter.pitch = turn.sender === "interviewer" ? 1.04 : 0.92;
          utter.onend = advance;
          utter.onerror = advance;
          window.speechSynthesis.speak(utter);
        } else {
          const timer = globalThis.setTimeout(advance, 2500);
          abortRef.current = {
            abort: () => globalThis.clearTimeout(timer),
          } as unknown as AbortController;
        }
      }
    },
    [stopAudio, turns]
  );

  // Trigger speech whenever playing and activeIdx changes
  useEffect(() => {
    if (!playing) {
      stopAudio();
      return;
    }
    void speakTurn(activeIdx);
  }, [playing, activeIdx, speakTurn, stopAudio]);

  // Support external "Replay Interview" button trigger
  useEffect(() => {
    if (autoPlaySignal > 0 && autoPlaySignal !== lastSignalRef.current) {
      lastSignalRef.current = autoPlaySignal;
      if (videoRef.current && videoUrl) {
        videoRef.current.currentTime = 0;
        void videoRef.current.play().catch(() => {});
      } else if (turns.length > 0) {
        setActiveIdx(0);
        setPlaying(true);
      }
    }
  }, [autoPlaySignal, turns.length, videoUrl]);

  const activeTurn = turns[activeIdx];
  const progressPct = turns.length > 1 ? Math.round((activeIdx / (turns.length - 1)) * 100) : turns.length === 1 ? 100 : 0;

  return (
    <section
      id="replay"
      className="scroll-mt-24 liquid-glass-strong rounded-[26px] p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
            <Video className="h-3 w-3" />
            Interview Replay &amp; Scorecard Sync
          </span>
          <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
            Replay Recorded Interview
          </h2>
          <p className="text-xs text-slate-500">
            {videoUrl
              ? "Playing your saved local recording alongside your AI scorecard and turn-by-turn transcript."
              : "Replaying your saved interview conversation with distinct AI & candidate voices alongside your scorecard."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-bold",
              report.overall_score !== null
                ? getScoreBadgeClasses(report.overall_score)
                : "border-slate-200 bg-slate-50 text-slate-600"
            )}
          >
            Overall {report.overall_score ?? "—"} / 100
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {report.integrity_score}% Integrity
          </span>
        </div>
      </div>

      {/* Synchronized Scorecard Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { label: "Technical", val: report.technical_score, unit: "" },
          { label: "Communication", val: report.communication_score, unit: "" },
          { label: "Clarity", val: report.clarity_score, unit: "" },
          { label: "Confidence", val: report.confidence_score, unit: "" },
          { label: "Eye Contact", val: report.soft_skill_summary?.eye_contact_avg, unit: "%" },
          { label: "Posture", val: report.soft_skill_summary?.posture_avg, unit: "%" },
          { label: "Gestures", val: report.soft_skill_summary?.gesture_avg, unit: "%" },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-slate-200/70 bg-white/75 px-3 py-2 text-center"
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
              {metric.label}
            </p>
            <p className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
              {metric.val !== null && metric.val !== undefined ? `${metric.val}${metric.unit}` : "—"}
            </p>
          </div>
        ))}
      </div>

      {/* Recorded Video Player (when available locally in IndexedDB) */}
      {videoUrl && (
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-inner">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            playsInline
            className="max-h-[400px] w-full object-contain"
          />
        </div>
      )}

      {/* Turn-by-Turn Voice Replay Studio */}
      {turns.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-xs text-slate-500">
          No spoken turns were saved for this session. Complete a live interview to replay every question and answer.
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-5">
          {/* Active Turn Player */}
          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white lg:col-span-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cyan-200">
                  Round {activeTurn.roundNumber} · {activeTurn.roundType}
                  {activeTurn.roundScore !== null ? ` (${activeTurn.roundScore}/100)` : ""}
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  Turn {activeIdx + 1} / {turns.length}
                </span>
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-white/10 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                      activeTurn.sender === "interviewer"
                        ? "bg-indigo-500/40 text-cyan-200"
                        : "bg-emerald-500/30 text-emerald-200"
                    )}
                  >
                    {activeTurn.sender === "interviewer" ? "Rehearse.A! Interviewer" : "Your Answer"}
                  </span>
                  <div className="flex items-center gap-2 text-[10px] font-semibold text-slate-200">
                    {activeTurn.speakingWpm && <span>{activeTurn.speakingWpm} WPM</span>}
                    {activeTurn.fillerCount > 0 && (
                      <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-amber-200">
                        {activeTurn.fillerCount} filler{activeTurn.fillerCount > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-100">
                  {activeTurn.content}
                </p>
              </div>
            </div>

            {/* Scrubber & Controls */}
            <div className="mt-5 space-y-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                    disabled={activeIdx === 0}
                    title="Previous turn"
                    className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-40"
                  >
                    <SkipBack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-md transition hover:opacity-95"
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {playing ? "Pause" : "Play Replay"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIdx((i) => Math.min(turns.length - 1, i + 1))}
                    disabled={activeIdx >= turns.length - 1}
                    title="Next turn"
                    className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-40"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveIdx(0);
                      setPlaying(true);
                    }}
                    title="Restart replay"
                    className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {[0.9, 1, 1.25].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRate(r)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[10px] font-bold transition",
                        rate === r
                          ? "bg-white text-slate-900"
                          : "bg-white/10 text-slate-200 hover:bg-white/20"
                      )}
                    >
                      {r}x
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    title={muted ? "Unmute replay" : "Mute replay"}
                    className="rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
                  >
                    {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-cyan-300" />}
                  </button>
                </div>
              </div>
              {checkedVideo && !videoUrl && (
                <p className="text-[10px] text-slate-400">
                  Audio-synced transcript replay active. New interviews completed in this browser also save a private local video recording right here.
                </p>
              )}
            </div>
          </div>

          {/* Clickable Timeline List */}
          <div className="max-h-80 space-y-2 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/75 p-3 lg:col-span-2">
            {turns.map((t, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveIdx(idx);
                    setPlaying(true);
                  }}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2 text-left text-xs transition",
                    active
                      ? "border-indigo-400 bg-indigo-50/90 shadow-xs"
                      : "border-transparent bg-slate-50/80 hover:border-slate-200 hover:bg-white"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase">
                    <span className={t.sender === "interviewer" ? "text-indigo-700" : "text-emerald-700"}>
                      R{t.roundNumber} · {t.sender === "interviewer" ? "AI" : "You"}
                    </span>
                    <span className="font-mono text-slate-400">#{idx + 1}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-700">
                    {t.content}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
