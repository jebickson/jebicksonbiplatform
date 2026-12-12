"use client";

import Link from "next/link";
import { ArrowRight, Database, FileSpreadsheet, Search, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useDebounce, useResource } from "@/hooks/use-resource";
import { api, message, upload } from "@/services/api";
import type { Dataset, Page, Row } from "@/types";
import { Empty, Failure, Pagination, Skeleton } from "./states";
import { columns, prettyDate, Table } from "./table";
import { Button } from "./ui/button";

type Notify = (text: string, error?: boolean) => void;

function SearchBox({ value, update, placeholder }: { value: string; update: (value: string) => void; placeholder: string }) {
  return <label className="search-box"><Search size={17}/><input aria-label={placeholder} placeholder={placeholder} value={value} maxLength={120} onChange={(event) => update(event.target.value)}/></label>;
}

export function DataSources({ active, select, refresh, clearSelection, revision, notify, editor }: {
  active?: number; select: (id: number) => void; refresh: () => void; clearSelection: () => void; revision: number; notify: Notify; editor: boolean;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState<Dataset>();
  const [busy, setBusy] = useState(false);
  const search = useDebounce(q);
  const result = useResource<Page<Dataset>>("/datasets?page=" + page + "&q=" + encodeURIComponent(search), revision);
  const health = useResource<{demo_enabled: boolean}>("/health");
  async function loadDemo() {
    setBusy(true);
    try {
      const dataset = await api<Dataset>("/datasets/demo", { method: "POST" });
      select(dataset.id); setPage(1); refresh(); notify("Synthetic retail dataset imported.");
    } catch (error) { notify(message(error), true); } finally { setBusy(false); }
  }
  async function remove() {
    if (!confirm) return;
    setBusy(true);
    try {
      await api("/datasets/" + confirm.id, { method: "DELETE" });
      setConfirm(undefined);
      setPage(1);
      if (active === confirm.id) clearSelection(); else refresh();
      notify("Dataset deleted.");
    } catch (error) { notify(message(error), true); } finally { setBusy(false); }
  }
  return <section className="panel data-panel">
    <header className="panel-toolbar"><SearchBox value={q} update={(value) => { setPage(1); setQ(value); }} placeholder="Search datasets"/>
      {editor && <div className="button-row">{health.data?.demo_enabled && <Button variant="outline" disabled={busy} onClick={loadDemo}><Database size={16}/> Load synthetic demo</Button>}<Button asChild><Link href="/upload"><Upload size={16}/> Upload dataset</Link></Button></div>}</header>
    {confirm && <div className="confirm" role="alert"><p>Delete <strong>{confirm.name}</strong> and its stored analytics?</p><div className="button-row"><Button variant="danger" disabled={busy} onClick={remove}>Delete dataset</Button><Button variant="outline" disabled={busy} onClick={() => setConfirm(undefined)}>Cancel</Button></div></div>}
    {result.error ? <Failure error={result.error} retry={refresh}/> : result.loading ? <Skeleton/> :
      result.data?.items.length ? <Table label="Datasets" rows={result.data.items} columns={[
        {key:"name", label:"Dataset", render:(row) => <><strong>{String(row.name)}</strong>{Boolean(row.synthetic) && <span className="pill">Synthetic</span>}<small className="block muted">{String(row.filename)}</small></>},
        ...columns("row_count"), {key:"quality",label:"Quality",render:(row) => String(row.quality) + "%"},
        {key:"date",label:"Imported",render:(row) => prettyDate(row.created_at)},
        {key:"actions",label:"Actions",render:(row) => <div className="button-row"><Button asChild variant="outline"><Link href="/dashboard" onClick={() => select(Number(row.id))}>Open <ArrowRight size={14}/></Link></Button>{editor && <button className="icon-button danger-text" onClick={() => setConfirm(row as Dataset)} aria-label={"Delete " + row.name}><Trash2 size={16}/></button>}</div>},
      ]}/> : <Empty title={q ? "No matching datasets" : "No datasets yet"} detail={q ? "Try a different search term." : editor ? "Upload a file or load the synthetic retail dataset." : "This account has no imported datasets."}/>}
    <Pagination page={page} more={result.data?.has_more ?? false} setPage={setPage}/>
  </section>;
}

type Preview = { columns: string[]; normalized: string[]; auto_columns: string[]; fields: string[]; missing_required: string[]; row_count: number; duplicates: number; missing: Record<string, number>; rows: Row[]; quality?: number; invalid_rows?: number; invalid_by_field?: Record<string, number>; validation_error?: string };

export function ImportPage({ onImport, notify }: { onImport: (id: number) => void; notify: Notify }) {
  const [file, setFile] = useState<File>();
  const [name, setName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview>();
  const [progress, setProgress] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const health = useResource<{max_upload_mb: number}>("/health");
  function choose(file?: File) {
    if (!file || busy) return;
    setError(""); setPreview(undefined); setMapping({}); setProgress(undefined);
    if (!/\.(csv|xlsx|json)$/i.test(file.name)) { setFile(undefined); setError("Choose a CSV, XLSX, or JSON file."); return; }
    if (health.data && file.size > health.data.max_upload_mb * 1024**2) { setFile(undefined); setError("This file exceeds the workspace upload limit."); return; }
    setFile(file);
  }
  async function send(importNow: boolean) {
    if (!file) return;
    const body = new FormData();
    body.set("file", file);
    body.set("mapping", JSON.stringify(mapping));
    if (name) body.set("name", name);
    setBusy(true); setError(""); setProgress(0);
    try {
      if (importNow) {
        const result = await upload<Dataset>("/datasets/upload", body, setProgress);
        notify("Dataset imported successfully.");
        onImport(result.id);
      } else {
        setPreview(await upload<Preview>("/datasets/preview", body, setProgress));
      }
    } catch (error) { setError(message(error)); } finally { setBusy(false); setProgress(undefined); }
  }

  return <div className="stack">
    <form className="panel data-panel" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void send(false); }}>
      <header><h2>Select a data file</h2><p>CSV, Excel XLSX, or flat JSON records{health.data ? " · Up to " + health.data.max_upload_mb + " MB" : ""}</p></header>
      <div className={"drop-zone" + (dragging ? " dragging" : "")} onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); choose(event.dataTransfer.files[0]); }}>
        <span className="feature-icon"><FileSpreadsheet size={25}/></span><strong>{file?.name ?? "Drag and drop your dataset here"}</strong>
        <input type="file" ref={picker} accept=".csv,.xlsx,.json" hidden onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }}/>
        <Button type="button" variant="outline" disabled={busy} onClick={() => picker.current?.click()}>Choose file</Button>
      </div>
      <label className="form-field">Dataset name<input autoComplete="off" placeholder="Use the filename" value={name} maxLength={140} onChange={(event) => setName(event.target.value)}/></label>
      <div className="button-row"><Button disabled={!file || busy}>Preview dataset</Button>{preview && <Button type="button" variant="outline" disabled={busy} onClick={() => send(true)}>Import dataset <ArrowRight size={15}/></Button>}</div>
      {progress !== undefined && <div className="progress"><progress aria-label="File upload progress" max={100} value={progress}/><span>{progress < 100 ? progress + "% uploaded" : "Processing file…"}</span></div>}
      {error && <Failure error={error}/>}
    </form>
    {preview && <section className="panel data-panel"><header><h2>Preview and column mapping</h2><p>{preview.row_count.toLocaleString()} source rows · {preview.duplicates.toLocaleString()} duplicates · {Object.values(preview.missing).reduce((sum, count) => sum + count, 0).toLocaleString()} missing cells</p></header>
      {preview.missing_required.length > 0 && <p className="inline-error">Map the required fields before importing: {preview.missing_required.join(", ")}.</p>}
      {preview.validation_error && <p className="inline-error">{preview.validation_error}</p>}
      {preview.quality !== undefined && <p className="muted">Quality score: {preview.quality}% · {preview.invalid_rows} invalid rows{preview.invalid_rows ? " · " + Object.entries(preview.invalid_by_field ?? {}).filter(([, count]) => count > 0).map(([field, count]) => field + " (" + count + ")").join(", ") : ""}</p>}
      <div className="mapping-grid">{preview.columns.map((column, index) => <label className="form-field" key={column}>{column}<select value={mapping[column] ?? ""} disabled={busy} onChange={(event) => {
        const next = {...mapping};
        if (event.target.value) next[column] = event.target.value; else delete next[column];
        setMapping(next);
      }}><option value="">Auto ({preview.auto_columns[index]})</option>{preview.fields.map((field) => <option key={field}>{field}</option>)}</select></label>)}</div>
      <Table label="Source records preview" rows={preview.rows} columns={columns(...preview.normalized)}/>
    </section>}
  </div>;
}

export function Explorer({ base, revision, initialQuery = "" }: { base: string; revision: number; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [page, setPage] = useState(1);
  const search = useDebounce(q);
  const result = useResource<Page<Row>>(base + "/records?page=" + page + "&q=" + encodeURIComponent(search), revision);
  return <section className="panel data-panel"><header className="panel-toolbar"><SearchBox value={q} update={(value) => { setPage(1); setQ(value); }} placeholder="Search records"/><span className="muted">25 records per page</span></header>
    {result.error ? <Failure error={result.error}/> : result.loading ? <Skeleton/> : result.data?.items.length ?
      <Table label="Cleaned dataset records" rows={result.data.items} columns={columns("order_id","order_date","customer_name","product_name","category","region","quantity","revenue","cost","expenses","profit","order_status","payment_method","stock","extra")}/>
      : <Empty title="No matching records" detail="Try another search term."/>}
    <Pagination page={page} more={result.data?.has_more ?? false} setPage={setPage}/>
  </section>;
}
