"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Hand,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Monitor,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { LiveCodeEditor } from "@/components/interview/LiveCodeEditor";
import { Avatar3DFrame, getInterviewer3DAvatar } from "@/components/ui/Avatar3DFrame";
import { useProctoring, type ProctoringEventType } from "@/hooks/useProctoring";
import { useVisionProctor } from "@/hooks/useVisionProctor";
import { useVoiceAgent } from "@/hooks/useVoiceAgent";
import { apiRequest } from "@/lib/api";
import { saveInterviewRecording } from "@/lib/interviewRecordingStore";
import { cn } from "@/lib/utils";
import type { LiveInterviewSession } from "@/types/api";

// Structured 3-round order: 1. Technical (+ Live Code) → 2. HR → 3. Managerial
const ROUND_META = [
  { num: 1, type: "technical", label: "Technical + Code" },
  { num: 2, type: "hr", label: "HR Round" },
  { num: 3, type: "managerial", label: "Managerial" },
];

export default function LiveInterviewRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params?.sessionId;

  const [session, setSession] = useState<LiveInterviewSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [suggestAdvance, setSuggestAdvance] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [techTimeLeftSec, setTechTimeLeftSec] = useState<number | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [screenActive, setScreenActive] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenArmed, setFullscreenArmed] = useState(false);
  const [violationState, setViolationState] = useState<{
    eventType: ProctoringEventType;
    message: string;
    reportUrl: string | null;
    submitting: boolean;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recorderAudioStreamRef = useRef<MediaStream | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const submitAnswerRef = useRef<(text: string) => Promise<void>>(async () => {});
  const autoSetForRoundRef = useRef<number | null>(null);
  const techTimerInitRoundRef = useRef<number | null>(null);
  const techTwoMinWarnedRef = useRef(false);
  const techAutoAdvancedRef = useRef(false);
  const narratedCodingIdRef = useRef<string | null>(null);
  const lastSpokenWarningRef = useRef<number>(0);
  const advanceRoundRef = useRef<() => Promise<void>>(async () => {});
  const autoSubmittedRef = useRef(false);
  const manualFinishRef = useRef(false);

  const handleAutoSubmit = useCallback((text: string) => {
    void submitAnswerRef.current(text);
  }, []);

  const voice = useVoiceAgent({
    personaId: session?.interviewer_mode || "friendly_hr",
    handsFree,
    silenceMs: 2200,
    busy: sending || advancing || finishing,
    onAutoSubmit: handleAutoSubmit,
  });

  const {
    speak: voiceSpeak,
    stopSpeaking: voiceStopSpeaking,
    stopListening: voiceStopListening,
    resetTranscript: voiceResetTranscript,
    startedAtMs: voiceStartedAtMs,
  } = voice;

  const handleIntegrityUpdate = useCallback((score: number) => {
    setSession((prev) => (prev ? { ...prev, integrity_score: score } : prev));
  }, []);

  const finalizeRecording = useCallback(async () => {
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (!rec || rec.state === "inactive") {
      if (sessionId && recordedChunksRef.current.length > 0) {
        const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
        recordedChunksRef.current = [];
        await saveInterviewRecording(sessionId, blob);
      }
      recorderAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
      recorderAudioStreamRef.current = null;
      return;
    }
    await new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
      try {
        rec.stop();
      } catch {
        resolve();
      }
    });
    if (sessionId && recordedChunksRef.current.length > 0) {
      const mime = rec.mimeType || "video/webm";
      const blob = new Blob(recordedChunksRef.current, { type: mime });
      recordedChunksRef.current = [];
      await saveInterviewRecording(sessionId, blob);
    }
    recorderAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
    recorderAudioStreamRef.current = null;
  }, [sessionId]);

  const handleStrictViolation = useCallback(
    async (eventType: ProctoringEventType, message: string) => {
      if (autoSubmittedRef.current || manualFinishRef.current || !sessionId) return;
      autoSubmittedRef.current = true;
      lastSpokenWarningRef.current = 3;
      voiceStopListening();
      // Speak furious 3rd-warning line aloud before/during auto-submit
      voiceSpeak(
        "That is it! Three warnings! I am furious and I am ending and submitting your interview right now!",
        session?.interviewer_mode,
        3
      );
      setViolationState({ eventType, message, reportUrl: null, submitting: true });

      try {
        await finalizeRecording();
        const res = await apiRequest<{ session_id: string; report_url: string }>(
          `/interviews/sessions/${sessionId}/complete`,
          { method: "POST" }
        );
        const url = `${res.report_url || `/reports/${res.session_id}`}?violation=${encodeURIComponent(eventType)}`;
        setViolationState({ eventType, message, reportUrl: url, submitting: false });
      } catch {
        setViolationState({
          eventType,
          message,
          reportUrl: `/reports/${sessionId}?violation=${encodeURIComponent(eventType)}`,
          submitting: false,
        });
      }
    },
    [finalizeRecording, session?.interviewer_mode, sessionId, voiceSpeak, voiceStopListening]
  );

  const proctor = useProctoring({
    sessionId,
    enabled: Boolean(session && session.status === "in_progress" && !violationState),
    strictFullscreenActive: fullscreenArmed && !manualFinishRef.current,
    onIntegrityUpdate: handleIntegrityUpdate,
    onStrictViolation: handleStrictViolation,
  });

  const handleVisionAlert = useCallback(
    (eventType: ProctoringEventType, severity: "info" | "warning" | "critical") => {
      void proctor.reportEvent(eventType, severity, { source: "mediapipe_vision" });
    },
    [proctor]
  );

  // Real-time in-browser MediaPipe tracking: eye gaze / looking away, posture, hand gestures, face count
  const vision = useVisionProctor({
    videoRef,
    sessionId,
    enabled: Boolean(camActive && session && session.status === "in_progress" && !violationState),
    onAlert: handleVisionAlert,
  });

  // Track live fullscreen status continuously (including when carried over from /interviews launch)
  useEffect(() => {
    const syncFs = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs && !fullscreenArmed) {
        setFullscreenArmed(true);
      }
    };
    syncFs();
    document.addEventListener("fullscreenchange", syncFs);
    return () => document.removeEventListener("fullscreenchange", syncFs);
  }, [fullscreenArmed]);

  // Load session
  const loadSession = useCallback(async () => {
    if (!sessionId) return;
    try {
      const data = await apiRequest<LiveInterviewSession>(`/interviews/sessions/${sessionId}`);
      setSession(data);
      if (data.status === "completed") {
        router.replace(`/reports/${data.id}`);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, router]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Timer
  useEffect(() => {
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-start webcam PiP + cleanup on unmount (suppress blur warnings during camera permission prompt)
  useEffect(() => {
    let cancelled = false;
    proctor.pauseMonitoring(6000);
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCamActive(true);
        // Start private local MediaRecorder (video + optional mic) for Replay Interview
        if (typeof MediaRecorder !== "undefined") {
          try {
            const tracks = [...stream.getVideoTracks()];
            try {
              const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
              if (!cancelled) {
                recorderAudioStreamRef.current = audioStream;
                tracks.push(...audioStream.getAudioTracks());
              } else {
                audioStream.getTracks().forEach((t) => t.stop());
              }
            } catch {
              // continue with video-only local recording
            }
            const combined = new MediaStream(tracks);
            const preferredMime = ["video/webm;codecs=vp8,opus", "video/webm"].find((m) =>
              MediaRecorder.isTypeSupported(m)
            );
            const recorder = preferredMime
              ? new MediaRecorder(combined, { mimeType: preferredMime, videoBitsPerSecond: 350000 })
              : new MediaRecorder(combined);
            recordedChunksRef.current = [];
            recorder.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
            };
            recorder.start(2000);
            mediaRecorderRef.current = recorder;
          } catch {
            // graceful no-op if MediaRecorder unsupported
          }
        }
      } catch {
        setCamActive(false);
      } finally {
        proctor.resumeMonitoring();
      }
    })();

    return () => {
      cancelled = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      recorderAudioStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      const kb = (navigator as unknown as { keyboard?: { unlock?: () => void } }).keyboard;
      kb?.unlock?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentRound = session?.rounds.find((r) => r.round_number === session.current_round);
  const lastMessage = currentRound?.messages[currentRound.messages.length - 1];
  const lastMessageId = lastMessage?.id;
  const lastMessageSender = lastMessage?.sender;
  const lastMessageContent = lastMessage?.content;
  const savedTurnsCount =
    currentRound?.messages.filter((m) => m.sender === "candidate").length ?? 0;

  // Dynamic 5–10 minute time limit for Round 1 (Technical) based on difficulty
  const techDifficulty = (currentRound?.coding_prompt?.difficulty || "medium").toLowerCase();
  const techTimeLimitMin =
    techDifficulty === "easy" ? 5 : techDifficulty === "hard" ? 10 : 8;
  const angerLevel = Math.min(3, proctor.warningCount);

  // Escalate interviewer voice anger aloud on Warning 1 and Warning 2
  useEffect(() => {
    if (!isFullscreen || violationState) return;
    if (proctor.warningCount <= 0 || proctor.warningCount >= 3) return;
    if (proctor.warningCount <= lastSpokenWarningRef.current) return;
    lastSpokenWarningRef.current = proctor.warningCount;

    const spokenWarning =
      proctor.warningCount === 1
        ? `Excuse me! That is warning one of three. ${proctor.warningBanner || "Rule violation detected."} Please focus on the interview.`
        : `Stop right now! This is your second warning! ${proctor.warningBanner || "Another violation detected!"} One more warning and I will immediately end and submit your interview!`;

    voiceSpeak(spokenWarning, session?.interviewer_mode, proctor.warningCount);
  }, [
    isFullscreen,
    proctor.warningBanner,
    proctor.warningCount,
    session?.interviewer_mode,
    violationState,
    voiceSpeak,
  ]);

  // Smart default: Hands-Free OFF in Technical coding round (so typing isn't interrupted),
  // auto-ON in HR (Round 2) and Managerial (Round 3) pure voice rounds.
  useEffect(() => {
    if (!currentRound) return;
    if (autoSetForRoundRef.current !== currentRound.round_number) {
      autoSetForRoundRef.current = currentRound.round_number;
      setHandsFree(currentRound.round_type !== "technical");
    }
  }, [currentRound]);

  // Initialize & run the 5–10 minute Technical Round countdown once fullscreen starts
  useEffect(() => {
    if (!currentRound || currentRound.round_type !== "technical") {
      setTechTimeLeftSec(null);
      return;
    }
    if (techTimerInitRoundRef.current !== currentRound.round_number) {
      techTimerInitRoundRef.current = currentRound.round_number;
      techTwoMinWarnedRef.current = false;
      techAutoAdvancedRef.current = false;
      setTechTimeLeftSec(techTimeLimitMin * 60);
    }
  }, [currentRound, techTimeLimitMin]);

  useEffect(() => {
    if (!isFullscreen || violationState || currentRound?.round_type !== "technical") return;
    const id = window.setInterval(() => {
      setTechTimeLeftSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isFullscreen, violationState, currentRound?.round_type]);

  // 2-minute spoken reminder & auto-advance at 00:00 in Technical Round
  useEffect(() => {
    if (techTimeLeftSec === null || violationState || currentRound?.round_type !== "technical") {
      return;
    }
    if (techTimeLeftSec === 120 && !techTwoMinWarnedRef.current) {
      techTwoMinWarnedRef.current = true;
      voiceSpeak(
        "You have two minutes remaining for the technical round. Please start wrapping up your code and approach.",
        session?.interviewer_mode,
        angerLevel
      );
    }
    if (techTimeLeftSec === 0 && !techAutoAdvancedRef.current) {
      techAutoAdvancedRef.current = true;
      voiceSpeak(
        "Time is up for the technical round. Let us move on to the HR round now.",
        session?.interviewer_mode,
        angerLevel
      );
      window.setTimeout(() => {
        void advanceRoundRef.current();
      }, 2500);
    }
  }, [angerLevel, currentRound?.round_type, session?.interviewer_mode, techTimeLeftSec, violationState, voiceSpeak]);

  // Narrate interviewer question (+ FULL coding problem statement in Round 1 Technical!) once fullscreen is active
  useEffect(() => {
    if (!isFullscreen || violationState) return;
    if (lastMessageId && lastMessageSender === "interviewer" && lastMessageContent) {
      if (lastMessageId !== lastSpokenIdRef.current) {
        lastSpokenIdRef.current = lastMessageId;
        const cp = currentRound?.coding_prompt;
        const shouldNarrateCoding =
          currentRound?.round_type === "technical" &&
          cp &&
          narratedCodingIdRef.current !== cp.id;
        if (shouldNarrateCoding && cp) {
          narratedCodingIdRef.current = cp.id;
          const cleanDesc = cp.description.replace(/`+/g, "").replace(/\s+/g, " ").trim();
          const fullNarration = `${lastMessageContent} Here is your technical coding problem: ${cp.title}. ${cleanDesc} You have ${techTimeLimitMin} minutes to solve it and explain your approach.`;
          voiceSpeak(fullNarration, session?.interviewer_mode, angerLevel);
        } else {
          voiceSpeak(lastMessageContent, session?.interviewer_mode, angerLevel);
        }
      }
    }
  }, [
    angerLevel,
    currentRound?.coding_prompt,
    currentRound?.round_type,
    isFullscreen,
    lastMessageContent,
    lastMessageId,
    lastMessageSender,
    session?.interviewer_mode,
    techTimeLimitMin,
    violationState,
    voiceSpeak,
  ]);

  const enterFullscreen = useCallback(async () => {
    try {
      proctor.pauseMonitoring(2500);
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      // Lock Escape where supported (Chrome/Edge) so accidental single taps don't drop fullscreen
      const kb = (navigator as unknown as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard;
      await kb?.lock?.(["Escape"]).catch(() => {});
      setIsFullscreen(true);
      setFullscreenArmed(true);
    } catch {
      // ignore if blocked
    } finally {
      proctor.resumeMonitoring();
    }
  }, [proctor]);

  const startScreenShare = async () => {
    // Browser screen-picker modal exits fullscreen momentarily — suspend proctoring during picker
    proctor.pauseMonitoring(12000);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = stream;
      setScreenActive(true);
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setScreenActive(false);
          proctor.reportEvent("screenshare_stopped", "critical", { reason: "track_ended" }, true);
        };
      }
      // Re-enter fullscreen cleanly once screen is chosen
      if (!document.fullscreenElement) {
        await enterFullscreen();
      }
    } catch {
      // cancelled
    } finally {
      proctor.resumeMonitoring();
    }
  };

  // Saves the spoken answer silently to backend DB for memory, scoring, Weakness Detector & upskilling
  const submitAnswerText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || !sessionId || sending) return;
      voiceStopListening();
      voiceStopSpeaking();
      setSending(true);
      try {
        const durationMs = voiceStartedAtMs ? Date.now() - voiceStartedAtMs : undefined;
        const res = await apiRequest<{
          candidate_message: LiveInterviewSession["rounds"][0]["messages"][0];
          interviewer_message: LiveInterviewSession["rounds"][0]["messages"][0];
          suggest_advance: boolean;
        }>(`/interviews/sessions/${sessionId}/message`, {
          method: "POST",
          body: JSON.stringify({ content: text, duration_ms: durationMs }),
        });

        setSession((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            rounds: prev.rounds.map((r) =>
              r.round_number === prev.current_round
                ? {
                    ...r,
                    messages: [...r.messages, res.candidate_message, res.interviewer_message],
                  }
                : r
            ),
          };
        });
        setSuggestAdvance(res.suggest_advance);
        voiceResetTranscript();
      } finally {
        setSending(false);
      }
    },
    [sessionId, sending, voiceResetTranscript, voiceStartedAtMs, voiceStopListening, voiceStopSpeaking]
  );

  useEffect(() => {
    submitAnswerRef.current = submitAnswerText;
  }, [submitAnswerText]);

  const handleSendVoiceNow = async () => {
    const text = `${voice.transcript} ${voice.interim}`.trim();
    await submitAnswerText(text);
  };

  const handleAdvanceRound = async () => {
    if (!sessionId || advancing) return;
    setAdvancing(true);
    setSuggestAdvance(false);
    voice.stopListening();
    voice.stopSpeaking();
    voice.resetTranscript();
    try {
      const updated = await apiRequest<LiveInterviewSession>(
        `/interviews/sessions/${sessionId}/advance-round`,
        { method: "POST" }
      );
      setSession(updated);
    } finally {
      setAdvancing(false);
    }
  };

  useEffect(() => {
    advanceRoundRef.current = handleAdvanceRound;
  });

  const handleFinishSession = async () => {
    if (!sessionId || finishing || autoSubmittedRef.current) return;
    manualFinishRef.current = true;
    setFinishing(true);
    voice.stopSpeaking();
    voice.stopListening();
    try {
      await finalizeRecording();
      const kb = (navigator as unknown as { keyboard?: { unlock?: () => void } }).keyboard;
      kb?.unlock?.();
      const res = await apiRequest<{ session_id: string; report_url: string }>(
        `/interviews/sessions/${sessionId}/complete`,
        { method: "POST" }
      );
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      router.push(res.report_url || `/reports/${res.session_id}`);
    } finally {
      setFinishing(false);
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (loading || !session || !currentRound) {
    return (
      <div className="flex h-80 items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Entering Rehearse.A! Voice Interview Room…</span>
      </div>
    );
  }

  const isTechRound = currentRound.round_type === "technical" && Boolean(currentRound.coding_prompt);
  const hasCapturedSpeech = Boolean(`${voice.transcript} ${voice.interim}`.trim());

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      {/* Strict Proctoring Gate: Lock Fullscreen Before Interview Starts (or Re-enter after Warning 1–2) */}
      {!isFullscreen && !violationState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
          <div className="liquid-glass-strong w-full max-w-lg rounded-[28px] p-8 text-center shadow-2xl">
            <div
              className={cn(
                "mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg",
                fullscreenArmed
                  ? "bg-gradient-to-br from-amber-500 to-rose-500"
                  : "bg-gradient-to-br from-indigo-600 to-cyan-500"
              )}
            >
              {fullscreenArmed ? (
                <AlertTriangle className="h-7 w-7" />
              ) : (
                <Maximize2 className="h-7 w-7" />
              )}
            </div>
            {fullscreenArmed && (
              <span className="mt-4 inline-block rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                Warning {proctor.warningCount} / {proctor.maxWarnings}
              </span>
            )}
            <h2 className="mt-3 text-xl font-extrabold text-slate-900">
              {fullscreenArmed ? "Fullscreen Exited — Return Now" : "Fullscreen Mode Required"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {fullscreenArmed ? (
                <>
                  Exiting fullscreen counted as a proctoring warning.{" "}
                  <strong className="text-rose-600">
                    Reaching {proctor.maxWarnings} warnings will automatically submit your interview.
                  </strong>
                </>
              ) : (
                <>
                  This is a proctored voice interview. Please enter fullscreen to begin —{" "}
                  <strong className="text-rose-600">
                    after {proctor.maxWarnings} warnings
                  </strong>{" "}
                  (tab switch, fullscreen exit, looking away, missing face, or multiple faces), your interview will automatically submit.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={enterFullscreen}
              className="spring-press mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25"
            >
              <Maximize2 className="h-4 w-4" />
              {fullscreenArmed
                ? "Re-enter Fullscreen & Continue"
                : "Enter Fullscreen & Start Interview"}
            </button>
          </div>
        </div>
      )}

      {/* Auto-Submit Violation Warning Modal (3/3 Warnings Reached — Interviewer Face Turns Bright Red!) */}
      {violationState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-[28px] border-2 border-rose-400/80 bg-white p-8 text-center shadow-2xl">
            <div className="angry-shake relative mx-auto w-fit">
              <div className="absolute -inset-3 rounded-[34px] bg-rose-500/45 blur-xl animate-pulse" />
              <div className="relative overflow-hidden rounded-[28px] ring-4 ring-rose-600 shadow-xl">
                <img
                  src={getInterviewer3DAvatar(session.interviewer_mode)}
                  alt={session.persona?.agent_name || "Interviewer"}
                  className="h-28 w-28 object-cover"
                  style={{ filter: "saturate(2.2) contrast(1.12) brightness(0.86) hue-rotate(-18deg)" }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-rose-700/75 via-red-600/45 to-rose-500/35 mix-blend-multiply" />
                <div className="pointer-events-none absolute inset-0 bg-rose-600/25" />
              </div>
            </div>
            <span className="mt-5 inline-block rounded-full bg-rose-600 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
              FURIOUS · {proctor.maxWarnings}/{proctor.maxWarnings} Warnings · Auto-Submitted
            </span>
            <h2 className="mt-3 text-xl font-extrabold text-rose-900">
              Interview Terminated
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {violationState.message}
            </p>
            <div className="mt-6 flex flex-col gap-2">
              {violationState.submitting ? (
                <div className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-bold text-white">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting interview &amp; generating scorecard…
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (document.fullscreenElement) {
                      void document.exitFullscreen().catch(() => {});
                    }
                    router.push(violationState.reportUrl || `/reports/${sessionId}`);
                  }}
                  className="spring-press inline-flex items-center justify-center gap-2 rounded-full bg-rose-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:bg-rose-700"
                >
                  View Scorecard &amp; Warning Report
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Proctoring / Eye-Contact / Vision Warning Banner */}
      {proctor.warningBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-600 px-4 py-3 text-xs font-bold text-white shadow-sm">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {proctor.warningBanner}
          </span>
          <button
            type="button"
            onClick={() => proctor.dismissWarning()}
            className="rounded p-1 hover:bg-white/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Room Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div>
            <p className="text-xs font-bold text-slate-900">{session.role_title}</p>
            <p className="font-mono text-[11px] text-slate-500">{formatTime(elapsedSec)} elapsed</p>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            {ROUND_META.map((rm) => {
              const active = session.current_round === rm.num;
              const done = session.current_round > rm.num;
              return (
                <div
                  key={rm.num}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold",
                    active
                      ? "bg-indigo-600 text-white"
                      : done
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  )}
                >
                  {done && <CheckCircle2 className="h-3 w-3" />}
                  {rm.num}. {rm.label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentRound.round_type === "technical" && techTimeLeftSec !== null && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-xs font-bold",
                techTimeLeftSec <= 60
                  ? "animate-pulse border-rose-300 bg-rose-100 text-rose-700"
                  : techTimeLeftSec <= 120
                  ? "border-amber-300 bg-amber-50 text-amber-800"
                  : "border-indigo-200 bg-indigo-50 text-indigo-700"
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatTime(techTimeLeftSec)} / {techTimeLimitMin}:00
            </span>
          )}

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold",
              proctor.warningCount === 0
                ? "border-slate-200 bg-slate-50 text-slate-600"
                : proctor.warningCount >= proctor.maxWarnings - 1
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Warnings {proctor.warningCount}/{proctor.maxWarnings}
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold",
              session.integrity_score >= 85
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Integrity {session.integrity_score}%
          </span>

          <button
            type="button"
            onClick={startScreenShare}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition",
              screenActive
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            )}
          >
            <Monitor className="h-3.5 w-3.5" />
            {screenActive ? "Sharing" : "Share Screen"}
          </button>

          <button
            type="button"
            onClick={enterFullscreen}
            title="Enter fullscreen"
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => voice.setMuted((m) => !m)}
            title={voice.muted ? "Unmute AI voice" : "Mute AI voice"}
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
          >
            {voice.muted ? <VolumeX className="h-3.5 w-3.5 text-rose-500" /> : <Volume2 className="h-3.5 w-3.5 text-indigo-600" />}
          </button>

          <button
            type="button"
            onClick={handleFinishSession}
            disabled={finishing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {finishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3 w-3 fill-current" />}
            Finish &amp; Scorecard
          </button>
        </div>
      </div>

      {/* Main Pure Voice-to-Voice Stage */}
      <div className={cn("grid gap-5", isTechRound ? "xl:grid-cols-2" : "lg:grid-cols-5")}>
        {/* Left: Pure Voice-to-Voice AI Interviewer + Webcam PiP + Audio Controls (NO text transcript) */}
        <div className={cn("flex flex-col gap-4", isTechRound ? "" : "lg:col-span-3")}>
          {/* Main Voice Orb Card — shifts Stern (1) → Angry (2) → Furious Red (3) */}
          <div
            className={cn(
              "relative flex min-h-[360px] flex-col items-center justify-center overflow-hidden rounded-[28px] p-8 text-center text-white shadow-xl transition-all duration-500",
              angerLevel >= 3
                ? "bg-gradient-to-br from-rose-950 via-red-900 to-rose-950"
                : angerLevel === 2
                ? "bg-gradient-to-br from-slate-900 via-orange-950 to-rose-950"
                : angerLevel === 1
                ? "bg-gradient-to-br from-slate-900 via-amber-950/90 to-slate-900"
                : "bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900"
            )}
          >
            {/* Voice Mode + Engine Badge */}
            <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold text-cyan-100 backdrop-blur-md">
              <Radio
                className={cn(
                  "h-3 w-3",
                  voice.voiceEngine === "edge-tts"
                    ? "text-emerald-400"
                    : voice.voiceEngine === "browser"
                    ? "text-amber-300"
                    : "text-slate-300"
                )}
              />
              {voice.muted
                ? "Voice Muted"
                : voice.voiceEngine === "edge-tts"
                ? "Voice-to-Voice · HD Neural"
                : voice.voiceEngine === "browser"
                ? "Voice-to-Voice · Browser"
                : "Pure Voice-to-Voice Mode"}
            </div>

            {/* Replay / Stop current question aloud */}
            {lastMessageSender === "interviewer" && (
              <button
                type="button"
                onClick={() =>
                  voice.speaking || voice.synthesizing
                    ? voice.stopSpeaking()
                    : voice.replayLast(lastMessageContent)
                }
                title={voice.speaking ? "Interrupt AI voice" : "Hear question again"}
                className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold text-white transition hover:bg-white/20"
              >
                {voice.speaking || voice.synthesizing ? (
                  <>
                    <Square className="h-2.5 w-2.5 fill-current text-rose-300" />
                    Stop
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-2.5 w-2.5" />
                    Hear Again
                  </>
                )}
              </button>
            )}

            {/* Interactive 3D AI Interviewer Portrait with Live Speaking / Listening Rings + Escalating Anger */}
            <div className="relative flex items-center justify-center">
              {(voice.speaking || voice.listening || angerLevel >= 2) && (
                <>
                  <span
                    className={cn(
                      "absolute h-48 w-48 animate-ping rounded-[44px]",
                      angerLevel >= 3
                        ? "bg-rose-500 opacity-35"
                        : angerLevel === 2
                        ? "bg-orange-500 opacity-28"
                        : voice.speaking
                        ? "bg-cyan-400 opacity-20"
                        : "bg-emerald-400 opacity-20"
                    )}
                    style={{ animationDuration: angerLevel >= 2 ? "1.4s" : "2.3s" }}
                  />
                  <span
                    className={cn(
                      "absolute h-56 w-56 rounded-full blur-2xl",
                      angerLevel >= 3
                        ? "bg-red-600 opacity-45"
                        : angerLevel === 2
                        ? "bg-orange-500 opacity-30"
                        : voice.speaking
                        ? "bg-cyan-400 opacity-20"
                        : "bg-emerald-400 opacity-20"
                    )}
                  />
                </>
              )}

              <div
                key={`anger-${angerLevel}`}
                className={cn(
                  "relative z-10 transition-transform duration-300",
                  angerLevel >= 2 && "angry-shake",
                  voice.speaking && "scale-105",
                  voice.listening && "scale-[1.03]"
                )}
              >
                <div className="relative overflow-hidden rounded-[36px]">
                  <Avatar3DFrame
                    src={getInterviewer3DAvatar(session.interviewer_mode)}
                    alt={session.persona?.agent_name || "Rehearse.A! Interviewer"}
                    sizeClass="h-40 w-40 sm:h-44 sm:w-44"
                    roundedClass="rounded-[36px]"
                    className={cn(
                      "border-white/40 bg-slate-900 shadow-2xl transition-all duration-500",
                      angerLevel >= 3
                        ? "ring-4 ring-rose-500"
                        : angerLevel === 2
                        ? "ring-4 ring-orange-500/90"
                        : angerLevel === 1
                        ? "ring-4 ring-amber-400/80"
                        : voice.speaking
                        ? "ring-4 ring-cyan-400/65"
                        : voice.listening
                        ? "ring-4 ring-emerald-400/65"
                        : voice.synthesizing
                        ? "ring-4 ring-amber-300/55"
                        : ""
                    )}
                  />
                  {/* Progressive Red Anger Flush Overlay */}
                  {angerLevel > 0 && (
                    <>
                      <div
                        className={cn(
                          "pointer-events-none absolute inset-0 rounded-[36px] mix-blend-multiply transition-all duration-500",
                          angerLevel >= 3
                            ? "bg-gradient-to-t from-rose-700/80 via-red-600/55 to-rose-500/40"
                            : angerLevel === 2
                            ? "bg-gradient-to-t from-orange-700/55 via-rose-600/35 to-transparent"
                            : "bg-gradient-to-t from-amber-600/30 via-amber-500/15 to-transparent"
                        )}
                      />
                      <div
                        className={cn(
                          "pointer-events-none absolute inset-0 rounded-[36px] transition-all duration-500",
                          angerLevel >= 3
                            ? "bg-rose-600/30"
                            : angerLevel === 2
                            ? "bg-orange-500/15"
                            : "bg-amber-400/10"
                        )}
                      />
                    </>
                  )}
                </div>

                {/* Live Voice / Mood Status Badge overlapping bottom edge of 3D portrait */}
                <div className="absolute -bottom-3 left-1/2 z-20 -translate-x-1/2">
                  {angerLevel >= 3 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-700 px-3 py-1 text-[10px] font-extrabold uppercase text-white shadow-lg">
                      <AlertTriangle className="h-3 w-3" />
                      Furious · 3/3
                    </span>
                  ) : angerLevel === 2 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-orange-300 bg-orange-600 px-3 py-1 text-[10px] font-extrabold uppercase text-white shadow-lg">
                      <AlertTriangle className="h-3 w-3" />
                      Angry · 2/3
                    </span>
                  ) : angerLevel === 1 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-600 px-3 py-1 text-[10px] font-extrabold uppercase text-white shadow-lg">
                      Stern · 1/3
                    </span>
                  ) : voice.speaking ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/60 bg-slate-950/90 px-3 py-1 shadow-lg backdrop-blur-md">
                      {[0.45, 1, 0.6, 0.9, 0.5].map((h, idx) => (
                        <span
                          key={idx}
                          className="w-1 rounded-full bg-cyan-300 animate-pulse"
                          style={{
                            height: `${Math.round(h * 14)}px`,
                            animationDelay: `${idx * 100}ms`,
                            animationDuration: "600ms",
                          }}
                        />
                      ))}
                    </span>
                  ) : voice.synthesizing || sending ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-slate-950/90 px-3 py-1 text-[10px] font-bold text-amber-200 shadow-lg backdrop-blur-md">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Thinking
                    </span>
                  ) : voice.listening ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-950/90 px-3 py-1 text-[10px] font-bold text-emerald-200 shadow-lg backdrop-blur-md">
                      <Mic className="h-3 w-3 animate-pulse" />
                      Listening
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-slate-950/85 px-3 py-1 text-[10px] font-bold text-cyan-200 shadow-lg backdrop-blur-md">
                      <Radio className="h-3 w-3" />
                      Ready
                    </span>
                  )}
                </div>
              </div>
            </div>

            <p className="mt-6 text-lg font-extrabold tracking-tight">
              {session.persona?.agent_name
                ? `${session.persona.agent_name} · ${session.persona.name}`
                : "Rehearse.A! Interviewer"}
            </p>
            <p className="mt-1 text-xs font-medium text-cyan-200">
              {voice.synthesizing
                ? "Preparing natural voice response…"
                : voice.speaking
                ? "Speaking question aloud — listen closely…"
                : sending
                ? "Analyzing your voice answer & preparing follow-up…"
                : voice.listening
                ? handsFree
                  ? "Listening to your voice — pause ~2s to send automatically…"
                  : "Listening — click 'Send Voice' when finished…"
                : "Tap 'Speak Answer' to talk with your interviewer"}
            </p>

            {/* Saved-in-memory confirmation pill (no live text shown) */}
            <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-slate-200">
                Round {currentRound.round_number} · {currentRound.round_type.toUpperCase()}
              </span>
              <span className="rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                {savedTurnsCount} answer{savedTurnsCount === 1 ? "" : "s"} saved for analysis
              </span>
              {voice.liveFillerCount > 0 && (
                <span className="rounded-full border border-amber-400/30 bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-200">
                  {voice.liveFillerCount} filler{voice.liveFillerCount === 1 ? "" : "s"} detected
                </span>
              )}
            </div>

            {voice.autoplayBlocked && (
              <button
                type="button"
                onClick={() => voice.replayLast(lastMessageContent)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-cyan-400 px-4 py-1.5 text-xs font-bold text-slate-950 shadow-sm hover:bg-cyan-300"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Tap to enable AI voice
              </button>
            )}

            {/* Compact Webcam PiP anchored bottom-right inside Voice Stage */}
            <div className="absolute bottom-4 right-4 h-24 w-32 overflow-hidden rounded-xl border border-white/25 bg-slate-950 shadow-lg">
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-full w-full object-cover -scale-x-100"
              />
              {!camActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-slate-400">
                  <Camera className="h-4 w-4 opacity-60" />
                  <span className="text-[9px]">Cam Off</span>
                </div>
              )}
              {camActive && (
                <span
                  className={cn(
                    "absolute bottom-1 left-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold backdrop-blur-sm",
                    vision.faceCount >= 2 || vision.faceCount === 0
                      ? "bg-rose-900/85 text-rose-200"
                      : vision.lookingAway
                      ? "bg-amber-900/85 text-amber-200"
                      : "bg-black/65 text-emerald-300"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      vision.faceCount >= 2 || vision.faceCount === 0
                        ? "animate-pulse bg-rose-400"
                        : vision.lookingAway
                        ? "animate-pulse bg-amber-300"
                        : "bg-emerald-400"
                    )}
                  />
                  {vision.lookingAway
                    ? "Look Here"
                    : vision.faceCount >= 2
                    ? "2+ Faces"
                    : vision.faceCount === 0
                    ? "No Face"
                    : "Live"}
                </span>
              )}
            </div>
          </div>

          {/* Live MediaPipe Eye-Contact, Posture & Hand-Gesture HUD */}
          <div className="liquid-glass rounded-[20px] p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Live Soft-Skill Vision</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold",
                    vision.engine === "mediapipe"
                      ? "bg-emerald-100 text-emerald-700"
                      : vision.engine === "initializing"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  {vision.engine === "mediapipe"
                    ? "MediaPipe AI"
                    : vision.engine === "initializing"
                    ? "Loading AI…"
                    : vision.engine === "fallback"
                    ? "Basic Check"
                    : "Standby"}
                </span>
              </div>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                  vision.lookingAway || vision.faceCount === 0 || vision.faceCount >= 2
                    ? "bg-rose-100 text-rose-700"
                    : vision.slouching
                    ? "bg-amber-100 text-amber-700"
                    : "bg-emerald-50 text-emerald-700"
                )}
              >
                {vision.statusLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: "Eye Contact", val: vision.eyeContact, icon: Eye, warn: vision.lookingAway, bar: "bg-indigo-600" },
                { label: "Posture", val: vision.posture, icon: UserCheck, warn: vision.slouching, bar: "bg-cyan-600" },
                {
                  label: vision.handsDetected > 0 ? `Gestures (${vision.handsDetected}h)` : "Gestures",
                  val: vision.gestures,
                  icon: Hand,
                  warn: false,
                  bar: "bg-emerald-600",
                },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.label}
                    className={cn(
                      "rounded-xl border p-2.5 transition",
                      m.warn ? "border-amber-300 bg-amber-50/80" : "border-white/70 bg-white/65"
                    )}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <Icon className="h-3 w-3 text-slate-500" />
                        <span className="truncate">{m.label}</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {camActive && vision.engine !== "initializing" ? `${m.val}%` : "—"}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={cn("h-full rounded-full transition-all duration-300", m.warn ? "bg-amber-500" : m.bar)}
                        style={{ width: `${camActive ? m.val : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-600">{vision.tip}</p>
          </div>

          {/* Pure Voice Control Bar (NO text box / NO live transcript conversion) */}
          <div className="liquid-glass space-y-3 rounded-[22px] p-4">
            {voice.silenceRemainingMs !== null && voice.silenceRemainingMs > 0 && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-[11px]">
                <div className="flex flex-1 items-center gap-2.5">
                  <span className="whitespace-nowrap font-semibold text-emerald-800">
                    Sending voice reply in {(voice.silenceRemainingMs / 1000).toFixed(1)}s…
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-200/70">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-100"
                      style={{ width: `${Math.min(100, (voice.silenceRemainingMs / 2200) * 100)}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={voice.cancelAutoSubmit}
                  className="rounded-md bg-white px-2 py-0.5 font-bold text-emerald-700 shadow-xs hover:bg-emerald-100"
                >
                  Keep Talking
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {voice.supported ? (
                  <>
                    <button
                      type="button"
                      onClick={voice.listening ? voice.stopListening : voice.startListening}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition",
                        voice.listening
                          ? "bg-rose-600 text-white shadow-sm"
                          : "bg-indigo-600 text-white hover:bg-indigo-700"
                      )}
                    >
                      {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      {voice.listening ? "Stop Listening" : "Speak Answer"}
                    </button>

                    <button
                      type="button"
                      onClick={handleSendVoiceNow}
                      disabled={sending || !hasCapturedSpeech}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-45"
                    >
                      {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                      Send Voice
                    </button>

                    <button
                      type="button"
                      onClick={() => setHandsFree((prev) => !prev)}
                      title="When ON, the mic opens automatically after the AI speaks and sends after a 2s pause."
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition",
                        handsFree
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      )}
                    >
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full",
                          handsFree ? "animate-pulse bg-emerald-500" : "bg-slate-400"
                        )}
                      />
                      Hands-Free {handsFree ? "ON" : "OFF"}
                    </button>
                  </>
                ) : (
                  <span className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                    Please open this room in Chrome or Edge for real-time voice-to-voice interviews.
                  </span>
                )}
              </div>

              {session.current_round < 3 ? (
                <button
                  type="button"
                  onClick={handleAdvanceRound}
                  disabled={advancing}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition",
                    suggestAdvance
                      ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  )}
                >
                  {advancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                  Next Round
                </button>
              ) : (
                suggestAdvance && (
                  <button
                    type="button"
                    onClick={handleFinishSession}
                    disabled={finishing}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Finish &amp; Generate Scorecard
                  </button>
                )
              )}
            </div>

            <p className="text-[11px] text-slate-500">
              Pure voice-to-voice mode — live text is hidden so it feels like a real interview. Your full conversation is saved securely to power your Scorecard, Weakness Detector, Answer Improvement Lab, AI Coach memory &amp; adaptive upskilling.
            </p>
          </div>
        </div>

        {/* Right: Round 1 Technical Blank Live Coding Editor OR Round 2/3 Tips & Proctoring */}
        {isTechRound && currentRound.coding_prompt ? (
          <LiveCodeEditor
            roundId={currentRound.id}
            prompt={currentRound.coding_prompt}
            timeLeftSec={techTimeLeftSec}
            timeLimitMin={techTimeLimitMin}
          />
        ) : (
          <div className="flex flex-col gap-4 lg:col-span-2">
            <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
              <h3 className="text-sm font-bold text-slate-900">
                {session.current_round === 2 ? "HR Round Tips" : "Managerial Round Tips"}
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600">
                {session.current_round === 2 ? (
                  <>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">Use STAR:</span> Situation → Task → Action → measurable Result.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">Pause cleanly:</span> Take a silent 1-second breath instead of saying &quot;um&quot; or &quot;basically&quot;.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">Stay crisp:</span> Aim for 45–90 seconds per spoken answer.
                    </li>
                  </>
                ) : (
                  <>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">Lead with safety:</span> Rollback first during outages, then investigate root cause.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">State trade-offs:</span> Mention latency, cost, and reliability clearly.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <span className="font-bold text-slate-900">Think like an owner:</span> Connect your decisions to user and business impact.
                    </li>
                  </>
                )}
              </ul>
            </div>

            <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
              <h3 className="text-sm font-bold text-slate-900">Proctoring Status</h3>
              <p className="mt-1 text-xs text-slate-500">
                Monitoring tab switches, window focus loss, fullscreen exits, and screen-share stops.
              </p>
              <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="text-slate-600">Alerts recorded</span>
                  <span className={proctor.eventCount > 0 ? "text-amber-600" : "text-emerald-600"}>
                    {proctor.eventCount}
                  </span>
                </div>
                <div className="mt-1 flex justify-between font-semibold">
                  <span className="text-slate-600">Current Integrity Score</span>
                  <span className="font-mono text-slate-900">{session.integrity_score}%</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
