"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, ChevronRight, CircleHelp, Database, Download, LogOut, Maximize, Menu, Minimize, Moon, PanelLeftClose, PanelLeftOpen, RotateCw, Sun, Upload, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { Brand } from "./brand";
import { Button } from "./ui/button";
import { Empty, Failure, Skeleton } from "./states";
import { demoPages, descriptions, navigation, pages } from "@/lib/navigation";
import { api, download, message, ApiError } from "@/services/api";
import { useResource } from "@/hooks/use-resource";
import type { Dataset, Filters, Page, User } from "@/types";
import { AnalyticsView } from "./analytics-view";
import { DataSources, Explorer, ImportPage } from "./data-views";
import { Assistant, AnomalyView, ForecastView, ReportsView } from "./intelligence-views";
import { AccountView, ListView, SystemView } from "./settings-views";
import { InsightsView, ScenarioView } from "./business-views";
import { CommandPalette, CompareView, QualityView } from "./workspace-tools";

const blankFilters: Filters = { start: "", end: "", region: "", category: "" };
const filterPages = new Set(["dashboard", "sales", "revenue", "customers", "financial", "inventory", "assistant", "forecast", "anomalies", "reports", "scenario", "insights", "compare"]);
const datasetPages = new Set([...filterPages, "explorer", "quality"]);
const analyticsPages = new Set(["dashboard", "sales", "revenue", "customers", "financial", "inventory"]);
const filterLabels = { start: "Start date", end: "End date", region: "Region", category: "Category" };

const guest: User = { id: 0, email: "", name: "Public demo", role: "viewer", theme: "light" };

export function Workspace({ section, demo = false }: {section: string; demo?: boolean}) {
  const router = useRouter();
  const [user, setUser] = useState<User | undefined>(demo ? guest : undefined);
  const [authError, setAuthError] = useState("");
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<number>();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [filters, setFilters] = useState(blankFilters);
  const [toast, setToast] = useState<{text: string; error?: boolean}>();
  const [busy, setBusy] = useState(false);
  const [recordSearch, setRecordSearch] = useState({ term: "", timestamp: 0 });
  const [presenting, setPresenting] = useState(false);
  const reduced = useReducedMotion();
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const recordStorage = demo ? "jb_demo_search_order" : "jb_search_order";
  const data = useResource<Page<Dataset>>(user && !demo ? "/datasets" : null, version);
  const publicData = useResource<Dataset>(demo ? "/demo/dataset" : null, version);
  const active = demo ? publicData.data?.id : selected ?? data.data?.items[0]?.id;
  const extraDataset = useResource<Dataset>(!demo && user && active && data.data && !data.data.items.some((item) => item.id === active) ? "/datasets/" + active : null, version);
  const dataset = demo ? publicData.data : (data.data?.items.find((item) => item.id === active) ?? extraDataset.data);
  const options = useResource<{regions: string[]; categories: string[]}>(active && filterPages.has(section) ? (demo ? "/demo" : "/datasets/" + active) + "/options" : null, version);
  const health = useResource<{demo_enabled: boolean}>(!demo && user && datasetPages.has(section) && !dataset ? "/health" : null);
  const page = pages.find((entry) => entry.path === section)!;
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const notify = useCallback((text: string, error?: boolean) => setToast({ text, error }), []);
  const choose = useCallback((id: number) => {
    setSelected(id);
    setFilters(blankFilters);
    localStorage.setItem("jb_dataset", String(id));
    sessionStorage.removeItem("jb_filters");
  }, []);

  useEffect(() => {
    (demo ? Promise.resolve(guest) : api<User>("/auth/me")).then((info) => {
      setUser(demo && localStorage.getItem("jb_demo_theme") === "dark" ? {...info, theme: "dark"} : info);
      const id = demo ? 0 : Number(localStorage.getItem("jb_dataset"));
      if (id > 0) setSelected(id);
      try {
        const saved = JSON.parse(sessionStorage.getItem(demo ? "jb_demo_filters" : "jb_filters") ?? "null");
        if (saved?.id === id && Object.keys(blankFilters).every((key) => typeof saved.value?.[key] === "string")) setFilters(saved.value);
      } catch {
        sessionStorage.removeItem(demo ? "jb_demo_filters" : "jb_filters");
      }
      setCollapsed(localStorage.getItem("jb_sidebar") === "collapsed");
      if (section === "explorer") {
        const term = sessionStorage.getItem(recordStorage);
        if (term) {
          sessionStorage.removeItem(recordStorage);
          setRecordSearch({ term, timestamp: Date.now() });
        }
      }
    }).catch((error) => {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
      else setAuthError(message(error));
    });
  }, [router, demo, section, recordStorage]);

  useEffect(() => {
    const sync = () => setPresenting(document.fullscreenElement === mainRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!mobile) return;
    closeButton.current?.focus();
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobile(false);
        menuButton.current?.focus();
      }
      if (event.key === "Tab" && sidebarRef.current) {
        const items = Array.from(sidebarRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"))
          .filter((item) => item.getClientRects().length);
        const first = items[0], last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [mobile]);

  async function theme() {
    if (!user) return;
    if (demo) {
      const theme = user.theme === "dark" ? "light" : "dark";
      localStorage.setItem("jb_demo_theme", theme);
      setUser({...user, theme});
      return;
    }
    try {
      setUser(await api<User>("/users/me/preferences", { method: "PATCH", body: JSON.stringify({ theme: user.theme === "dark" ? "light" : "dark" }) }));
    } catch (error) { notify(message(error), true); }
  }

  async function logout() {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) { notify(message(error), true); return; }
    }
    localStorage.removeItem("jb_dataset");
    sessionStorage.removeItem("jb_filters");
    router.replace("/login");
  }

  async function addDemo() {
    setBusy(true);
    try {
      const result = await api<Dataset>("/datasets/demo", { method: "POST" });
      choose(result.id);
      refresh();
      notify("Synthetic retail dataset imported.");
    } catch (error) { notify(message(error), true); }
    finally { setBusy(false); }
  }

  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const base = demo ? "/demo" : active ? "/datasets/" + active : "";
  const route = (path: string) => demo ? (path === "dashboard" ? "/demo" : "/demo/" + path) : "/" + path;
  const query = params.toString();
  const filtered = (suffix: string, extra?: Record<string, string>) => {
    const search = new URLSearchParams(query);
    Object.entries(extra ?? {}).forEach(([key, value]) => search.set(key, value));
    return base + suffix + (search.size ? "?" + search : "");
  };

  async function exportCsv() {
    setBusy(true);
    try {
      await download(filtered("/reports/csv"), "jebickson-bi-" + active + ".csv");
      notify("Report downloaded.");
    } catch (error) { notify(message(error), true); }
    finally { setBusy(false); }
  }

  if (!user) return <main className="boot"><Brand/>{authError ? <Failure error={authError} retry={() => window.location.reload()}/> : <Skeleton/>}</main>;

  const names = navigation.find((group) => group.links.some((link) => link.path === section))?.name;
  const editor = user.role !== "viewer";
  const manager = user.role === "manager" || user.role === "admin";
  const permitted = (entry: typeof page) => demo ? demoPages.has(entry.path) : (!entry.admin || user.role === "admin") && (!entry.manager || manager) && (!entry.editor || editor);
  const findDataset = (id: number) => { if (!demo) choose(id); router.push(route("dashboard")); };
  const findOrder = (id: number, term: string) => {
    if (!demo && id !== active) choose(id);
    if (section === "explorer") setRecordSearch({ term, timestamp: Date.now() });
    else {
      sessionStorage.setItem(recordStorage, term);
      router.push(route("explorer"));
    }
  };
  async function presentation() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (mainRef.current?.requestFullscreen) await mainRef.current.requestFullscreen();
      else notify("Full-screen presentation is unavailable in this browser.", true);
    } catch { notify("The browser could not change full-screen mode.", true); }
  }
  const changeFilters = (value: Filters) => {
    setFilters(value);
    if (demo) sessionStorage.setItem("jb_demo_filters", JSON.stringify({ id: 0, value }));
    else if (active) {
      localStorage.setItem("jb_dataset", String(active));
      sessionStorage.setItem("jb_filters", JSON.stringify({ id: active, value }));
    }
  };
  const clearSelection = () => { localStorage.removeItem("jb_dataset"); sessionStorage.removeItem("jb_filters"); setSelected(undefined); setFilters(blankFilters); refresh(); };
  const selectItems = dataset && !data.data?.items.some((item) => item.id === dataset.id) ? [dataset, ...(data.data?.items ?? [])] : (data.data?.items ?? []);
  let content: React.ReactNode;
  if (!permitted(page)) content = <Failure error="Your current role does not have access to this page."/>;
  else if (demo && datasetPages.has(section) && !dataset) content = publicData.error ? <Failure error={publicData.error} retry={refresh}/> : <Skeleton/>;
  else if (datasetPages.has(section) && !dataset) {
    content = data.error ? <Failure error={data.error} retry={refresh}/> : data.loading || extraDataset.loading ? <Skeleton/> :
      <Empty title={extraDataset.error ? "Dataset unavailable" : editor ? "Add a dataset to get started" : "No datasets available"} detail={extraDataset.error ? "The selected dataset is no longer available." : editor ? "Upload a business dataset or explore a synthetic retail dataset with 6,400 transactions." : "This account has no imported datasets."}>
        {extraDataset.error ? <Button onClick={clearSelection}>Clear selection</Button> : editor && <div className="button-row"><Button asChild><Link href="/upload"><Upload size={16}/> Upload dataset</Link></Button>{health.data?.demo_enabled && <Button variant="outline" onClick={addDemo} disabled={busy}><Database size={16}/> {busy ? "Importing…" : "Load synthetic demo"}</Button>}</div>}
      </Empty>;
  } else if (analyticsPages.has(section)) content = <AnalyticsView path={filtered(section === "dashboard" ? "/dashboard" : "/analytics/" + section)} section={section} revision={version} retry={refresh}/>;
  else if (section === "data-sources") content = <DataSources active={active} select={choose} refresh={refresh} clearSelection={clearSelection} revision={version} notify={notify} editor={editor}/>;
  else if (section === "upload") content = <ImportPage onImport={(id) => { choose(id); refresh(); router.push("/dashboard"); }} notify={notify}/>;
  else if (section === "explorer") content = <Explorer key={base + recordSearch.timestamp} base={base} revision={version} initialQuery={recordSearch.term}/>;
  else if (section === "quality" && dataset) content = <QualityView dataset={dataset}/>;
  else if (section === "compare" && dataset) content = <CompareView key={base} active={dataset} choices={selectItems} query={query} revision={version}/>;
  else if (section === "assistant") content = <Assistant key={base + query} path={filtered("/assistant")}/>;
  else if (section === "forecast") content = <ForecastView key={base + query} path={(horizon, metric) => filtered("/forecast", { horizon, metric })}/>;
  else if (section === "scenario") content = <ScenarioView path={filtered("/scenario")} revision={version} retry={refresh}/>;
  else if (section === "insights") content = <InsightsView path={filtered("/insights")} revision={version} retry={refresh}/>;
  else if (section === "anomalies") content = <AnomalyView key={base + query} path={(mode) => filtered("/anomalies", { mode })}/>;
  else if (section === "reports") content = <ReportsView key={base} base={base} path={(format) => filtered("/reports/" + format)} notify={notify} demo={demo}/>;
  else if (section === "settings" || section === "profile") content = <AccountView key={section} user={user} settings={section === "settings"} onUpdate={setUser} notify={notify}/>;
  else if (section === "system") content = <SystemView revision={version} retry={refresh}/>;
  else content = <ListView key={section} section={section} user={user} notify={notify}/>;

  return <div className={"workspace" + (collapsed ? " collapsed" : "") + (mobile ? " mobile-open" : "")} data-theme={user.theme}>
    <a href="#main" className="skip-link">Skip to content</a>
    {mobile && <button className="backdrop" aria-label="Close navigation overlay" onClick={() => { setMobile(false); menuButton.current?.focus(); }}/>}
    <aside className="sidebar" ref={sidebarRef} aria-label="Workspace navigation" role={mobile ? "dialog" : undefined} aria-modal={mobile || undefined}>
      <div className="sidebar-top"><Brand href={route("dashboard")} compact={collapsed}/><button aria-label="Collapse navigation" className="icon-button collapse-wide" onClick={() => { setCollapsed(!collapsed); localStorage.setItem("jb_sidebar", collapsed ? "expanded" : "collapsed"); }}>{collapsed ? <PanelLeftOpen size={17}/> : <PanelLeftClose size={17}/>}</button><button ref={closeButton} className="icon-button close-mobile" aria-label="Close navigation" onClick={() => { setMobile(false); menuButton.current?.focus(); }}><X size={20}/></button></div>
      <nav>{navigation.map((group) => ({...group, links: group.links.filter(permitted)})).filter((group) => group.links.length).map((group) => <section key={group.name} aria-label={group.name}><h2>{group.name}</h2>{group.links.map(({path, label, Icon}) => <Link key={path} href={route(path)} title={label} aria-label={label} aria-current={section === path ? "page" : undefined} onClick={() => setMobile(false)}><Icon size={17}/><span>{label}</span></Link>)}</section>)}</nav>
      <Link href={demo ? "/register" : "/profile"} className="sidebar-user" title={demo ? "Create account" : "User profile"}><span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span><span><strong>{user.name}</strong><small>{demo ? "Synthetic data" : user.role}</small></span><ChevronRight size={15}/></Link>
    </aside>
    <div className="workspace-body" inert={mobile || undefined}>
      <header className="topbar"><div className="breadcrumbs"><button ref={menuButton} className="icon-button menu-toggle" aria-label="Open navigation" aria-expanded={mobile} onClick={() => setMobile(true)}><Menu size={21}/></button><span>{names}</span><ChevronRight size={14}/><strong>{page.label}</strong></div>
        <div className="topbar-actions"><CommandPalette links={pages.filter(permitted).map(({path, label}) => ({label, href: route(path)}))} demo={demo} onDataset={findDataset} onRecord={findOrder}/><Link href={route("system")} className="icon-button optional-action" aria-label="System health"><CircleHelp size={18}/></Link><button className="icon-button" aria-label={user.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={theme}>{user.theme === "dark" ? <Sun size={18}/> : <Moon size={18}/>}</button>{demo ? <Link className="button button-outline" href="/login">Sign in</Link> : <><Link className="icon-button" href="/notifications" aria-label="Notifications"><Bell size={18}/></Link><button onClick={logout} className="icon-button" aria-label="Sign out"><LogOut size={18}/></button></>}</div>
      </header>
      <main ref={mainRef} className="workspace-main" id="main" tabIndex={-1}>
        <motion.div initial={reduced ? false : {opacity: 0, y: 4}} animate={{opacity: 1, y: 0}} transition={{duration: 0.18}}>
          <div className="page-heading"><div><h1>{page.label}</h1><p>{descriptions[section]}</p></div><div className="button-row">
            {dataset && filterPages.has(section) && <Button variant="outline" onClick={refresh}><RotateCw size={15}/> Refresh</Button>}
            {dataset && section === "dashboard" && <Button variant="outline" onClick={presentation}>{presenting ? <Minimize size={15}/> : <Maximize size={15}/>} {presenting ? "Exit full screen" : "Present"}</Button>}
            {dataset && section === "dashboard" && <Button onClick={exportCsv} disabled={busy}><Download size={16}/> Export</Button>}
          </div></div>
          {dataset && datasetPages.has(section) && <div className="filter-bar">
            <label className="dataset-filter">{demo ? "Public dataset · Read only" : "Dataset"}<span className="select-wrap"><Database size={15}/><select aria-label="Dataset" disabled={demo} value={active} onChange={(event) => choose(Number(event.target.value))}>
              {selectItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select><ChevronDown size={14}/></span></label>
            {filterPages.has(section) && <>{(["start", "end"] as const).map((key) => <label key={key}>{filterLabels[key]}<input type="date" value={filters[key]} onChange={(event) => changeFilters({...filters, [key]: event.target.value})}/></label>)}
              {(["region", "category"] as const).map((key) => <label key={key}>{filterLabels[key]}<select aria-label={filterLabels[key]} value={filters[key]} onChange={(event) => changeFilters({...filters, [key]: event.target.value})}><option value="">All {key === "region" ? "regions" : "categories"}</option>{options.data?.[key === "region" ? "regions" : "categories"].map((value) => <option key={value}>{value}</option>)}</select></label>)}
              {query && <Button variant="ghost" onClick={() => changeFilters(blankFilters)}>Clear</Button>}
            </>}
          </div>}
          {dataset && datasetPages.has(section) && options.error && <Failure error={options.error} retry={refresh}/>}
          {content}
        </motion.div>
      </main>
    </div>
    {toast && <div className={"toast" + (toast.error ? " toast-error" : "")} role={toast.error ? "alert" : "status"}>{toast.text}<button className="icon-button" onClick={() => setToast(undefined)} aria-label="Dismiss notification"><X size={16}/></button></div>}
  </div>;
}
