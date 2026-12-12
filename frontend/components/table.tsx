import type { Row } from "@/types";

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function Table({ rows, columns, label }: { rows: Row[]; columns: {key: string; label: string; render?: (row: Row) => React.ReactNode}[]; label: string }) {
  return <div className="table-wrap" tabIndex={0} role="region" aria-label={label}>
    <table><thead><tr>{columns.map(({key,label}) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={String(row.id ?? row.name ?? index)}>{columns.map(({key,render}) => <td key={key}>{render ? render(row) : valueText(row[key])}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function columns(...keys: string[]) {
  return keys.map((key) => ({ key, label: key.replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase()) }));
}

export function prettyDate(value: unknown) {
  if (typeof value !== "string") return "—";
  const date = new Date(value.length === 10 ? value + "T00:00:00Z" : value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat("en", {dateStyle: "medium", timeZone: "UTC"}).format(date);
}
