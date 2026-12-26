"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OrgDashboardCharts } from "@/types/api";

interface OrgAnalyticsChartsProps {
  charts?: OrgDashboardCharts;
}

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(255, 255, 255, 0.94)",
  border: "1px solid rgba(203, 213, 225, 0.85)",
  borderRadius: "14px",
  boxShadow: "0 12px 30px -12px rgba(15, 23, 42, 0.2)",
  fontSize: "12px",
};

const MATCH_COLORS = ["#10b981", "#06b6d4", "#6366f1", "#f59e0b"];

export function OrgAnalyticsCharts({ charts }: OrgAnalyticsChartsProps) {
  if (!charts) return null;

  const nonZeroPipeline = charts.pipeline.filter((p) => p.count > 0);
  const hasApplicants = nonZeroPipeline.length > 0;
  const hasVacancies = charts.by_vacancy.length > 0;
  const hasSkills = charts.skills.length > 0;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* 1. Hiring Pipeline Donut */}
      <div className="liquid-glass rounded-[24px] p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Hiring Pipeline</h2>
          <p className="text-xs text-slate-500">Applicant distribution by current stage</p>
        </div>

        {hasApplicants ? (
          <div className="grid items-center gap-4 sm:grid-cols-5">
            <div className="h-52 sm:col-span-3">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroPipeline}
                    dataKey="count"
                    nameKey="stage"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={4}
                    strokeWidth={0}
                  >
                    {nonZeroPipeline.map((entry) => (
                      <Cell key={entry.stage} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 sm:col-span-2">
              {charts.pipeline.map((item) => (
                <div key={item.stage} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.stage}
                  </span>
                  <span className="font-mono font-bold text-slate-900">{item.count}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/50 text-xs text-slate-500">
            Pipeline chart fills in once students apply.
          </div>
        )}
      </div>

      {/* 2. Match Score Distribution */}
      <div className="liquid-glass rounded-[24px] p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Match Score Distribution</h2>
          <p className="text-xs text-slate-500">How strongly applicants align with your roles</p>
        </div>

        {hasApplicants ? (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.match_distribution} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Applicants" radius={[10, 10, 4, 4]} barSize={42}>
                  {charts.match_distribution.map((entry, idx) => (
                    <Cell key={entry.band} fill={MATCH_COLORS[idx % MATCH_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/50 text-xs text-slate-500">
            Match distribution appears once applications arrive.
          </div>
        )}
      </div>

      {/* 3. Applicants & Avg Match per Vacancy */}
      <div className="liquid-glass rounded-[24px] p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Vacancy Performance</h2>
          <p className="text-xs text-slate-500">Average match score &amp; applicants across open roles</p>
        </div>

        {hasVacancies ? (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.by_vacancy} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" vertical={false} />
                <XAxis dataKey="title" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="avg_match" name="Avg Match" fill="#6366f1" radius={[8, 8, 4, 4]} barSize={26} />
                <Bar dataKey="applicants" name="Applicants" fill="#06b6d4" radius={[8, 8, 4, 4]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/50 text-xs text-slate-500">
            Post a vacancy to compare applicant flow.
          </div>
        )}
      </div>

      {/* 4. Matched vs Missing Skills Across Applicants */}
      <div className="liquid-glass rounded-[24px] p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Candidate Skill Coverage</h2>
          <p className="text-xs text-slate-500">Most common matched vs. missing skills from resumes</p>
        </div>

        {hasSkills ? (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.skills}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.28)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="skill" width={88} tick={{ fontSize: 11, fill: "#334155" }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="matched" name="Matched" stackId="a" fill="#10b981" radius={[4, 0, 0, 4]} barSize={18} />
                <Bar dataKey="missing" name="Missing" stackId="a" fill="#f59e0b" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-slate-300/80 bg-white/50 text-xs text-slate-500">
            Skill trends appear once candidates apply with resumes.
          </div>
        )}
      </div>
    </div>
  );
}
