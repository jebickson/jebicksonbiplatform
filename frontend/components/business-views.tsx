"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useResource } from "@/hooks/use-resource";
import type { ExecutiveBrief, Insights, ScenarioBaseline } from "@/types";
import { Empty, Failure, Skeleton } from "./states";
import { Button } from "./ui/button";

const Chart = dynamic(() => import("./visualization").then((module) => module.Visualization), { ssr: false, loading: () => <Skeleton/> });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function ExecutiveView({ brief }: { brief: ExecutiveBrief }) {
  const { summary, health } = brief;
  return <section className="panel data-panel executive-brief">
    <header><h2>Executive summary</h2><p>Generated from the selected analytics</p></header>
    <p>{summary}</p>
    <div className="health-score"><strong>{health.score ?? "—"}{health.score !== null && <small> / 100</small>}</strong><span>Business health score</span></div>
    <details><summary>How the score is calculated</summary>
      <p>Each component changes linearly between its thresholds and clips outside that range. The final score scales earned points against the available weights. Missing data is excluded.</p>
      <ul>{health.components.map(({ name, low, high, inverse, value, points, weight }) =>
        <li key={name}><strong>{name}</strong> · {value === null ? "Unavailable" : number.format(value) + "%"} · {points ?? "—"}/{weight} points.
          {" "}Full points at {inverse ? low : high}%, zero at {inverse ? high : low}%.</li>)}</ul>
    </details>
  </section>;
}

export function InsightsView({ path, revision, retry }: { path: string; revision: number; retry: () => void }) {
  const result = useResource<Insights>(path, revision);
  if (result.error) return <Failure error={result.error} retry={retry}/>;
  if (!result.data) return <Skeleton/>;
  const { signals } = result.data;
  return <div className="stack"><ExecutiveView brief={result.data}/>
    {signals.length ? <div className="chart-grid">{signals.map((signal) => <section className="panel data-panel" key={signal.title}>
      <header><h2>{signal.title} {signal.kind === "alert" && <span className="pill danger-text">Review</span>}</h2></header>
      <p>{signal.evidence}</p><p className="muted">{signal.action}</p>
    </section>)}</div> : <Empty title="No signals in this selection" detail="Try a wider date range or a different dataset."/>}
  </div>;
}

export function ScenarioView({ path, revision, retry }: { path: string; revision: number; retry: () => void }) {
  const result = useResource<ScenarioBaseline>(path, revision);
  if (result.error) return <Failure error={result.error} retry={retry}/>;
  if (!result.data) return <Skeleton/>;
  if (!result.data.units) return <Empty title="No sales units in this selection" detail="Choose a dataset or filters with recorded product quantities."/>;
  return <Simulator key={path} baseline={result.data}/>;
}

const start = { volume: 0, price: 0, cost: 0, discount: null as number | null, overhead: 0 };
const adjustments = [
  { key: "volume", label: "Sales volume change" }, { key: "price", label: "Product price change" },
  { key: "cost", label: "Product cost change" }, { key: "discount", label: "Discount percentage" },
  { key: "overhead", label: "Operating expenses change" },
] as const;

function Simulator({ baseline }: { baseline: ScenarioBaseline }) {
  const [values, setValues] = useState(start);
  const discount = values.discount ?? baseline.discount;
  const units = Math.round(baseline.units * (1 + values.volume / 100));
  const price = baseline.price * (1 + values.price / 100) * (1 - discount / 100);
  const cost = baseline.unit_cost * (1 + values.cost / 100);
  const overhead = baseline.overhead * (1 + values.overhead / 100);
  const revenue = units * price;
  const expenses = units * cost + overhead;
  const profit = revenue - expenses;
  const margin = revenue > 0 ? 100 * profit / revenue : null;
  const contribution = price - cost;
  const breakEven = contribution > 0 ? Math.ceil(overhead / contribution) : null;
  const metrics = [
    ["Projected revenue", money.format(revenue)], ["Projected expenses", money.format(expenses)],
    ["Projected profit", money.format(profit)], ["Profit margin", margin === null ? "—" : number.format(margin) + "%"],
    ["Break-even", breakEven === null ? "Unavailable" : number.format(breakEven) + " units"],
    ["Profit change from baseline", money.format(profit - baseline.profit)],
  ];
  return <div className="stack">
    <section className="panel data-panel"><header className="panel-toolbar"><div><h2>Scenario assumptions</h2><p>{number.format(baseline.units)} baseline units · {money.format(baseline.revenue)} baseline revenue</p></div>
      <Button variant="outline" onClick={() => setValues(start)}>Reset scenario</Button></header>
      <div className="scenario-inputs">{adjustments.map(({key, label}) => {
        const value = key === "discount" ? values.discount ?? Number(baseline.discount.toFixed(2)) : values[key];
        return <label key={key} className="form-field">{label} · {number.format(value)}%
          <input type="range" aria-label={label} min={key === "discount" ? 0 : -100} max={100}
            step={key === "discount" ? 0.01 : 1} value={value}
            onChange={(event) => setValues({...values, [key]: Number(event.target.value)})}/>
        </label>;
      })}</div>
    </section>
    <div className="metric-grid" aria-live="polite">{metrics.map(([label, value]) => <article className="panel metric" key={label}><h3>{label}</h3><strong>{value}</strong></article>)}</div>
    <Chart title="Baseline and scenario" detail="Calculated from the current filters and slider values" kind="bar" data={[
      {name: "Revenue", baseline: baseline.revenue, scenario: revenue},
      {name: "Expenses", baseline: baseline.cost + baseline.overhead, scenario: expenses},
      {name: "Profit", baseline: baseline.profit, scenario: profit},
    ]} series={[{key:"baseline",label:"Baseline"}, {key:"scenario",label:"Scenario"}]}/>
    <section className="panel data-panel"><header><h2>Calculation assumptions</h2></header>
      <p>Revenue equals units × list price × (1 − discount). Expenses include variable unit costs and fixed operating expenses. Profit is revenue less those expenses. Break-even divides fixed expenses by positive unit contribution and rounds up. The baseline uses weighted dataset prices and costs. If list prices or discounts are missing, recorded revenue supplies the effective price. Product mix and unit costs stay constant for a chosen scenario.</p>
    </section>
  </div>;
}
