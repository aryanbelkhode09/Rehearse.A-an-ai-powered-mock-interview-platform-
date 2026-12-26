"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { RoundBreakdownPoint, ScoreTrendPoint } from "@/types/api";

const ROUND_COLORS = ["#6366f1", "#06b6d4", "#8b5cf6"];

export function ScoreTrendChart({ data }: { data: ScoreTrendPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
        Complete your first mock interview to see session-wise score trends.
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="overallGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.1)",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
          <Area
            type="monotone"
            dataKey="overall"
            name="Overall"
            stroke="#4f46e5"
            strokeWidth={2.5}
            fill="url(#overallGrad)"
          />
          <Area
            type="monotone"
            dataKey="technical"
            name="Technical"
            stroke="#06b6d4"
            strokeWidth={2}
            fillOpacity={0}
          />
          <Area
            type="monotone"
            dataKey="clarity"
            name="Clarity"
            stroke="#f59e0b"
            strokeWidth={2}
            fillOpacity={0}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const ROUND_ORDER: Record<string, number> = {
  technical: 0,
  hr: 1,
  managerial: 2,
};

const ROUND_SHORT_LABELS: Record<string, string> = {
  technical: "Tech Round",
  hr: "HR Round",
  managerial: "Managerial",
};

export function RoundBreakdownChart({ data }: { data: RoundBreakdownPoint[] }) {
  const hasData = data.some((d) => d.sessions_count > 0);
  if (!hasData) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-sm text-slate-500">
        No completed rounds yet.
      </div>
    );
  }

  const orderedData = [...data]
    .sort((a, b) => (ROUND_ORDER[a.round_type] ?? 9) - (ROUND_ORDER[b.round_type] ?? 9))
    .map((d) => ({
      ...d,
      label: ROUND_SHORT_LABELS[d.round_type] || d.label,
    }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={orderedData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="label"
            interval={0}
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="average_score" name="Avg Score" radius={[10, 10, 0, 0]} maxBarSize={56}>
            {orderedData.map((entry, idx) => (
              <Cell key={entry.round_type} fill={ROUND_COLORS[idx % ROUND_COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
