"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { CoachRobotLogo } from "@/components/chat/CoachRobotLogo";
import { useVoiceAgent } from "@/hooks/useVoiceAgent";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

interface SuggestedAction {
  label: string;
  href: string;
}

interface ChatMsg {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  suggested_actions?: SuggestedAction[];
  created_at: string;
}

const QUICK_PROMPTS = [
  "What should I practice today?",
  "Check my weak areas",
  "Review my resume ATS score",
  "Help me craft a STAR answer",
  "Technical Round DSA tips",
];

function renderBoldText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, li) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={li} className={li > 0 ? "mt-1" : ""}>
        {parts.map((part, pi) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={pi} className="font-bold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={pi}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

interface CoachChatPanelProps {
  mode?: "widget" | "page";
  onClose?: () => void;
}

export function CoachChatPanel({ mode = "page", onClose }: CoachChatPanelProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const voice = useVoiceAgent();

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiRequest<{ messages: ChatMsg[] }>("/chat/history");
      setMessages(res.messages);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (voice.transcript || voice.interim) {
      setInput(`${voice.transcript} ${voice.interim}`.trim());
    }
  }, [voice.transcript, voice.interim]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || sending) return;

    voice.stopListening();
    voice.resetTranscript();
    setInput("");
    setSending(true);

    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "user", content, created_at: new Date().toISOString() },
    ]);

    try {
      const res = await apiRequest<{
        user_message: ChatMsg;
        assistant_message: ChatMsg;
      }>("/chat/message", {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.user_message,
        res.assistant_message,
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: "Sorry, I hit a connection snag. Please try sending that again!",
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleReset = async () => {
    await apiRequest("/chat/history", { method: "DELETE" });
    setLoading(true);
    await loadHistory();
  };

  return (
    <div
      className={cn(
        "liquid-glass-strong liquid-pop flex flex-col overflow-hidden",
        mode === "widget"
          ? "h-[520px] w-[360px] max-w-[calc(100vw-2rem)] rounded-[24px]"
          : "h-[calc(100vh-14.5rem)] min-h-[480px] rounded-[26px]"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-sm">
            <CoachRobotLogo size={32} />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight">Rehearse.A! Coach</p>
            <p className="text-[11px] text-cyan-200">
              Knows your scores, resume &amp; streak
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleReset}
            title="Clear chat"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {mode === "widget" && onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close coach"
              className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4">
        {loading ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            Loading Coach…
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex flex-col",
                m.role === "user" ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs",
                  m.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-800"
                )}
              >
                {renderBoldText(m.content)}
              </div>

              {m.role === "assistant" &&
                m.suggested_actions &&
                m.suggested_actions.length > 0 && (
                  <div className="mt-1.5 flex max-w-[92%] flex-wrap gap-1.5">
                    {m.suggested_actions.map((act) => (
                      <Link
                        key={`${m.id}-${act.label}`}
                        href={act.href}
                        onClick={onClose}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-indigo-700 transition hover:bg-slate-100"
                      >
                        {act.label}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    ))}
                  </div>
                )}
            </div>
          ))
        )}

        {sending && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500 w-fit">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
            Thinking…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendMessage(q)}
            className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600 transition hover:border-slate-200 hover:bg-slate-100 hover:text-indigo-700"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
      >
        {voice.supported && (
          <button
            type="button"
            onClick={voice.listening ? voice.stopListening : voice.startListening}
            title={voice.listening ? "Stop voice input" : "Speak message"}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
              voice.listening
                ? "bg-rose-600 text-white "
                : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            )}
          >
            {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about scores, resume gaps, STAR, DSA…"
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
