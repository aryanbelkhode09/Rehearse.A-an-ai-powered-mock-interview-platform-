"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Flame,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";

/**
 * Full-screen pinned (`fixed inset-0`) background video layer + hero copy overlay.
 * As the user scrolls, the video stays stuck in place while the Hero text scrolls
 * away and the frosted Feature Grid glides smoothly up OVER the video.
 */
export function CinematicHeroIntro() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasVideo, setHasVideo] = useState(true);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setPaused(false);
    } else {
      vid.pause();
      setPaused(true);
    }
  };

  const replayVideo = () => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    void vid.play();
    setPaused(false);
  };

  return (
    <>
      {/* Fixed full-screen background video (stays stuck while scrolling) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070b14]">
        {hasVideo && (
          <video
            ref={videoRef}
            src="/intro.mp4"
            autoPlay
            muted={muted}
            playsInline
            loop
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onError={() => setHasVideo(false)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Balanced readability scrim so both hero text & scrolling glass cards stay crisp */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(7,11,20,0.42) 0%, rgba(7,11,20,0.52) 55%, rgba(7,11,20,0.72) 100%)",
          }}
        />
      </div>

      {/* Scroll Layer 1: Hero Text & Buttons floating directly over the pinned video */}
      <section className="relative z-10 flex min-h-screen w-full items-center justify-center px-6 py-16 text-center">
        <div className="liquid-pop mx-auto max-w-5xl">
          <div className="liquid-glass-dark mx-auto mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-cyan-200">
            AI-Powered Mock Interview Prep
          </div>

          <h1 className="mx-auto max-w-4xl text-4xl font-extrabold tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] sm:text-6xl lg:leading-[1.08]">
            Ace every placement round with{" "}
            <span className="bg-gradient-to-r from-indigo-300 via-sky-200 to-cyan-300 bg-clip-text text-transparent">
              Rehearse.A!
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-200/95 drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] sm:text-lg">
            Upload your resume and target JD, step into a live 3-round AI voice
            mock interview with proctoring and soft-skill coaching, and get an
            actionable scorecard with personalized drills.
          </p>

          <div className="mt-10 flex w-full flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="/register"
              className="liquid-sheen spring-press inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/30 bg-gradient-to-r from-indigo-500 to-cyan-500 px-8 py-3.5 text-sm font-semibold text-white shadow-xl shadow-indigo-500/35 sm:w-auto"
            >
              Start Free Prep <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="liquid-glass-dark spring-press inline-flex w-full items-center justify-center gap-2 rounded-full px-8 py-3.5 text-sm font-semibold text-white hover:bg-white/15 sm:w-auto"
            >
              Try Demo Dashboard
            </Link>
          </div>

          <div className="mx-auto mt-12 flex max-w-3xl flex-wrap items-center justify-center gap-3 text-xs font-medium text-slate-200">
            <span className="liquid-glass-dark inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Privacy-first in-browser vision
            </span>
            <span className="liquid-glass-dark inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              Daily streaks &amp; adaptive XP
            </span>
            <span className="liquid-glass-dark inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
              <Award className="h-3.5 w-3.5 text-cyan-400" />
              Downloadable PDF scorecards
            </span>
          </div>
        </div>
      </section>

      {/* Minimal fixed Video Controls (bottom-right) */}
      {hasVideo && (
        <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            title={paused ? "Play video" : "Pause video"}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-white/15"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? "Play" : "Pause"}
          </button>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute video" : "Mute video"}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-white/15"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? "Unmute" : "Sound On"}
          </button>
          <button
            type="button"
            onClick={replayVideo}
            title="Replay intro video"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/60 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay
          </button>
        </div>
      )}
    </>
  );
}
