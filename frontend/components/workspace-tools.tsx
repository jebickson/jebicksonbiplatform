"use client";

import Link from "next/link";
import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDebounce, useResource } from "@/hooks/use-resource";
import type { Dashboard, Dataset } from "@/types";
import { Empty, Failure, Skeleton } from "./states";
import { Table } from "./table";

type SearchRecord = { id: number; dataset_id: number; order_id: string; product_name: string; customer_name: string; name: string };
type Results = {datasets: {id: number; name: string}[]; records: SearchRecord[]};

export function CommandPalette({ links, demo, onDataset, onRecord }: {
  links: {label: string; href: string}[]; demo: boolean; onDataset: (id: number) => void;
  onRecord: (dataset: number, order: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useDebounce(query.trim());
  const matches = links.filter(({label}) => label.toLowerCase().includes(query.trim().toLowerCase()));
  const result = useResource<Results>(open && search.length >= 2 ? (demo ? "/demo/search" : "/search") + "?q=" + encodeURIComponent(search) : null);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!dialog.current?.open) {
          dialog.current?.showModal();
          setOpen(true);
          input.current?.focus();
        }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  function show() {
    dialog.current?.showModal();
    setOpen(true);
    input.current?.focus();
  }

  return <>
    <button className="icon-button" aria-label="Search workspace" title="Search workspace (Ctrl+K)" onClick={show}><Search size={18}/></button>
    <dialog ref={dialog} className="command-dialog" aria-labelledby="command-title" onClose={() => { setOpen(false); setQuery(""); }}>
      <section className="panel data-panel">
        <header className="panel-toolbar"><h2 id="command-title">Search workspace</h2><button aria-label="Close search" className="icon-button" onClick={() => dialog.current?.close()}><X size={18}/></button></header>
        <input ref={input} aria-label="Search pages, datasets, and records" placeholder="Pages, datasets, orders, products…" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)}/>
        <div className="command-results">
          {matches.length > 0 && <div><h3>Pages</h3>{matches.slice(0, 8).map(({label, href}) => <Link className="button button-ghost" key={href} href={href} onClick={() => dialog.current?.close()}>{label}</Link>)}</div>}
          {result.loading && <p role="status">Searching data…</p>}
          {result.error && <p className="inline-error" role="alert">{result.error}</p>}
          {result.data?.datasets.length ? <div><h3>Datasets</h3>{result.data.datasets.map(({id, name}) =>
            <button className="button button-ghost" key={id} onClick={() => { dialog.current?.close(); onDataset(id); }}>{name}</button>)}</div> : null}
          {result.data?.records.length ? <div><h3>Records</h3>{result.data.records.map((record) =>
            <button className="button button-ghost" key={record.id} onClick={() => { dialog.current?.close(); onRecord(record.dataset_id, record.order_id); }}>
              {record.order_id} · {record.product_name} · {record.name}
            </button>)}</div> : null}
          {!matches.length && !result.loading && !result.error && !result.data?.datasets.length && !result.data?.records.length &&
            <p className="muted">No matching pages or data.</p>}
        </div>
      </section>
    </dialog>
  </>;
}

export function QualityView({ dataset }: {dataset: Dataset}) {
  const details = dataset.details;
  const rows = Object.entries(details?.missing ?? {}).map(([field, missing]) => ({field, missing, invalid: details?.invalid_by_field?.[field] ?? 0}));
  return <div className="stack">
    <section className="panel data-panel"><header><h2>Import quality</h2><p>{dataset.filename}</p></header>
      <div className="system-grid">{[["Quality score", dataset.quality + "%"], ["Source rows", details?.input_rows ?? "—"],
        ["Imported rows", dataset.row_count], ["Duplicate rows removed", details?.duplicates ?? "—"],
        ["Invalid rows removed", details?.invalid_rows ?? "—"]].map(([name, value]) =>
        <div key={name}><span>{name}</span><strong>{typeof value === "number" ? value.toLocaleString() : value}</strong></div>)}</div>
      <p className="muted">The quality score combines the share of source rows retained with the share of source cells populated.</p>
    </section>
    <section className="panel data-panel"><header><h2>Field diagnostics</h2></header>
      {rows.length ? <Table label="Field diagnostics" rows={rows} columns={[{key:"field",label:"Field"},{key:"missing",label:"Missing source cells"},{key:"invalid",label:"Invalid values"}]}/> :
        <p className="muted">This import has no saved field diagnostics.</p>}
    </section>
  </div>;
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function CompareView({ active, choices, query, revision }: {active: Dataset; choices: Dataset[]; query: string; revision: number}) {
  const candidates = choices.filter(({id}) => id !== active.id);
  const [comparison, setComparison] = useState(0);
  const second = candidates.find(({id}) => id === comparison) ?? candidates[0];
  const suffix = "/dashboard" + (query ? "?" + query : "");
  const firstResult = useResource<Dashboard>(second ? "/datasets/" + active.id + suffix : null, revision);
  const secondResult = useResource<Dashboard>(second ? "/datasets/" + second.id + suffix : null, revision);
  if (!second) return <Empty title="Add another dataset" detail="Import two datasets to compare their metrics with the same filters."/>;
  const error = firstResult.error ?? secondResult.error;
  const metrics = [["Revenue", "revenue", true], ["Profit", "profit", true], ["Orders", "orders", false],
    ["Customers", "customers", false], ["Cost of sales", "cost", true], ["Operating expenses", "expenses", true]] as const;
  return <section className="panel data-panel"><header><h2>Compare with {active.name}</h2><p>Both datasets use the same filters.</p></header>
    <label className="form-field">Comparison dataset<select aria-label="Comparison dataset" value={second.id} onChange={(event) => setComparison(Number(event.target.value))}>
      {candidates.map(({id, name}) => <option value={id} key={id}>{name}</option>)}
    </select></label>
    {error ? <Failure error={error}/> : firstResult.data && secondResult.data ? <Table label="Dataset comparison"
      rows={metrics.map(([name, key, isMoney]) => {
        const first = firstResult.data!.kpis[key] ?? 0;
        const second = secondResult.data!.kpis[key] ?? 0;
        const format = (value: number) => isMoney ? money.format(value) : value.toLocaleString();
        return {name, first: format(first), second: format(second), delta: format(second - first)};
      })}
      columns={[{key:"name",label:"Metric"},{key:"first",label:active.name},{key:"second",label:second.name},{key:"delta",label:"Change"}]}/> : <Skeleton/>}
  </section>;
}
