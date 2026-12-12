"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useId } from "react";
import type { Point } from "@/types";

const colors = ["#00866e", "#7959bc", "#dc872d", "#326e9e"];
export const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export function Visualization({ title, detail, data, series, kind = "line", monetary = true }: {
  title: string; detail?: string; data: Point[]; series: {key: string; label: string}[]; kind?: "line" | "bar"; monetary?: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return <section className="panel chart-card" aria-label={title}>
    <header><h2>{title}</h2>{detail && <p>{detail}</p>}</header>
    {!data.length ? <p className="muted chart-empty">No values for these filters.</p> :
    <div className="plot" aria-label={title + " chart"}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={60}>
        {kind === "line" ? <AreaChart data={data} margin={{top: 10, right: 14, left: 0, bottom: 2}} accessibilityLayer>
          <defs>{series.map(({key}, i) => <linearGradient key={key} id={id + i} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={colors[i]} stopOpacity={0.22}/><stop offset="100%" stopColor={colors[i]} stopOpacity={0.01}/></linearGradient>)}</defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4"/>
          <XAxis dataKey="name" tickMargin={10} minTickGap={26} fontSize={11} tickLine={false} axisLine={false} tick={{fill: "var(--muted)"}}/>
          <YAxis width={48} tickFormatter={(value) => compact.format(value)} fontSize={11} tickLine={false} axisLine={false} tick={{fill: "var(--muted)"}}/>
          <Tooltip contentStyle={{background: "var(--surface)", borderColor: "var(--line)", borderRadius: 7}} labelStyle={{color: "var(--text)"}} formatter={(value) => monetary ? money.format(Number(value)) : number.format(Number(value))}/>
          {series.length > 1 && <Legend wrapperStyle={{fontSize: 12}}/>}
          {series.map(({key, label}, i) => <Area key={key} name={label} dataKey={key} type="monotone" stroke={colors[i]} strokeWidth={2.3} fill={"url(#" + id + i + ")"} isAnimationActive={false}/>)}
        </AreaChart> : <BarChart data={data} layout="vertical" margin={{top: 5, right: 15, left: 0, bottom: 0}} accessibilityLayer>
          <CartesianGrid horizontal={false} stroke="var(--line)" strokeDasharray="4 4"/>
          <XAxis type="number" tickFormatter={(value) => compact.format(value)} fontSize={11} tickLine={false} axisLine={false} tick={{fill: "var(--muted)"}}/>
          <YAxis type="category" width={104} dataKey="name" tickFormatter={(value: string) => value.length > 15 ? value.slice(0, 14) + "…" : value} fontSize={11} tickLine={false} axisLine={false} tick={{fill: "var(--muted)"}}/>
          <Tooltip cursor={{ fill: "var(--line)" }} contentStyle={{background: "var(--surface)", borderColor: "var(--line)", borderRadius: 7}} formatter={(value) => monetary ? money.format(Number(value)) : number.format(Number(value))}/>
          {series.map(({key, label}, i) => <Bar key={key} name={label} dataKey={key} fill={colors[i]} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}/>)}
        </BarChart>}
      </ResponsiveContainer>
    </div>}
  </section>;
}
