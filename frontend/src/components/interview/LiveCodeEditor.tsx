"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { CheckCircle2, Clock, Code2, Loader2, Play, XCircle } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { CodeExecuteResponse, CodingPrompt } from "@/types/api";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center bg-slate-900 text-xs text-slate-400">
      Loading Monaco Code Editor…
    </div>
  ),
});

interface LiveCodeEditorProps {
  roundId: string;
  prompt: CodingPrompt;
  timeLeftSec?: number | null;
  timeLimitMin?: number;
  onCodeResult?: (res: CodeExecuteResponse) => void;
}

const LANGUAGES = [
  { id: "python", label: "Python 3" },
  { id: "javascript", label: "JavaScript" },
  { id: "java", label: "Java" },
  { id: "cpp", label: "C++" },
];

export function LiveCodeEditor({
  roundId,
  prompt,
  timeLeftSec = null,
  timeLimitMin,
  onCodeResult,
}: LiveCodeEditorProps) {
  const formatCountdown = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };
  const [language, setLanguage] = useState("python");
  // NO auto code: always start blank so the candidate writes the solution themselves
  const [code, setCode] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<CodeExecuteResponse | null>(null);

  useEffect(() => {
    setCode("");
    setResult(null);
  }, [prompt.id]);

  const handleRun = async () => {
    setRunning(true);
    try {
      const res = await apiRequest<CodeExecuteResponse>("/code/execute", {
        method: "POST",
        body: JSON.stringify({
          round_id: roundId,
          language,
          source_code: code,
          test_cases: prompt.test_cases,
        }),
      });
      setResult(res);
      onCodeResult?.(res);
    } catch (err) {
      setResult({
        id: null,
        language,
        stdout: "",
        stderr: err instanceof Error ? err.message : "Execution failed",
        passed_tests: 0,
        total_tests: prompt.test_cases?.length || 1,
        runtime_ms: 0,
        status: "error",
        engine: "client",
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="liquid-glass-strong flex h-full flex-col overflow-hidden rounded-[24px]">
      {/* Problem Header */}
      <div className="border-b border-white/50 bg-white/45 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">{prompt.title}</h3>
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              {prompt.difficulty}
            </span>
            {timeLeftSec !== null && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold",
                  timeLeftSec <= 60
                    ? "animate-pulse bg-rose-100 text-rose-700"
                    : timeLeftSec <= 120
                    ? "bg-amber-100 text-amber-800"
                    : "bg-indigo-100 text-indigo-700"
                )}
              >
                <Clock className="h-3 w-3" />
                {formatCountdown(timeLeftSec)}
                {timeLimitMin ? ` / ${timeLimitMin}:00` : ""}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRun}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              Run Code
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{prompt.description}</p>
        {prompt.examples?.[0] && (
          <p className="mt-1 font-mono text-[11px] text-slate-500">
            Example: {prompt.examples[0].input} → {prompt.examples[0].output}
          </p>
        )}
      </div>

      {/* Monaco Editor */}
      <div className="h-[320px] flex-1 bg-[#1e1e1e]">
        <MonacoEditor
          height="320px"
          language={language === "cpp" ? "cpp" : language}
          theme="vs-dark"
          value={code}
          onChange={(val) => setCode(val || "")}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 10 },
          }}
        />
      </div>

      {/* Output Console */}
      <div className="border-t border-slate-800 bg-slate-950 p-3 text-xs text-slate-200">
        {!result ? (
          <p className="font-mono text-[11px] text-slate-400">
            Click &quot;Run Code&quot; to execute against {prompt.test_cases?.length || 3} test cases.
          </p>
        ) : (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 font-bold",
                  result.status === "accepted" ? "text-emerald-400" : "text-rose-400"
                )}
              >
                {result.status === "accepted" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                {result.status === "accepted" ? "Accepted" : result.status.replace("_", " ")} ·{" "}
                {result.passed_tests}/{result.total_tests} tests
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {result.runtime_ms}ms · {result.engine}
              </span>
            </div>
            {result.stdout && (
              <pre className="max-h-24 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-2 font-mono text-[11px] text-emerald-300">
                {result.stdout}
              </pre>
            )}
            {result.stderr && (
              <pre className="max-h-24 overflow-auto whitespace-pre-wrap rounded-lg bg-rose-950/60 p-2 font-mono text-[11px] text-rose-300">
                {result.stderr}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
