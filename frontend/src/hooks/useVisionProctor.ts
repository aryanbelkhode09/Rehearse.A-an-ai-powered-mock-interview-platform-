"use client";

import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { ProctoringEventType } from "@/hooks/useProctoring";
import {
  ema,
  evaluateVisionLandmarks,
  type Point3D,
  type PrevHandState,
} from "@/lib/visionScoring";

export interface LiveVisionMetrics {
  engine: "initializing" | "mediapipe" | "fallback" | "off";
  faceCount: number;
  eyeContact: number;
  posture: number;
  gestures: number;
  lookingAway: boolean;
  slouching: boolean;
  handsDetected: number;
  yawDeg: number;
  pitchDeg: number;
  statusLabel: string;
  tip: string;
}

interface UseVisionProctorOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  sessionId: string | undefined;
  enabled: boolean;
  onAlert?: (
    eventType: ProctoringEventType,
    severity: "info" | "warning" | "critical",
    message: string
  ) => void;
}

const DEFAULT_METRICS: LiveVisionMetrics = {
  engine: "off",
  faceCount: 0,
  eyeContact: 0,
  posture: 0,
  gestures: 0,
  lookingAway: false,
  slouching: false,
  handsDetected: 0,
  yawDeg: 0,
  pitchDeg: 0,
  statusLabel: "Camera standby",
  tip: "Keep your face centered, shoulders upright, and gaze toward the camera.",
};

const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export function useVisionProctor({
  videoRef,
  sessionId,
  enabled,
  onAlert,
}: UseVisionProctorOptions): LiveVisionMetrics {
  const [metrics, setMetrics] = useState<LiveVisionMetrics>(DEFAULT_METRICS);
  const onAlertRef = useRef(onAlert);

  useEffect(() => {
    onAlertRef.current = onAlert;
  }, [onAlert]);

  useEffect(() => {
    if (!enabled || !sessionId) {
      setMetrics(DEFAULT_METRICS);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let faceLandmarker: { detectForVideo: (v: HTMLVideoElement, t: number) => { faceLandmarks?: Point3D[][] }; close?: () => void } | null = null;
    let poseLandmarker: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks?: Point3D[][] }; close?: () => void } | null = null;
    let handLandmarker: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks?: Point3D[][] }; close?: () => void } | null = null;
    let mode: "mediapipe" | "fallback" = "fallback";

    // Rolling trackers + EMA smoothing
    let missingStreak = 0;
    let multiFaceStreak = 0;
    let lookingAwayStreak = 0;
    let lastAlertAt: Record<string, number> = {};
    let prevHandState: PrevHandState | null = null;
    let smoothEye: number | null = null;
    let smoothPosture: number | null = null;
    let smoothGesture: number | null = null;
    let prevCanvasFrame: Uint8ClampedArray | null = null;

    // 15s window accumulator for auto-saving to backend scorecard
    let windowStartSec = 0;
    let elapsedSec = 0;
    let samples: Array<{
      eye: number;
      posture: number;
      gesture: number;
      faceOk: number;
      yaw: number;
      pitch: number;
      roll: number;
    }> = [];

    const offscreen = document.createElement("canvas");
    offscreen.width = 160;
    offscreen.height = 120;
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true });

    const fireAlert = (
      key: string,
      eventType: ProctoringEventType,
      severity: "warning" | "critical",
      message: string,
      cooldownMs = 8000
    ) => {
      const now = Date.now();
      if (now - (lastAlertAt[key] || 0) < cooldownMs) return;
      lastAlertAt[key] = now;
      onAlertRef.current?.(eventType, severity, message);
    };

    const flushWindowIfReady = () => {
      if (samples.length < 10) return;
      const n = samples.length;
      const avg = (fn: (s: (typeof samples)[0]) => number) =>
        Math.round((samples.reduce((a, b) => a + fn(b), 0) / n) * 10) / 10;
      const start = windowStartSec;
      const end = elapsedSec;
      windowStartSec = elapsedSec;
      const payload = {
        window_start_sec: start,
        window_end_sec: Math.max(start + 5, end),
        eye_contact_pct: avg((s) => s.eye),
        posture_score: avg((s) => s.posture),
        gesture_score: avg((s) => s.gesture),
        face_detected_pct: avg((s) => s.faceOk),
        head_pose_avg: {
          yaw: avg((s) => s.yaw),
          pitch: avg((s) => s.pitch),
          roll: avg((s) => s.roll),
        },
      };
      samples = [];

      void apiRequest(`/interviews/sessions/${sessionId}/soft-skills`, {
        method: "POST",
        body: JSON.stringify(payload),
      }).catch(() => {
        // ignore transient network errors
      });
    };

    const initModels = async () => {
      setMetrics((m) => ({ ...m, engine: "initializing", statusLabel: "Loading Vision AI…" }));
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

        if (cancelled) {
          face?.close?.();
          pose?.close?.();
          hand?.close?.();
          return;
        }
        faceLandmarker = face;
        poseLandmarker = pose;
        handLandmarker = hand;
        mode = "mediapipe";
      } catch {
        mode = "fallback";
      }

      if (cancelled) return;

      const tick = () => {
        const video = videoRef.current;
        if (cancelled || !video || video.readyState < 2) return;
        elapsedSec += 1;
        const ts = performance.now();

        if (mode === "mediapipe" && faceLandmarker) {
          try {
            const faces = faceLandmarker.detectForVideo(video, ts).faceLandmarks || [];
            const poses = poseLandmarker ? poseLandmarker.detectForVideo(video, ts).landmarks || [] : [];
            const hands = handLandmarker ? handLandmarker.detectForVideo(video, ts).landmarks || [] : [];

            const { evaluation, nextHandState } = evaluateVisionLandmarks(
              faces,
              poses,
              hands,
              prevHandState
            );
            prevHandState = nextHandState;

            // EMA smoothing for jitter-free accurate live gauges
            smoothEye = ema(smoothEye, evaluation.eyeContact, 0.35);
            smoothPosture = ema(smoothPosture, evaluation.posture, 0.32);
            smoothGesture = ema(smoothGesture, evaluation.gestures, 0.35);

            const eyeRounded = Math.round(smoothEye);
            const posRounded = Math.round(smoothPosture);
            const gesRounded = Math.round(smoothGesture);

            if (evaluation.faceCount === 0) {
              missingStreak += 1;
              multiFaceStreak = 0;
              lookingAwayStreak = 0;
              if (missingStreak >= 3) {
                fireAlert(
                  "face_missing",
                  "face_missing",
                  "warning",
                  "Warning: No face detected in camera! Please stay centered in the frame."
                );
              }
            } else if (evaluation.faceCount >= 2) {
              missingStreak = 0;
              multiFaceStreak += 1;
              lookingAwayStreak = 0;
              if (multiFaceStreak >= 2) {
                fireAlert(
                  "multiple_faces",
                  "multiple_faces",
                  "critical",
                  "Critical Alert: Multiple faces detected in the camera frame!"
                );
              }
            } else if (evaluation.lookingAway) {
              missingStreak = 0;
              multiFaceStreak = 0;
              lookingAwayStreak += 1;
              if (lookingAwayStreak >= 2) {
                const dirText =
                  evaluation.lookingDirection === "down"
                    ? "down"
                    : evaluation.lookingDirection === "up"
                    ? "up"
                    : "to the side";
                fireAlert(
                  "looking_away",
                  "looking_away",
                  "warning",
                  `Eye-Contact Warning: You are looking ${dirText}. Please keep your eyes on the camera!`
                );
              }
            } else {
              missingStreak = 0;
              multiFaceStreak = 0;
              lookingAwayStreak = 0;
            }

            samples.push({
              eye: eyeRounded,
              posture: posRounded,
              gesture: gesRounded,
              faceOk: evaluation.faceDetectedPct,
              yaw: evaluation.yawDeg,
              pitch: evaluation.pitchDeg,
              roll: evaluation.rollDeg,
            });
            flushWindowIfReady();

            setMetrics({
              engine: "mediapipe",
              faceCount: evaluation.faceCount,
              eyeContact: eyeRounded,
              posture: posRounded,
              gestures: gesRounded,
              lookingAway: evaluation.lookingAway,
              slouching: evaluation.slouching,
              handsDetected: evaluation.handsDetected,
              yawDeg: evaluation.yawDeg,
              pitchDeg: evaluation.pitchDeg,
              statusLabel: evaluation.statusLabel,
              tip: evaluation.tip,
            });
            return;
          } catch {
            // Fall through to lightweight check on transient error
          }
        }

        // Offline fallback (if CDN blocked)
        if (offCtx) {
          offCtx.drawImage(video, 0, 0, 160, 120);
          const frame = offCtx.getImageData(0, 0, 160, 120).data;
          let sum = 0;
          let cnt = 0;
          for (let y = 20; y < 95; y += 2) {
            for (let x = 45; x < 115; x += 2) {
              const i = (y * 160 + x) * 4;
              sum += 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2];
              cnt++;
            }
          }
          const avg = sum / Math.max(1, cnt);
          let motion = 0;
          if (prevCanvasFrame && prevCanvasFrame.length === frame.length) {
            for (let i = 0; i < frame.length; i += 16) {
              if (Math.abs(frame[i] - prevCanvasFrame[i]) > 35) motion++;
            }
          }
          prevCanvasFrame = new Uint8ClampedArray(frame);
          const wellLit = avg > 38 && avg < 235;
          const eye = wellLit ? 82 : 55;
          const posture = wellLit ? 84 : 60;
          const gesture = motion > 30 ? 84 : 72;
          samples.push({ eye, posture, gesture, faceOk: wellLit ? 95 : 50, yaw: 0, pitch: 0, roll: 0 });
          flushWindowIfReady();
          setMetrics({
            engine: "fallback",
            faceCount: wellLit ? 1 : 0,
            eyeContact: eye,
            posture,
            gestures: gesture,
            lookingAway: false,
            slouching: false,
            handsDetected: 0,
            yawDeg: 0,
            pitchDeg: 0,
            statusLabel: wellLit ? "Monitoring (Basic)" : "Low Lighting",
            tip: wellLit
              ? "Basic camera check active. Enable internet access for full MediaPipe landmark tracking."
              : "Increase front lighting so the camera can track your framing clearly.",
          });
        }
      };

      timerId = window.setInterval(tick, 1000);
    };

    void initModels();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      flushWindowIfReady();
      faceLandmarker?.close?.();
      poseLandmarker?.close?.();
      handLandmarker?.close?.();
    };
  }, [enabled, sessionId, videoRef]);

  return metrics;
}
