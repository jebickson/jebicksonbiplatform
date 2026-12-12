"use client";

import dynamic from "next/dynamic";
import { ArrowDownRight, ArrowUpRight, Banknote, CircleDollarSign, Percent, ShoppingBag, TrendingUp, UserRoundPlus, UsersRound, Wallet } from "lucide-react";
import { useResource } from "@/hooks/use-resource";
import type { Dashboard, Point } from "@/types";
import { Empty, Failure, Skeleton } from "./states";
import { columns, prettyDate, Table } from "./table";
import { ExecutiveView } from "./business-views";

const Chart = dynamic(() => import("./visualization").then((module) => module.Visualization), { ssr: false, loading: () => <Skeleton/> });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

const metrics = [
  { key: "revenue", label: "Total Revenue", icon: CircleDollarSign, format: "money" },
  { key: "profit", label: "Net Profit", icon: Wallet, format: "money" },
  { key: "orders", label: "Total Orders", icon: ShoppingBag, format: "number" },
  { key: "customers", label: "Total Customers", icon: UsersRound, format: "number" },
  { key: "aov", label: "Average Order Value", icon: Banknote, format: "money" },
  { key: "margin", label: "Profit Margin", icon: Percent, format: "percent" },
  { key: "revenue_growth", label: "Revenue Growth", icon: TrendingUp, format: "percent" },
  { key: "customers_growth", label: "Customer Growth", icon: UserRoundPlus, format: "percent" },
] as const;

const displayed: Record<string, string[]> = {
  sales: ["revenue", "orders", "aov"], revenue: ["revenue", "revenue_growth", "aov"],
  customers: ["customers", "customers_growth", "aov"], financial: ["profit", "margin", "revenue"],
};
const rev = [{ key: "revenue", label: "Revenue" }];
const profit = [{ key: "profit", label: "Profit" }];
const orders = [{ key: "orders", label: "Orders" }];

export function AnalyticsView({ path, section, revision, retry }: {path: string; section: string; revision: number; retry: () => void}) {
  const result = useResource<Dashboard>(path, revision);
  const details = useResource<Dashboard>(section === "dashboard" ? path.replace("/dashboard", "/analytics/customers") : null, revision);
  if (result.loading) return <Skeleton/>;
  if (result.error) return <Failure error={result.error} retry={retry}/>;
  const data = result.data;
  if (!data || !data.kpis.records) return <Empty title="No matching business records" detail="Change your date range, region, or category to see results."/>;
  const { kpis, previous } = data;
  const change = (key: string) => {
    const old = previous?.[key];
    const current = kpis[key];
    if (key.endsWith("growth") || !old || current == null) return null;
    return (current - old) / Math.abs(old) * 100;
  };
  const format = (key: string, kind: string) => {
    const value = kpis[key];
    if (value == null) return "—";
    if (kind === "money") return dollars.format(value);
    return number.format(value) + (kind === "percent" ? "%" : "");
  };
  const is = (...areas: string[]) => section === "dashboard" || areas.includes(section);
  const segmentRows = (section === "dashboard" ? details.data?.segments : data.segments) ?? [];
  const segmentStatus = section === "dashboard" ? details.data?.segment_status : data.segment_status;
  return <>
    {section !== "inventory" && <div className="overview-subhead"><div><h2>Performance overview</h2>
      <span>{number.format(Number(kpis.records))} matching records{data.previous_period && " · Compared with " + prettyDate(data.previous_period.start) + " – " + prettyDate(data.previous_period.end)}</span></div>
      <span className="live"><i/> Dataset connected</span></div>}
    {section !== "inventory" && <div className="metric-grid">{metrics.filter(({key}) => !displayed[section] || displayed[section].includes(key)).map(({key, label, icon: Icon, format: kind}) => {
      const delta = change(key);
      const old = previous?.[key];
      return <article className="panel metric" key={key}><div><h3>{label}</h3><span className="metric-icon"><Icon size={16}/></span></div><strong>{format(key, kind)}</strong>
        <small>{delta === null ? (old === 0 ? "Previous period: 0" : key.endsWith("growth") && kpis[key] === null ? "No comparable previous period" : "Selected period") :
          <><span className={delta >= 0 ? "positive" : "negative"}>{delta >= 0 ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>} {number.format(Math.abs(delta))}%</span> vs previous period</>}</small>
      </article>;
    })}</div>}
    {section === "dashboard" && data.brief && <ExecutiveView brief={data.brief}/>}
    {section === "financial" && <div className="metric-grid">{[["Cost of sales", "cost"], ["Operating expenses", "expenses"]].map(([label, key]) => <article className="panel metric" key={key}><h3>{label}</h3><strong>{format(key, "money")}</strong><small>Selected period</small></article>)}</div>}
    {section === "inventory" ? <section className="panel data-panel"><header><h2>Current stock snapshots</h2><p>Latest matching record per product. Up to 100 products, with lowest stock first.</p></header>
      {data.inventory?.length ? <Table rows={data.inventory} label="Inventory levels" columns={columns("name", "stock", "date")}/> : <Empty title="No recorded stock levels" detail="Import a dataset with a stock column to see inventory."/>}</section> :
    <div className="chart-grid">
      {is("sales","revenue") && <Chart title="Monthly Revenue Trend" detail="Revenue by transaction month" data={data.trend} series={rev}/>}
      {is("sales","revenue") && <Chart title="Sales by Category" detail="Revenue across product categories" data={data.categories} series={rev} kind="bar"/>}
      {is("sales","revenue") && <Chart title="Regional Sales Performance" detail="Highest revenue regions" data={data.regions} series={rev} kind="bar"/>}
      {is("financial","revenue") && <Chart title="Revenue vs Expenses" detail="Expenses include cost of sales" data={data.trend} series={[...rev, {key:"expenses",label:"Costs and expenses"}]}/>}
      {is("financial") && <Chart title="Profit Trend" detail="Monthly net profit" data={data.trend} series={profit}/>}
      {is("sales") && <Chart title="Top Performing Products" detail="Top eight products by revenue" data={data.products.slice(0, 8)} series={rev} kind="bar"/>}
      {section === "sales" && data.product_profit && <Chart title="Product Profitability" detail="Top eight products by recorded profit" data={data.product_profit.slice(0, 8)} series={profit} kind="bar"/>}
      {is("customers") && <Chart title="Customer Segmentation" detail={segmentStatus ?? "RFM segments from K-means clustering"} data={segmentRows} series={[{key:"customers",label:"Customers"}]} kind="bar" monetary={false}/>}
      {is("sales") && <Chart title="Order Status Distribution" detail="Distinct orders per recorded status" data={data.statuses} series={orders} kind="bar" monetary={false}/>}
      {section === "customers" && <Chart title="Top Customers" detail="Highest revenue customer names" data={data.customers?.slice(0, 8) ?? []} series={rev} kind="bar"/>}
    </div>}
    {section === "customers" && segmentRows.length > 0 && <section className="panel data-panel"><header><h2>Segment characteristics</h2></header><Table label="Customer segments" rows={segmentRows as Point[]} columns={columns("name", "customers", "recency", "frequency", "monetary")}/></section>}
    {details.error && <Failure error={details.error} retry={retry}/>}
  </>;
}
