"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  Hand,
  Loader2,
  MessageSquareText,
  Play,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SoftSkillBotPanel } from "@/components/soft-skill/SoftSkillBotPanel";
import { AnswerImprovementLab } from "@/components/reports/AnswerImprovementLab";
import { InterviewReplayPlayer } from "@/components/reports/InterviewReplayPlayer";
import { ApiError, apiDownloadPdf, apiRequest } from "@/lib/api";
import { deleteInterviewRecording } from "@/lib/interviewRecordingStore";
import { cn, getScoreBadgeClasses } from "@/lib/utils";
import type { InterviewReport } from "@/types/api";

export default function InterviewScorecardDetailPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = params?.sessionId;
  const violationParam = searchParams.get("violation");
  const shouldAutoReplay = searchParams.get("replay") === "1";

  const [report, setReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [replaySignal, setReplaySignal] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!sessionId) return;
    try {
      const data = await apiRequest<InterviewReport>(`/interviews/sessions/${sessionId}/report`);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scorecard.");
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!loading && report && shouldAutoReplay) {
      const el = document.getElementById("replay");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      setReplaySignal((n) => n + 1);
    }
  }, [loading, report, shouldAutoReplay]);

  const handleReplayClick = () => {
    const el = document.getElementById("replay");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    setReplaySignal((n) => n + 1);
  };

  const handleDelete = async () => {
    if (!report) return;
    const ok = window.confirm(
      `Delete the "${report.role_title}" mock interview scorecard and its replay data? This cannot be undone.`
    );
    if (!ok) return;
    setDeleting(true);
    try {
      await apiRequest(`/interviews/sessions/${report.id}`, { method: "DELETE" });
      await deleteInterviewRecording(report.id);
      router.push("/reports");
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await deleteInterviewRecording(report.id);
        router.push("/reports");
      } else {
        setError(err instanceof Error ? err.message : "Could not delete interview.");
        setDeleting(false);
      }
    }
  };

  const handleDownloadPdf = async () => {
    if (!report) return;
    setDownloading(true);
    try {
      await apiDownloadPdf(
        `/interviews/sessions/${report.id}/report/pdf`,
        `RehearseA_Scorecard_${report.role_title.replace(/\s+/g, "_")}.pdf`
      );
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-80 items-center justify-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm">Loading Rehearse.A! Scorecard…</span>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {error || "Report not found."}
      </div>
    );
  }

  const timelineChartData = report.soft_skill_timeline.map((m, idx) => ({
    label: `W${idx + 1}`,
    eye: m.eye_contact_pct,
    posture: m.posture_score,
    gestures: m.gesture_score,
  }));

  const soft = report.soft_skill_summary || {};
  const autoSubmittedEvent =
    violationParam ||
    report.proctoring_events.find(
      (ev) => ev.severity === "critical"
    )?.event_type;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {autoSubmittedEvent && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-800 shadow-xs">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="text-sm font-extrabold">
              Warning: Interview Auto-Submitted After 3 Proctoring Warnings (Last:{" "}
              {autoSubmittedEvent.replaceAll("_", " ")})
            </p>
            <p className="mt-0.5 text-xs text-rose-700">
              Our proctoring engine recorded 3 warnings during your live session (final trigger:{" "}
              {autoSubmittedEvent.replaceAll("_", " ")}) and automatically submitted the interview to maintain integrity.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Scorecards
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {report.role_title} — Scorecard
          </h1>
          <p className="text-xs text-slate-500">
            Session Date: {new Date(report.created_at).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReplayClick}
            className="spring-press inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100"
          >
            <Play className="h-4 w-4" />
            Replay Interview
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:opacity-95 disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download Rehearse.A! PDF
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            title="Delete this mock interview"
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
          >
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Delete
          </button>
        </div>
      </div>

      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-cyan-200">
              Rehearse.A! Official Evaluation Report
            </span>
            <h2 className="mt-3 text-3xl font-extrabold">
              Overall Readiness:{" "}
              <span className="text-cyan-300">{report.overall_score ?? 0}</span>
              <span className="text-lg text-slate-400"> /100</span>
            </h2>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Proctoring Integrity Score: {report.integrity_score}%
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Technical", val: report.technical_score },
              { label: "Communication", val: report.communication_score },
              { label: "Clarity", val: report.clarity_score },
              { label: "Confidence", val: report.confidence_score },
            ].map((axis) => (
              <div
                key={axis.label}
                className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-center backdrop-blur-sm"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  {axis.label}
                </p>
                <p className="mt-1 text-2xl font-extrabold text-white">{axis.val ?? "—"}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recorded Interview Replay synchronized with Scorecard */}
      <InterviewReplayPlayer report={report} autoPlaySignal={replaySignal} />

      {/* Soft-Skill Analytics + Timeline */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 liquid-glass liquid-sheen rounded-[24px] p-6">
          <h2 className="text-base font-bold text-slate-900">Soft-Skill Bot Ratings</h2>
          {[
            { label: "Eye Contact", val: soft.eye_contact_avg ?? 0, icon: Eye, col: "bg-indigo-600" },
            { label: "Posture Alignment", val: soft.posture_avg ?? 0, icon: UserCheck, col: "bg-cyan-600" },
            { label: "Hand Gestures", val: soft.gesture_avg ?? 0, icon: Hand, col: "bg-emerald-600" },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="rounded-xl bg-slate-50 p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <Icon className="h-3.5 w-3.5 text-slate-500" />
                    {s.label}
                  </span>
                  <span className="font-mono font-bold text-slate-900">{s.val}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div className={`h-full rounded-full ${s.col}`} style={{ width: `${s.val}%` }} />
                </div>
              </div>
            );
          })}
          {soft.summary && (
            <p className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs leading-relaxed text-indigo-800">
              {soft.summary}
            </p>
          )}
        </div>

        <div className="liquid-glass liquid-sheen rounded-[24px] p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Non-Verbal Presence Timeline</h2>
          <p className="mb-4 text-xs text-slate-500">
            Sampled webcam landmark windows across all rounds
          </p>
          {timelineChartData.length === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
              No timeline windows recorded yet — try logging a window with the Soft-Skill Bot below.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timelineChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis domain={[40, 100]} tick={{ fontSize: 11, fill: "#64748b" }} />
                  <Tooltip contentStyle={{ borderRadius: "12px", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line type="monotone" dataKey="eye" name="Eye Contact %" stroke="#4f46e5" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="posture" name="Posture" stroke="#06b6d4" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="gestures" name="Gestures" stroke="#10b981" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Actionable Tips & Proctoring Log */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
          <h2 className="text-base font-bold text-slate-900">Actionable Next Steps</h2>
          <ul className="mt-3 space-y-2.5">
            {report.actionable_tips.map((tip, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                {tip}
              </li>
            ))}
          </ul>
        </div>

        <div className="liquid-glass liquid-sheen rounded-[24px] p-6">
          <h2 className="text-base font-bold text-slate-900">Proctoring Integrity Log</h2>
          {report.proctoring_events.length === 0 ? (
            <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
              Clean session! Zero tab switches, blurs, or face violations detected.
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {report.proctoring_events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    {ev.event_type.replaceAll("_", " ")}
                  </span>
                  <span className="font-mono text-[11px] text-amber-700">
                    {new Date(ev.occurred_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Interview Replay & Answer Improvement Lab */}
      <AnswerImprovementLab sessionId={report.id} />

      {/* Round-by-Round Feedback & Transcripts */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          Round-by-Round Breakdown &amp; Transcripts
        </h2>
        {report.rounds.map((r) => (
          <div key={r.id} className="liquid-glass liquid-sheen rounded-[24px] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold capitalize text-slate-900">
                  Round {r.round_number}: {r.round_type} Round
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {r.feedback_summary || "Round completed."}
                </p>
              </div>
              <span
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-bold",
                  r.round_score !== null
                    ? getScoreBadgeClasses(r.round_score)
                    : "border-slate-200 bg-slate-50 text-slate-500"
                )}
              >
                {r.round_score ?? "—"} / 100
              </span>
            </div>

            {(r.strengths.length > 0 || r.improvements.length > 0) && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl bg-emerald-50/70 p-3.5 text-xs">
                  <p className="font-bold text-emerald-800">Strengths</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-emerald-700">
                    {r.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-amber-50/70 p-3.5 text-xs">
                  <p className="font-bold text-amber-800">Improvement Areas</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-amber-700">
                    {r.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {r.messages.length > 0 && (
              <div className="mt-5 space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <MessageSquareText className="h-3.5 w-3.5" />
                  Voice Transcript
                </p>
                {r.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      "rounded-xl px-4 py-2.5 text-xs leading-relaxed",
                      m.sender === "interviewer"
                        ? "border border-indigo-100 bg-indigo-50/60 text-slate-800"
                        : "border border-slate-200 bg-slate-50 text-slate-800"
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          "font-bold uppercase tracking-wide text-[10px]",
                          m.sender === "interviewer" ? "text-indigo-700" : "text-slate-600"
                        )}
                      >
                        {m.sender === "interviewer" ? "Rehearse.A! Interviewer" : "Candidate"}
                      </span>
                      <div className="flex gap-2 text-[10px] font-semibold">
                        {m.speaking_wpm && (
                          <span className="text-slate-500">{m.speaking_wpm} WPM</span>
                        )}
                        {m.filler_word_count > 0 && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">
                            {m.filler_word_count} filler{m.filler_word_count > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                    </div>
                    <p>{m.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      <SoftSkillBotPanel sessionId={report.id} onSaved={load} />
    </div>
  );
}
