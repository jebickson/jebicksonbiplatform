export type User = { id: number; email: string; name: string; role: string; theme: "light" | "dark" };
export type Dataset = { id: number; name: string; filename: string; row_count: number; synthetic: boolean; quality: number; created_at: string;
  details?: {input_rows: number; loaded_rows: number; duplicates: number; invalid_rows: number; invalid_by_field: Record<string, number>; missing: Record<string, number>} };
export type Page<T> = { items: T[]; has_more: boolean };
export type Filters = { start: string; end: string; region: string; category: string };
export type Row = Record<string, unknown>;
export type Point = { name: string } & Record<string, string | number>;
export type Kpis = Record<string, number | null>;
export type ExecutiveBrief = { summary: string; health: { score: number | null; components: {
  name: string; low: number; high: number; inverse: boolean; value: number | null; points: number | null; weight: number;
}[] } };
export type Insights = ExecutiveBrief & { signals: {title: string; evidence: string; action: string; kind: "alert" | "insight"}[] };
export type ScenarioBaseline = { units: number; revenue: number; cost: number; overhead: number; profit: number; price: number; unit_cost: number; discount: number };
export type Dashboard = {
  kpis: Kpis; previous: Kpis | null; previous_period: {start: string; end: string} | null;
  bounds: {start: string | null; end: string | null}; trend: Point[]; categories: Point[];
  regions: Point[]; products: Point[]; statuses: Point[]; customers?: Point[];
  segments?: Point[]; segment_status?: string; inventory?: Point[]; product_profit?: Point[]; brief?: ExecutiveBrief;
};
export type ForecastMetric = "revenue" | "profit";
export type Forecast = { model: string; metric: ForecastMetric; horizon: number; training_days: number; holdout_days: number;
  holdout_start: string; metrics: Record<string, {mae: number; rmse: number}>; history: Point[]; future: Point[] };
