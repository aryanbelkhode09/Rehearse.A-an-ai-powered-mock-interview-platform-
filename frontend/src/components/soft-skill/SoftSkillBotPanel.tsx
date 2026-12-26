"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Eye,
  Hand,
  Loader2,
  Save,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  ema,
  evaluateVisionLandmarks,
  type Point3D,
  type PrevHandState,
} from "@/lib/visionScoring";

interface SoftSkillBotPanelProps {
  sessionId?: string;
  onSaved?: () => void;
}

const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function SoftSkillBotPanel({ sessionId, onSaved }: SoftSkillBotPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const modelsRef = useRef<{
    face: { detectForVideo: (v: HTMLVideoElement, t: number) => { faceLandmarks?: Point3D[][] }; close?: () => void } | null;
    pose: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks?: Point3D[][] }; close?: () => void } | null;
    hand: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks?: Point3D[][] }; close?: () => void } | null;
  }>({ face: null, pose: null, hand: null });
  const prevHandRef = useRef<PrevHandState | null>(null);
  const smoothRef = useRef<{ eye: number | null; posture: number | null; gesture: number | null }>({
    eye: null,
    posture: null,
    gesture: null,
  });
  const headPoseRef = useRef<{ yaw: number; pitch: number; roll: number }>({
    yaw: 0,
    pitch: 0,
    roll: 0,
  });
  const mountedRef = useRef(true);

  const [active, setActive] = useState(false);
  const [engine, setEngine] = useState<"idle" | "loading" | "mediapipe" | "fallback">("idle");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  const [metrics, setMetrics] = useState({
    eyeContact: 0,
    posture: 0,
    gestures: 0,
    faceDetected: 0,
    lookingAway: false,
    slouching: false,
    handsDetected: 0,
    gestureState: "neutral",
    yawDeg: 0,
    pitchDeg: 0,
    shoulderTiltDeg: 0,
    statusLabel: "Camera standby",
    tip: "Start the camera for real-time MediaPipe tracking of eye contact (iris & head pose), posture (shoulder alignment & slouching), and hand gestures.",
  });

  const drawLandmarks = (
    faces: Point3D[][],
    poses: Point3D[][],
    hands: Point3D[][],
    lookingAway: boolean,
    slouching: boolean
  ) => {
    const canvas = overlayCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const cw = video.videoWidth || 640;
    const ch = video.videoHeight || 480;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);

    // Draw mirrored to match -scale-x-100 video element
    const mx = (x: number) => (1 - x) * cw;
    const my = (y: number) => y * ch;

    // 1. Pose shoulder line & vertical center guide
    const p = poses[0];
    if (p && p.length > 12) {
      const lSh = p[11];
      const rSh = p[12];
      const nose = p[0];
      const midX = (mx(lSh.x) + mx(rSh.x)) / 2;
      const midY = (my(lSh.y) + my(rSh.y)) / 2;
      const lineColor = slouching ? "#f59e0b" : "#06b6d4";

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx(lSh.x), my(lSh.y));
      ctx.lineTo(mx(rSh.x), my(rSh.y));
      ctx.stroke();

      // Spine / neck axis
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(mx(nose.x), my(nose.y));
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of [lSh, rSh]) {
        ctx.fillStyle = lineColor;
        ctx.beginPath();
        ctx.arc(mx(pt.x), my(pt.y), 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Iris & gaze tracking markers
    const lm = faces[0];
    if (lm) {
      const gazeColor = lookingAway ? "#f43f5e" : "#10b981";
      // Subtle nose dot
      const nose = lm[1];
      ctx.fillStyle = gazeColor;
      ctx.beginPath();
      ctx.arc(mx(nose.x), my(nose.y), 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Both iris centers (468 & 473)
      if (lm.length > 473) {
        for (const irisIdx of [468, 473]) {
          const iris = lm[irisIdx];
          ctx.strokeStyle = gazeColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(mx(iris.x), my(iris.y), 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(mx(iris.x), my(iris.y), 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 3. Hand skeleton overlays
    for (const handLm of hands) {
      ctx.strokeStyle = "rgba(129, 140, 248, 0.9)";
      ctx.lineWidth = 2.2;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = handLm[a];
        const pb = handLm[b];
        if (!pa || !pb) continue;
        ctx.beginPath();
        ctx.moveTo(mx(pa.x), my(pa.y));
        ctx.lineTo(mx(pb.x), my(pb.y));
        ctx.stroke();
      }
      for (const pt of handLm) {
        ctx.fillStyle = "#22d3ee";
        ctx.beginPath();
        ctx.arc(mx(pt.x), my(pt.y), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const stopCamera = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    modelsRef.current.face?.close?.();
    modelsRef.current.pose?.close?.();
    modelsRef.current.hand?.close?.();
    modelsRef.current = { face: null, pose: null, hand: null };
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = overlayCanvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    prevHandRef.current = null;
    smoothRef.current = { eye: null, posture: null, gesture: null };
    setActive(false);
    setEngine("idle");
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, []);

  const runTick = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const { face, pose, hand } = modelsRef.current;
    if (!face) return;

    try {
      const ts = performance.now();
      const faces = face.detectForVideo(video, ts).faceLandmarks || [];
      const poses = pose ? pose.detectForVideo(video, ts).landmarks || [] : [];
      const hands = hand ? hand.detectForVideo(video, ts).landmarks || [] : [];

      const { evaluation, nextHandState } = evaluateVisionLandmarks(
        faces,
        poses,
        hands,
        prevHandRef.current
      );
      prevHandRef.current = nextHandState;

      smoothRef.current.eye = ema(smoothRef.current.eye, evaluation.eyeContact, 0.35);
      smoothRef.current.posture = ema(smoothRef.current.posture, evaluation.posture, 0.32);
      smoothRef.current.gesture = ema(smoothRef.current.gesture, evaluation.gestures, 0.35);
      headPoseRef.current = {
        yaw: evaluation.yawDeg,
        pitch: evaluation.pitchDeg,
        roll: evaluation.rollDeg,
      };

      drawLandmarks(faces, poses, hands, evaluation.lookingAway, evaluation.slouching);

      setElapsedSec((s) => s + 1);
      setMetrics({
        eyeContact: Math.round(smoothRef.current.eye),
        posture: Math.round(smoothRef.current.posture),
        gestures: Math.round(smoothRef.current.gesture),
        faceDetected: evaluation.faceDetectedPct,
        lookingAway: evaluation.lookingAway,
        slouching: evaluation.slouching,
        handsDetected: evaluation.handsDetected,
        gestureState: evaluation.gestureState,
        yawDeg: evaluation.yawDeg,
        pitchDeg: evaluation.pitchDeg,
        shoulderTiltDeg: evaluation.shoulderTiltDeg,
        statusLabel: evaluation.statusLabel,
        tip: evaluation.tip,
      });
    } catch {
      // ignore single transient frame errors
    }
  };

  const startCamera = async () => {
    setError("");
    setSavedNotice("");
    setEngine("loading");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
      setElapsedSec(0);

      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);
        const [face, pose, hand] = await Promise.all([
          vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "GPU" },
            runningMode: "VIDEO",
            numFaces: 2,
          }).catch(() =>
            vision.FaceLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "CPU" },
              runningMode: "VIDEO",
              numFaces: 2,
            })
          ),
          vision.PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            numPoses: 1,
          }).catch(() => null),
          vision.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            numHands: 2,
          }).catch(() => null),
        ]);

        if (!mountedRef.current) {
          face?.close?.();
          pose?.close?.();
          hand?.close?.();
          return;
        }
        modelsRef.current = { face, pose, hand };
        setEngine("mediapipe");
        // Fast ~4 FPS overlay tracking for smooth eye, shoulder & hand feedback
        timerRef.current = setInterval(runTick, 250);
      } catch {
        setEngine("fallback");
        setError(
          "Could not load MediaPipe AI vision models (check internet connection). Please retry when online."
        );
      }
    } catch {
      setEngine("idle");
      setError(
        "Webcam access was blocked or unavailable. Allow camera permission in your browser to use the Soft-Skill Bot."
      );
    }
  };

  const handleSaveSnapshot = async () => {
    if (!sessionId || !active || engine !== "mediapipe") return;
    setSaving(true);
    setSavedNotice("");
    try {
      await apiRequest(`/interviews/sessions/${sessionId}/soft-skills`, {
        method: "POST",
        body: JSON.stringify({
          window_start_sec: Math.max(0, Math.floor(elapsedSec / 4) - 20),
          window_end_sec: Math.max(10, Math.floor(elapsedSec / 4)),
          eye_contact_pct: metrics.eyeContact,
          posture_score: metrics.posture,
          gesture_score: metrics.gestures,
          face_detected_pct: metrics.faceDetected,
          head_pose_avg: headPoseRef.current,
        }),
      });
      setSavedNotice("Verified MediaPipe soft-skill window saved to this scorecard!");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save soft-skill window.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Soft-Skill Bot — MediaPipe Vision Coach
            </h2>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                engine === "mediapipe"
                  ? "bg-emerald-100 text-emerald-700"
                  : engine === "loading"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-slate-100 text-slate-600"
              )}
            >
              {engine === "mediapipe"
                ? "MediaPipe AI Live"
                : engine === "loading"
                ? "Loading Models…"
                : "478-pt Face · 33-pt Pose · 21-pt Hand"}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Real-time iris gaze, head pose (yaw/pitch/roll), shoulder alignment &amp; hand skeleton tracking — processed privately in your browser.
          </p>
        </div>
        <div className="flex gap-2">
          {!active ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
            >
              <Camera className="h-4 w-4" /> Start Soft-Skill Check
            </button>
          ) : (
            <>
              {sessionId && (
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  disabled={saving || engine !== "mediapipe"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Log to Scorecard
                </button>
              )}
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <CameraOff className="h-4 w-4" /> Stop
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> {savedNotice}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <div className="relative overflow-hidden rounded-2xl bg-slate-900 aspect-video lg:col-span-3">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-full w-full object-cover -scale-x-100"
          />
          <canvas
            ref={overlayCanvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
          {!active && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-slate-400">
              <Camera className="h-8 w-8 opacity-50" />
              <p className="text-xs font-medium">Camera standby</p>
            </div>
          )}
          {active && (
            <>
              <div
                className={cn(
                  "absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm",
                  metrics.lookingAway
                    ? "bg-rose-950/80 text-rose-200"
                    : metrics.slouching
                    ? "bg-amber-950/80 text-amber-200"
                    : "bg-slate-950/70 text-emerald-300"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 animate-pulse rounded-full",
                    metrics.lookingAway
                      ? "bg-rose-400"
                      : metrics.slouching
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                  )}
                />
                {engine === "loading" ? "Loading Vision AI…" : metrics.statusLabel}
              </div>
              {engine === "mediapipe" && (
                <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-white/90">
                  <span className="rounded-md bg-black/60 px-2 py-0.5 backdrop-blur-sm">
                    Yaw {metrics.yawDeg}° · Pitch {metrics.pitchDeg}°
                  </span>
                  <span className="rounded-md bg-black/60 px-2 py-0.5 backdrop-blur-sm">
                    Tilt {metrics.shoulderTiltDeg}° · Hands {metrics.handsDetected}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-col justify-between gap-3 lg:col-span-2">
          <div className="space-y-3">
            {[
              {
                label: "Eye Contact (Iris + Pose)",
                val: metrics.eyeContact,
                icon: Eye,
                warn: metrics.lookingAway,
                color: "bg-indigo-600",
                sub: metrics.lookingAway ? "Looking away detected" : "Locked on lens",
              },
              {
                label: "Posture Alignment (33-pt)",
                val: metrics.posture,
                icon: UserCheck,
                warn: metrics.slouching,
                color: "bg-cyan-600",
                sub: metrics.slouching ? `Tilt ${metrics.shoulderTiltDeg}° — straighten up` : "Upright & centered",
              },
              {
                label: `Hand Gestures (${metrics.handsDetected}h)`,
                val: metrics.gestures,
                icon: Hand,
                warn: metrics.gestureState === "face_touch" || metrics.gestureState === "fidgeting",
                color: "bg-emerald-600",
                sub:
                  metrics.gestureState === "expressive"
                    ? "Natural expressive gestures"
                    : metrics.gestureState === "face_touch"
                    ? "Hand near face detected"
                    : metrics.gestureState === "fidgeting"
                    ? "Fast motion / fidgeting"
                    : metrics.gestureState === "steady"
                    ? "Calm visible hands"
                    : "Neutral baseline",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={cn(
                    "rounded-xl border p-3 transition",
                    item.warn
                      ? "border-amber-300 bg-amber-50/80"
                      : "border-slate-100 bg-slate-50"
                  )}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                      <Icon className="h-3.5 w-3.5 text-slate-500" />
                      {item.label}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {active && engine === "mediapipe" ? `${item.val}%` : "—"}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-200",
                        item.warn ? "bg-amber-500" : item.color
                      )}
                      style={{ width: `${active && engine === "mediapipe" ? item.val : 0}%` }}
                    />
                  </div>
                  {active && engine === "mediapipe" && (
                    <p className="mt-1 text-[10px] font-medium text-slate-500">{item.sub}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-xs leading-relaxed text-indigo-800">
            <span className="font-bold">Bot Tip: </span>
            {metrics.tip}
          </div>
        </div>
      </div>
    </div>
  );
}
