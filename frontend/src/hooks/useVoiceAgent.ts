"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetchAudio } from "@/lib/api";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type VoiceEngine = "edge-tts" | "browser" | "muted" | null;

export interface UseVoiceAgentOptions {
  personaId?: string;
  handsFree?: boolean;
  silenceMs?: number;
  busy?: boolean;
  onAutoSubmit?: (text: string) => void;
}

interface BrowserVoiceProfile {
  rate: number;
  pitch: number;
  preferredKeywords: string[];
  preferredLangs: string[];
}

const BROWSER_VOICE_PROFILES: Record<string, BrowserVoiceProfile> = {
  friendly_hr: {
    rate: 1.0,
    pitch: 1.08,
    preferredKeywords: ["neerja", "aria", "samantha", "heera", "zira", "jenny", "female"],
    preferredLangs: ["en-IN", "en-US", "en-GB"],
  },
  strict_recruiter: {
    rate: 1.08,
    pitch: 0.9,
    preferredKeywords: ["prabhat", "ravi", "guy", "daniel", "david", "male"],
    preferredLangs: ["en-IN", "en-GB", "en-US"],
  },
  senior_executive: {
    rate: 0.94,
    pitch: 0.86,
    preferredKeywords: ["ryan", "george", "daniel", "christopher", "oliver", "arthur", "male"],
    preferredLangs: ["en-GB", "en-US"],
  },
  startup_founder: {
    rate: 1.1,
    pitch: 1.02,
    preferredKeywords: ["andrew", "davis", "mark", "alex", "guy", "prabhat", "male"],
    preferredLangs: ["en-US", "en-IN", "en-GB"],
  },
};

const FILLERS = [
  "um",
  "uh",
  "like",
  "basically",
  "actually",
  "literally",
  "you know",
  "sort of",
  "kind of",
];

export function countFillerWords(text: string): number {
  const lower = text.toLowerCase();
  return FILLERS.reduce((acc, word) => {
    const regex = new RegExp(`\\b${word.replace(/\s+/g, "\\s+")}\\b`, "g");
    const matches = lower.match(regex);
    return acc + (matches ? matches.length : 0);
  }, 0);
}

function pickBrowserVoice(personaId: string): { voice: SpeechSynthesisVoice | null; profile: BrowserVoiceProfile } {
  const profile = BROWSER_VOICE_PROFILES[personaId] || BROWSER_VOICE_PROFILES.friendly_hr;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return { voice: null, profile };
  }
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (!voices.length) return { voice: null, profile };

  for (const kw of profile.preferredKeywords) {
    const match = voices.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return { voice: match, profile };
  }
  for (const lang of profile.preferredLangs) {
    const match = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    if (match) return { voice: match, profile };
  }
  return { voice: voices[0], profile };
}

function sanitizeForBrowserSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/#+\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function useVoiceAgent(options: UseVoiceAgentOptions = {}) {
  const {
    personaId = "friendly_hr",
    handsFree = false,
    silenceMs = 2200,
    busy = false,
    onAutoSubmit,
  } = options;

  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>(null);
  const [activeVoiceName, setActiveVoiceName] = useState<string>("");
  const [transcript, setTranscriptState] = useState("");
  const [interim, setInterim] = useState("");
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [silenceRemainingMs, setSilenceRemainingMs] = useState<number | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speakSeqRef = useRef(0);
  const autoListenTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const silenceTickRef = useRef<number | null>(null);
  const silenceDeadlineRef = useRef<number | null>(null);
  const lastSpokenTextRef = useRef<string>("");
  const manualStopRef = useRef(false);

  // Refs synced with latest props/state to avoid stale closures in async callbacks
  const personaIdRef = useRef(personaId);
  const handsFreeRef = useRef(handsFree);
  const silenceMsRef = useRef(silenceMs);
  const mutedRef = useRef(muted);
  const busyRef = useRef(busy);
  const supportedRef = useRef(supported);
  const onAutoSubmitRef = useRef(onAutoSubmit);
  const transcriptRef = useRef(transcript);
  const interimRef = useRef(interim);

  useEffect(() => {
    personaIdRef.current = personaId;
  }, [personaId]);
  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);
  useEffect(() => {
    silenceMsRef.current = silenceMs;
  }, [silenceMs]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);
  useEffect(() => {
    supportedRef.current = supported;
  }, [supported]);
  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
  }, [onAutoSubmit]);
  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);
  useEffect(() => {
    interimRef.current = interim;
  }, [interim]);

  const setTranscript = useCallback((value: string | ((prev: string) => string)) => {
    setTranscriptState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      transcriptRef.current = next;
      return next;
    });
  }, []);

  const clearSilenceTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (silenceTickRef.current !== null) {
      window.clearInterval(silenceTickRef.current);
      silenceTickRef.current = null;
    }
    silenceDeadlineRef.current = null;
    setSilenceRemainingMs(null);
  }, []);

  const clearAutoListenTimer = useCallback(() => {
    if (autoListenTimerRef.current !== null) {
      window.clearTimeout(autoListenTimerRef.current);
      autoListenTimerRef.current = null;
    }
  }, []);

  const revokeAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speakSeqRef.current += 1;
    clearAutoListenTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    revokeAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSynthesizing(false);
    setSpeaking(false);
  }, [clearAutoListenTimer, revokeAudio]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    clearSilenceTimers();
    clearAutoListenTimer();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore if already stopped
    }
    recognitionRef.current = null;
    setListening(false);
    setInterim("");
    interimRef.current = "";
  }, [clearAutoListenTimer, clearSilenceTimers]);

  const scheduleAutoSubmit = useCallback(() => {
    clearSilenceTimers();
    if (!handsFreeRef.current || busyRef.current) return;
    const waitMs = Math.max(1200, silenceMsRef.current);
    silenceDeadlineRef.current = Date.now() + waitMs;
    setSilenceRemainingMs(waitMs);

    silenceTickRef.current = window.setInterval(() => {
      if (silenceDeadlineRef.current === null) return;
      const rem = Math.max(0, silenceDeadlineRef.current - Date.now());
      setSilenceRemainingMs(rem);
    }, 100);

    silenceTimerRef.current = window.setTimeout(() => {
      const text = `${transcriptRef.current} ${interimRef.current}`.trim();
      clearSilenceTimers();
      if (!text || !handsFreeRef.current || busyRef.current || manualStopRef.current) {
        return;
      }
      manualStopRef.current = true;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setListening(false);
      setInterim("");
      interimRef.current = "";
      onAutoSubmitRef.current?.(text);
    }, waitMs);
  }, [clearSilenceTimers]);

  const startListening = useCallback(() => {
    if (typeof window === "undefined") return;
    // Barge-in: immediately silence AI before opening mic
    stopSpeaking();
    clearSilenceTimers();

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";
    manualStopRef.current = false;

    rec.onresult = (event) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += res[0].transcript + " ";
        } else {
          interimChunk += res[0].transcript;
        }
      }
      if (finalChunk) {
        setTranscript((prev) => `${prev} ${finalChunk}`.trim());
      }
      setInterim(interimChunk);
      interimRef.current = interimChunk;

      const combined = `${transcriptRef.current} ${interimChunk}`.trim();
      if (combined && handsFreeRef.current) {
        scheduleAutoSubmit();
      }
    };

    rec.onerror = (e) => {
      if (e.error === "no-speech" && handsFreeRef.current && !manualStopRef.current) {
        // Keep calm on harmless no-speech events; onend will settle cleanly
        return;
      }
      clearSilenceTimers();
      setListening(false);
    };

    rec.onend = () => {
      clearSilenceTimers();
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = rec;
    setStartedAtMs((prev) => prev ?? Date.now());
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [clearSilenceTimers, scheduleAutoSubmit, setTranscript, stopSpeaking]);

  const handleSpeechFinished = useCallback(
    (seq: number) => {
      if (seq !== speakSeqRef.current) return;
      setSpeaking(false);
      setSynthesizing(false);
      if (
        handsFreeRef.current &&
        !mutedRef.current &&
        !busyRef.current &&
        supportedRef.current
      ) {
        clearAutoListenTimer();
        // Short echo-guard pause so mic doesn't capture tail of AI audio
        autoListenTimerRef.current = window.setTimeout(() => {
          if (seq === speakSeqRef.current && handsFreeRef.current && !busyRef.current) {
            startListening();
          }
        }, 350);
      }
    },
    [clearAutoListenTimer, startListening]
  );

  const speakWithBrowser = useCallback(
    (text: string, targetPersonaId: string, seq: number, angerLevel = 0) => {
      if (seq !== speakSeqRef.current) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setSynthesizing(false);
        setSpeaking(false);
        return;
      }
      const lvl = Math.max(0, Math.min(3, Math.round(angerLevel)));
      window.speechSynthesis.cancel();
      const { voice, profile } = pickBrowserVoice(targetPersonaId);
      const utter = new SpeechSynthesisUtterance(sanitizeForBrowserSpeech(text));
      if (voice) {
        utter.voice = voice;
        setActiveVoiceName(voice.name);
      } else {
        setActiveVoiceName("System Voice");
      }
      utter.rate = Math.min(1.5, profile.rate + lvl * 0.08);
      utter.pitch = Math.max(0.55, profile.pitch - lvl * 0.08);
      utter.volume = 1;
      setVoiceEngine("browser");
      setSynthesizing(false);
      utter.onstart = () => {
        if (seq === speakSeqRef.current) setSpeaking(true);
      };
      utter.onend = () => handleSpeechFinished(seq);
      utter.onerror = () => handleSpeechFinished(seq);
      window.speechSynthesis.speak(utter);
    },
    [handleSpeechFinished]
  );

  const speak = useCallback(
    (text: string, overridePersonaId?: string, angerLevel = 0) => {
      const clean = text.trim();
      if (!clean) return;
      lastSpokenTextRef.current = clean;

      // Stop mic & any previous speech to avoid echo
      stopListening();
      stopSpeaking();
      setAutoplayBlocked(false);

      if (mutedRef.current) {
        setVoiceEngine("muted");
        return;
      }

      const seq = speakSeqRef.current;
      const targetPersona = overridePersonaId || personaIdRef.current;
      const lvl = Math.max(0, Math.min(3, Math.round(angerLevel)));
      const controller = new AbortController();
      abortRef.current = controller;
      setSynthesizing(true);

      apiFetchAudio(
        "/tts/speak",
        { text: clean, persona_id: targetPersona, anger_level: lvl },
        controller.signal
      )
        .then(async ({ blob, voice }) => {
          if (seq !== speakSeqRef.current || mutedRef.current) return;
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audioUrlRef.current = url;
          setVoiceEngine("edge-tts");
          setActiveVoiceName(voice || "Neural Voice");

          audio.onended = () => {
            revokeAudio();
            handleSpeechFinished(seq);
          };
          audio.onerror = () => {
            revokeAudio();
            speakWithBrowser(clean, targetPersona, seq, lvl);
          };

          setSynthesizing(false);
          setSpeaking(true);
          try {
            await audio.play();
          } catch (playErr) {
            revokeAudio();
            setSpeaking(false);
            if (playErr instanceof DOMException && playErr.name === "NotAllowedError") {
              setAutoplayBlocked(true);
            } else {
              speakWithBrowser(clean, targetPersona, seq, lvl);
            }
          }
        })
        .catch((err) => {
          if (seq !== speakSeqRef.current) return;
          if (err instanceof DOMException && err.name === "AbortError") return;
          // Automatic graceful fallback to browser speechSynthesis
          speakWithBrowser(clean, targetPersona, seq, lvl);
        });
    },
    [handleSpeechFinished, revokeAudio, speakWithBrowser, stopListening, stopSpeaking]
  );

  const replayLast = useCallback(
    (text?: string) => {
      const target = (text || lastSpokenTextRef.current || "").trim();
      if (!target) return;
      if (mutedRef.current) {
        setMuted(false);
        mutedRef.current = false;
      }
      speak(target);
    },
    [speak]
  );

  const cancelAutoSubmit = useCallback(() => {
    clearSilenceTimers();
  }, [clearSilenceTimers]);

  const resetTranscript = useCallback(() => {
    clearSilenceTimers();
    setTranscript("");
    setInterim("");
    interimRef.current = "";
    setStartedAtMs(null);
  }, [clearSilenceTimers, setTranscript]);

  // Detect STT support & preload voices + unmount cleanup
  useEffect(() => {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      setSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
      if ("speechSynthesis" in window) {
        // Warm up voice list on Chromium
        window.speechSynthesis.getVoices();
      }
    }
    return () => {
      speakSeqRef.current += 1;
      clearSilenceTimers();
      clearAutoListenTimer();
      abortRef.current?.abort();
      revokeAudio();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clearAutoListenTimer, clearSilenceTimers, revokeAudio]);

  // If user mutes mid-speech, cut audio right away
  useEffect(() => {
    if (muted) {
      stopSpeaking();
      setVoiceEngine("muted");
    }
  }, [muted, stopSpeaking]);

  const liveFillerCount = useMemo(
    () => countFillerWords(`${transcript} ${interim}`),
    [transcript, interim]
  );

  return {
    supported,
    listening,
    synthesizing,
    speaking,
    muted,
    setMuted,
    autoplayBlocked,
    voiceEngine,
    activeVoiceName,
    transcript,
    setTranscript,
    interim,
    startedAtMs,
    silenceRemainingMs,
    liveFillerCount,
    speak,
    replayLast,
    stopSpeaking,
    startListening,
    stopListening,
    cancelAutoSubmit,
    resetTranscript,
  };
}
