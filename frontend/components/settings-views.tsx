"use client";

import { Activity, Bell, Check, Save, Shield } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useResource } from "@/hooks/use-resource";
import { api, message } from "@/services/api";
import type { Page, Row, User } from "@/types";
import { Empty, Failure, Pagination, Skeleton } from "./states";
import { columns, prettyDate, Table } from "./table";
import { Button } from "./ui/button";

type Notify = (text: string, error?: boolean) => void;

export function AccountView({ user, settings, onUpdate, notify }: { user: User; settings: boolean; onUpdate: (user: User) => void; notify: Notify }) {
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      const result = await api<User>(settings ? "/users/me/preferences" : "/users/me", {method:"PATCH", body:JSON.stringify(body)});
      onUpdate(result); notify(settings ? "Preferences saved." : "Profile saved.");
    } catch (error) { notify(message(error), true); } finally { setBusy(false); }
  }
  return <section className="panel data-panel account-panel"><header><h2>{settings ? "Appearance" : "Account details"}</h2></header><form className="stack" onSubmit={save}>
    {settings ? <label className="form-field">Color theme<select key={user.theme} name="theme" defaultValue={user.theme}><option value="light">Light</option><option value="dark">Dark</option></select></label> :
      <><label className="form-field">Display name<input name="name" defaultValue={user.name} required maxLength={100}/></label><label className="form-field">Email address<input value={user.email} readOnly/></label><label className="form-field">Role<input value={user.role} readOnly/></label></>}
    <div><Button disabled={busy}><Save size={16}/> Save changes</Button></div>
  </form></section>;
}

export function SystemView({ revision, retry }: {revision: number; retry: () => void}) {
  const result = useResource<{status:string; database:string; version:string; engine:string; max_upload_mb:number}>("/health", revision);
  if (result.error) return <Failure error={result.error} retry={retry}/>;
  if (result.loading || !result.data) return <Skeleton/>;
  const { status, database, version, engine, max_upload_mb } = result.data;
  return <section className="panel data-panel"><header className="panel-toolbar"><h2><Activity size={20}/> Platform services</h2><Button variant="outline" onClick={retry}>Check again</Button></header><div className="system-grid">
    {[["API status", status], ["Database", database], ["Database engine", engine], ["API version", version], ["Upload limit", max_upload_mb + " MB"]].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
  </div></section>;
}

export function ListView({ section, user, notify }: { section: string; user: User; notify: Notify }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<number>();
  const result = useResource<Page<Row>>("/" + section + "?page=" + page, revision);
  async function update(id: number, role?: string) {
    setBusy(id);
    try {
      await api(role ? "/users/" + id + "/role" : "/notifications/" + id, {method:"PATCH", body:role ? JSON.stringify({role}) : undefined});
      setRevision((value) => value + 1); notify(role ? "Role updated." : "Notification marked as read.");
    } catch (error) { notify(message(error), true); } finally { setBusy(undefined); }
  }
  if (result.error) return <Failure error={result.error} retry={() => setRevision((value) => value + 1)}/>;
  if (result.loading) return <Skeleton/>;
  const timestamp = {key:"created_at",label:"Date",render:(row: Row) => prettyDate(row.created_at)};
  const status = {key:"status",label:"Status",render:(row: Row) => <span className={"pill " + (row.status === "failed" ? "danger-text" : "")}>{String(row.status)}</span>};
  const heading = {etl:"Import history",audit:"Recent audit events",users:"Workspace users",notifications:"Recent notifications"}[section] ?? "Activity";
  let tableColumns;
  if (section === "etl") tableColumns = [...columns("filename"), status, timestamp, {key:"detail",label:"Processing details",render:(row:Row) => {
    const detail = row.detail as Row;
    if (!detail || !Object.keys(detail).length) return "—";
    return <details><summary>{row.status === "completed" ? detail.loaded_rows + " rows loaded" : "View details"}</summary><pre>{JSON.stringify(detail, null, 2)}</pre></details>;
  }}];
  else if (section === "audit") tableColumns = [...columns("action", "actor_id", "detail"), timestamp];
  else if (section === "users") tableColumns = [...columns("name", "email"), {key:"role",label:"Role",render:(row: Row) => Number(row.id) === user.id ?
    <span className="pill"><Shield size={13}/> {String(row.role)}</span> :
    <select key={String(row.role)} aria-label={"Role for " + row.name} disabled={busy === Number(row.id)} value={String(row.role)} onChange={(event) => update(Number(row.id), event.target.value)}>
      {["admin","manager","analyst","viewer"].map((role) => <option key={role}>{role}</option>)}
    </select>}];
  else tableColumns = [...columns("message"), timestamp, {key:"read",label:"Status",render:(row: Row) => row.read ?
    <span className="pill"><Check size={14}/> Read</span> : <Button variant="outline" onClick={() => update(Number(row.id))} disabled={busy === Number(row.id)}><Bell size={14}/> Mark as read</Button>}];
  return <section className="panel data-panel"><header><h2>{heading}</h2></header>{result.data?.items.length ?
    <Table label={heading} rows={result.data.items} columns={tableColumns}/> : <Empty title="No activity yet" detail="Related activity will appear here as you use the workspace."/>}
    <Pagination page={page} more={result.data?.has_more ?? false} setPage={setPage}/>
  </section>;
}
