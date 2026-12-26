"use client";

import React from "react";
import { CoachChatPanel } from "@/components/chat/CoachChatPanel";

export default function CoachPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Rehearse.A! AI Placement Coach
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Chat with an AI mentor connected directly to your mock interview scores, resume ATS gaps, and daily streak.
        </p>
      </div>
      <CoachChatPanel mode="page" />
    </div>
  );
}
