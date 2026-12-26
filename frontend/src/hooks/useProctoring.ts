"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";

export const MAX_PROCTOR_WARNINGS = 3;

export type ProctoringEventType =
  | "tab_switch"
  | "window_blur"
  | "fullscreen_exit"
  | "face_missing"
  | "multiple_faces"
  | "looking_away"
  | "screenshare_stopped";

const EVENT_LABELS: Record<ProctoringEventType, string> = {
  tab_switch: "Tab switch",
  window_blur: "Window focus lost",
  fullscreen_exit: "Fullscreen exit",
  face_missing: "No face detected in camera",
  multiple_faces: "Multiple faces detected",
  looking_away: "Looking away from camera",
  screenshare_stopped: "Screen sharing stopped",
};

interface UseProctoringOptions {
  sessionId: string | undefined;
  enabled: boolean;
  /** Only trigger fullscreen_exit warnings once candidate has actually entered fullscreen */
  strictFullscreenActive: boolean;
  maxWarnings?: number;
  onIntegrityUpdate?: (score: number, message: string) => void;
  onStrictViolation?: (eventType: ProctoringEventType, message: string) => void;
}

export function useProctoring({
  sessionId,
  enabled,
  strictFullscreenActive,
  maxWarnings = MAX_PROCTOR_WARNINGS,
  onIntegrityUpdate,
  onStrictViolation,
}: UseProctoringOptions) {
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [eventCount, setEventCount] = useState(0);
  const [warningCount, setWarningCount] = useState(0);

  const lastEventAtRef = useRef<Record<string, number>>({});
  const lastStrongEventAtRef = useRef<number>(0);
  const pausedUntilRef = useRef<number>(0);
  const warningCountRef = useRef<number>(0);
  const terminatedRef = useRef(false);

  // Keep callbacks & flags in refs so event listeners attach cleanly once
  const onIntegrityRef = useRef(onIntegrityUpdate);
  const onStrictViolationRef = useRef(onStrictViolation);
  const strictFsRef = useRef(strictFullscreenActive);
  const enabledRef = useRef(enabled);
  const sessionIdRef = useRef(sessionId);
  const maxWarningsRef = useRef(maxWarnings);

  useEffect(() => {
    onIntegrityRef.current = onIntegrityUpdate;
  }, [onIntegrityUpdate]);
  useEffect(() => {
    onStrictViolationRef.current = onStrictViolation;
  }, [onStrictViolation]);
  useEffect(() => {
    strictFsRef.current = strictFullscreenActive;
  }, [strictFullscreenActive]);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);
  useEffect(() => {
    maxWarningsRef.current = maxWarnings;
  }, [maxWarnings]);

  /** Temporarily suppress false positives during legitimate browser dialogs (e.g., screen picker). */
  const pauseMonitoring = useCallback((durationMs = 4000) => {
    pausedUntilRef.current = Math.max(pausedUntilRef.current, Date.now() + durationMs);
  }, []);

  const resumeMonitoring = useCallback(() => {
    pausedUntilRef.current = Date.now() + 350;
  }, []);

  const reportEvent = useCallback(
    async (
      eventType: ProctoringEventType,
      severity: "info" | "warning" | "critical" = "warning",
      metadata: Record<string, unknown> = {},
      force = false
    ) => {
      const sid = sessionIdRef.current;
      if (!sid || !enabledRef.current || terminatedRef.current) return;
      if (!force && Date.now() < pausedUntilRef.current) return;

      const now = Date.now();
      // Prevent window_blur from double-counting right after a tab_switch or fullscreen_exit
      if (eventType === "window_blur" && now - lastStrongEventAtRef.current < 1500) {
        return;
      }

      const cooldownMs =
        eventType === "tab_switch" || eventType === "fullscreen_exit" ? 1500 : 4000;
      const last = lastEventAtRef.current[eventType] || 0;
      if (!force && now - last < cooldownMs) return;
      lastEventAtRef.current[eventType] = now;
      if (eventType === "tab_switch" || eventType === "fullscreen_exit") {
        lastStrongEventAtRef.current = now;
      }

      const nextCount = warningCountRef.current + 1;
      warningCountRef.current = nextCount;
      setWarningCount(nextCount);
      setEventCount(nextCount);

      const limit = maxWarningsRef.current;
      const reachedLimit = nextCount >= limit;
      const label = EVENT_LABELS[eventType] || eventType.replaceAll("_", " ");
      const remaining = Math.max(0, limit - nextCount);

      const uiMessage = reachedLimit
        ? `Proctoring Limit Reached (${nextCount}/${limit} Warnings): ${label}. Your interview has been automatically submitted.`
        : `Warning ${nextCount}/${limit}: ${label} detected. ${remaining} warning${
            remaining === 1 ? "" : "s"
          } left before automatic submission.`;

      setWarningBanner(uiMessage);

      if (reachedLimit) {
        terminatedRef.current = true;
        onStrictViolationRef.current?.(eventType, uiMessage);
      }

      try {
        const res = await apiRequest<{
          integrity_score: number;
          warning_message: string;
        }>(`/interviews/sessions/${sid}/proctoring`, {
          method: "POST",
          body: JSON.stringify({
            event_type: eventType,
            severity: reachedLimit ? "critical" : severity,
            metadata: {
              ...metadata,
              warning_number: nextCount,
              max_warnings: limit,
              auto_submitted: reachedLimit,
            },
          }),
        });
        onIntegrityRef.current?.(res.integrity_score, uiMessage);
        if (!reachedLimit) {
          window.setTimeout(() => {
            setWarningBanner((prev) => (prev === uiMessage ? null : prev));
          }, 6500);
        }
      } catch {
        // ignore transient network errors
      }
    },
    []
  );

  useEffect(() => {
    if (!enabled || !sessionId) return;

    const handleVisibility = () => {
      if (document.hidden && !terminatedRef.current) {
        void reportEvent("tab_switch", "warning", { reason: "tab_switch" });
      }
    };

    const handleFullscreen = () => {
      if (!document.fullscreenElement && strictFsRef.current && !terminatedRef.current) {
        void reportEvent("fullscreen_exit", "warning", { reason: "fullscreen_exit" });
      }
    };

    const handleBlur = () => {
      if (Date.now() < pausedUntilRef.current || terminatedRef.current) return;
      void reportEvent("window_blur", "warning", { reason: "window_blur" });
    };

    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("fullscreenchange", handleFullscreen);
    window.addEventListener("blur", handleBlur);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("fullscreenchange", handleFullscreen);
      window.removeEventListener("blur", handleBlur);
    };
  }, [enabled, sessionId, reportEvent]);

  return {
    warningBanner,
    dismissWarning: () => setWarningBanner(null),
    eventCount,
    warningCount,
    maxWarnings,
    reportEvent,
    pauseMonitoring,
    resumeMonitoring,
  };
}
