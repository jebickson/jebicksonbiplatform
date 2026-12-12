"use client";

import dynamic from "next/dynamic";
import { Bot, Download, Play, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useResource } from "@/hooks/use-resource";
import { api, download, message } from "@/services/api";
import type { Forecast, ForecastMetric, Page, Point, Row } from "@/types";
import { Empty, Failure, Pagination, Skeleton } from "./states";
import { columns, prettyDate, Table } from "./table";
import { Button } from "./ui/button";

const Chart = dynamic(() => import("./visualization").then((module) => module.Visualization), { ssr: false, loading: () => <Skeleton/> });
const prompts = ["What is the total revenue?", "Which product generates the highest profit?", "Which region has the highest sales?", "What are the monthly revenue trends?", "Which customers generate the most revenue?", "Are there any unusual transactions?", "Summarize business performance."];

export function Assistant({ path }: {path: string}) {
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<{ question: string; answer: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function ask(text: string) {
    if (text.trim().length < 3 || busy) return;
    setBusy(true); setError("");
    try {
      const result = await api<{answer: string}>(path, { method: "POST", body: JSON.stringify({ question: text.trim() }) });
      setTurns((previous) => [...previous, {question: text, answer: result.answer}]);
      setQuestion("");
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  return <section className="panel data-panel stack">
    <header><h2><Bot size={20}/> Dataset assistant</h2><p>Local analytics · Answers are calculated from the active dataset and filters.</p></header>
    <div className="chat-log stack" role="log" aria-label="Assistant conversation">
      {turns.map((turn, i) => <article className="chat-turn" key={i}><strong>{turn.question}</strong><p>{turn.answer}</p></article>)}
    </div>
    <div className="prompt-list">{prompts.map((prompt) => <Button variant="outline" disabled={busy} key={prompt} onClick={() => ask(prompt)}>{prompt}</Button>)}</div>
    <form className="inline-form" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void ask(question); }}>
      <label className="form-field">Ask a business question<input value={question} minLength={3} maxLength={500} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about revenue, customers, products, or unusual transactions…" required/></label>
      <Button disabled={busy || question.trim().length < 3}><Send size={16}/> {busy ? "Calculating…" : "Send"}</Button>
    </form>
    {error && <Failure error={error}/>}
  </section>;
}

export function ForecastView({ path }: {path: (horizon: string, metric: ForecastMetric) => string}) {
  const [horizon, setHorizon] = useState("30");
  const [metric, setMetric] = useState<ForecastMetric>("revenue");
  const [result, setResult] = useState<Forecast>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setResult(undefined);
    try { setResult(await api<Forecast>(path(horizon, metric), { method: "POST" })); }
    catch (error) { setError(message(error)); } finally { setBusy(false); }
  }
  let points: Point[] = [];
  if (result) {
    const history = result.history.slice(-120);
    const last = history.at(-1);
    points = [...history.slice(0, -1), ...(last ? [{...last, forecast: last[result.metric]}] : []), ...result.future];
  }
  return <div className="stack"><section className="panel data-panel"><form className="inline-form" onSubmit={run}><label className="form-field">Prediction days<input type="number" min={1} max={90} value={horizon} required onChange={(event) => setHorizon(event.target.value)}/></label><label className="form-field">Forecast metric<select aria-label="Forecast metric" value={metric} onChange={(event) => setMetric(event.target.value as ForecastMetric)}><option value="revenue">Revenue</option><option value="profit">Profit</option></select></label><Button disabled={busy}><Play size={16}/> {busy ? "Calculating…" : "Run forecast"}</Button></form></section>
    {error && <Failure error={error}/>}
    {busy && <Skeleton/>}
    {result ? <>
      <Chart title={"Historical and projected " + result.metric} detail={"Last 120 historical calendar days and next " + result.horizon + " forecast days"} data={points} series={[{key:result.metric,label:"Observed"},{key:"forecast",label:"Forecast"}]}/>
      <section className="panel data-panel"><header><h2>Holdout evaluation</h2><p>Selected model: {result.model} · {result.training_days} training days and {result.holdout_days} holdout days starting {prettyDate(result.holdout_start)}</p></header>
      <Table label="Forecast evaluation" rows={Object.entries(result.metrics).map(([name, values]) => ({ name, ...values }))} columns={columns("name", "mae", "rmse")}/>
      </section></> : !error && !busy && <Empty title="Forecast the next reporting period" detail="Choose a prediction horizon and run a forecast. Use a dataset with sales on at least 28 dates."/>}
  </div>;
}

export function AnomalyView({ path }: { path: (mode: string) => string }) {
  const [mode, setMode] = useState("transactions");
  const [result, setResult] = useState<{analyzed_records: number; items: Row[]}>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setResult(undefined);
    try { setResult(await api(path(mode), { method: "POST" })); }
    catch (error) { setError(message(error)); } finally { setBusy(false); }
  }
  return <div className="stack"><section className="panel data-panel"><form className="inline-form" onSubmit={run}>
      <label className="form-field">Detection mode<select value={mode} onChange={(event) => setMode(event.target.value)}><option value="transactions">Abnormal transactions</option><option value="sales">Unusual sales</option><option value="expenses">Unusual expenses</option></select></label>
      <Button disabled={busy}><Play size={16}/> {busy ? "Analyzing…" : "Run detection"}</Button>
    </form></section>
    {error && <Failure error={error}/>}
    {busy && <Skeleton/>}
    {result ? <section className="panel data-panel"><header><h2>Flagged transactions</h2><p>Analyzed {result.analyzed_records.toLocaleString()} records. Higher scores indicate more unusual records.</p></header>
      {result.items.length ? <Table label="Detected anomalies" rows={result.items} columns={columns("order", "date", "revenue", "expenses", "score", "reason")}/> : <Empty title="No anomalies flagged" detail="The model found no transactions below its anomaly threshold."/>}
    </section> : !error && !busy && <Empty title="Inspect unusual transactions" detail="Choose a detection mode and run analysis. Use at least 20 records with varying measurements."/>}
  </div>;
}

export function ReportsView({ base, path, notify, demo = false }: {base: string; path: (format: string) => string; notify: (text: string, error?: boolean) => void; demo?: boolean}) {
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const result = useResource<Page<Row>>(demo ? null : base + "/reports?page=" + page, revision);
  async function generate(format: string) {
    setBusy(true);
    try {
      await download(path(format), "jebickson-bi-report." + format);
      setPage(1); setRevision((value) => value + 1); notify("Report downloaded.");
    } catch (error) { notify(message(error), true); } finally { setBusy(false); }
  }
  return <div className="stack"><section className="panel data-panel"><header><h2>Generate a report</h2><p>Reports use the current date range, region, and category filters.</p></header><div className="button-row">
    {Object.entries({pdf:"PDF",xlsx:"Excel",csv:"CSV"}).map(([format, label]) => <Button key={format} variant={format === "pdf" ? "default" : "outline"} disabled={busy} onClick={() => generate(format)}><Download size={16}/> Download {label}</Button>)}
  </div>{busy && <p role="status">Generating report…</p>}</section>
  {!demo && <section className="panel data-panel"><header><h2>Report history</h2></header>
    {result.error ? <Failure error={result.error}/> : result.loading ? <Skeleton/> : result.data?.items.length ?
      <Table label="Report history" rows={result.data.items} columns={[...columns("format", "filters"), {key:"created",label:"Generated",render:(row) => prettyDate(row.created_at)}]}/> :
      <Empty title="No reports generated" detail="Download a report to add it to this history."/>}
    <Pagination page={page} more={result.data?.has_more ?? false} setPage={setPage}/>
  </section>}</div>;
}
