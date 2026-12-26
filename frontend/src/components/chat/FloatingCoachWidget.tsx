"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { CoachChatPanel } from "@/components/chat/CoachChatPanel";
import { CoachRobotLogo } from "@/components/chat/CoachRobotLogo";

export function FloatingCoachWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Hide inside live proctored interview room and on dedicated /coach page
  if (
    pathname.startsWith("/coach") ||
    (pathname.startsWith("/interviews/") && pathname.endsWith("/room"))
  ) {
    return null;
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && <CoachChatPanel mode="widget" onClose={() => setOpen(false)} />}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open Rehearse.A! AI Coach chatbot"
        className="liquid-sheen spring-press group inline-flex items-center gap-2 rounded-full border border-white/40 bg-gradient-to-r from-indigo-600/90 via-violet-600/90 to-cyan-500/90 py-1.5 pl-2 pr-4 text-xs font-bold text-white shadow-xl shadow-indigo-500/30 backdrop-blur-xl"
      >
        <CoachRobotLogo size={28} />
        <span>{open ? "Hide AI Coach" : "Ask AI Coach"}</span>
        {!open && (
          <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
        )}
      </button>
    </div>
  );
}
