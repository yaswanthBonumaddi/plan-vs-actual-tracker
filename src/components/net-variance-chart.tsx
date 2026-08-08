"use client";

import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCents } from "@/lib/money";
import type { MonthlyNetVariance } from "@/lib/variance";

export function NetVarianceChart({ data }: { data: MonthlyNetVariance[] }) {
  if (data.length === 0) return null;

  const series = data.map((d) => ({ month: d.month, variance: d.varianceCents / 100 }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={{ stroke: "#e2e8f0" }}
            tick={{ fontSize: 12, fill: "#64748b" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={70}
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickFormatter={(value) => formatCents(Number(value) * 100)}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            formatter={(value) => [formatCents(Number(value) * 100, { signed: true }), "Net variance"]}
            contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: "#e2e8f0" }}
          />
          {/* Zero is the meaningful baseline here, not the bottom of the axis. */}
          <ReferenceLine y={0} stroke="#94a3b8" />
          <Bar dataKey="variance" radius={[3, 3, 0, 0]} maxBarSize={56}>
            {series.map((point) => (
              <Cell
                key={point.month}
                fill={point.variance > 0 ? "#b91c1c" : "#047857"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
