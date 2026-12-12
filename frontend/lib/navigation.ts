import { Activity, Bell, Bot, ChartColumnIncreasing, ChartNoAxesCombined, CircleDollarSign, Database, FileBarChart, Fingerprint, GitBranch, LayoutDashboard, Lightbulb, Package, ScanSearch, Search, Settings, ShieldCheck, SlidersHorizontal, Upload, UserRound, UsersRound, Wallet, type LucideIcon } from "lucide-react";

export const navigation: { name: string; links: {path: string; label: string; Icon: LucideIcon; admin?: boolean; manager?: boolean; editor?: boolean}[] }[] = [
  { name: "Workspace", links: [
    { path: "dashboard", label: "Executive Dashboard", Icon: LayoutDashboard },
    { path: "sales", label: "Sales Analytics", Icon: ChartColumnIncreasing },
    { path: "revenue", label: "Revenue Analytics", Icon: CircleDollarSign },
    { path: "customers", label: "Customer Analytics", Icon: UsersRound },
    { path: "financial", label: "Financial Analytics", Icon: Wallet },
    { path: "inventory", label: "Inventory Analytics", Icon: Package },
  ] },
  { name: "Data", links: [
    { path: "data-sources", label: "Data Sources", Icon: Database },
    { path: "upload", label: "Dataset Upload", Icon: Upload, editor: true },
    { path: "explorer", label: "Data Explorer", Icon: Search },
    { path: "quality", label: "Data Quality", Icon: ShieldCheck },
    { path: "compare", label: "Dataset Comparison", Icon: ChartColumnIncreasing },
    { path: "etl", label: "ETL Pipeline", Icon: GitBranch },
  ] },
  { name: "Intelligence", links: [
    { path: "assistant", label: "AI Business Assistant", Icon: Bot },
    { path: "forecast", label: "Sales Forecasting", Icon: ChartNoAxesCombined, editor: true },
    { path: "scenario", label: "What-if Simulator", Icon: SlidersHorizontal },
    { path: "insights", label: "Business Insights", Icon: Lightbulb },
    { path: "anomalies", label: "Anomaly Detection", Icon: ScanSearch, editor: true },
    { path: "reports", label: "Reports", Icon: FileBarChart },
  ] },
  { name: "Administration", links: [
    { path: "notifications", label: "Notifications", Icon: Bell },
    { path: "users", label: "User Management", Icon: ShieldCheck, admin: true },
    { path: "audit", label: "Audit Logs", Icon: Fingerprint, manager: true },
    { path: "settings", label: "Settings", Icon: Settings },
    { path: "profile", label: "User Profile", Icon: UserRound },
    { path: "system", label: "System Health", Icon: Activity },
  ] },
];

export const pages = navigation.flatMap((group) => group.links);
export const demoPages = new Set(["dashboard", "sales", "revenue", "customers", "financial", "inventory", "assistant", "forecast", "scenario", "insights", "reports", "system", "quality", "explorer"]);
export const descriptions: Record<string, string> = {
  dashboard: "Track business performance and compare results across reporting periods.",
  sales: "Compare sales across products, categories, and regions.",
  revenue: "Review revenue trends and identify the strongest sources of revenue.",
  customers: "Explore customer value and groups based on purchasing behavior.",
  financial: "Track net profit, operating expenses, and cost of sales.",
  inventory: "Review the latest recorded stock levels in your selected period.",
  "data-sources": "Manage imported datasets, quality scores, and data sources.",
  upload: "Preview, map, and import a business dataset.",
  explorer: "Search and inspect cleaned transactions in the active dataset.",
  quality: "Review import completeness, duplicate records, and invalid source values.",
  compare: "Compare key metrics across two of your datasets using a shared set of filters.",
  etl: "Track extraction, transformation, and loading results for each import.",
  assistant: "Ask questions about the selected dataset using the local analytics engine.",
  forecast: "Compare a rolling baseline and Ridge regression on a chronological holdout.",
  scenario: "Adjust volume, prices, discounts, and costs using the selected dataset as a baseline.",
  insights: "Review rule-based signals, business opportunities, and the evidence behind them.",
  anomalies: "Use Isolation Forest to find unusual activity in the selected transactions.",
  reports: "Download a business summary with KPIs, financials, and available forecast results.",
  notifications: "Review import and workspace activity.",
  users: "Review workspace accounts and assign access roles.",
  audit: "Review recorded changes and security events.",
  settings: "Manage the appearance of your workspace.",
  profile: "View your account details and update your display name.",
  system: "Check API availability and database connectivity.",
};
