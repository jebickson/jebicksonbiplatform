import csv
import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def safe_cell(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def sections(dataset, filters, dashboard, forecast, forecast_error):
    info = [("Dataset", dataset.name), ("Synthetic data", "Yes" if dataset.synthetic else "No"),
            ("Generated UTC", datetime.now(timezone.utc).isoformat(timespec="seconds"))]
    info.extend((key.title(), value or "All") for key, value in filters.items())
    kpis = dashboard["kpis"]
    summary = f'{kpis["orders"]:,} orders generated {kpis["revenue"]:,.2f} in revenue and {kpis["profit"]:,.2f} in net profit.'
    result = {
        "Business summary": [("Field", "Value"), *info, ("Summary", summary)],
        "Key metrics": [("Metric", "Current", "Previous"), *((key.replace("_", " ").title(), value, (dashboard["previous"] or {}).get(key)) for key, value in kpis.items())],
        "Sales performance": [("Product", "Revenue", "Profit", "Orders"), *((row["name"], row["revenue"], row["profit"], row["orders"]) for row in dashboard["products"])],
        "Revenue and financials": [("Month", "Revenue", "Profit", "Costs and expenses"), *((row["name"], row["revenue"], row["profit"], row["expenses"]) for row in dashboard["trend"])],
    }
    if forecast:
        result["Forecast evaluation"] = [("Model", "MAE", "RMSE"), *((key, value["mae"], value["rmse"]) for key, value in forecast["metrics"].items()),
                                         ("Selected model", forecast["model"], ""), ("Holdout start", forecast["holdout_start"], "")]
        result["Forecast"] = [("Date", "Forecast revenue"), *((row["name"], row["forecast"]) for row in forecast["future"])]
    else:
        result["Forecast"] = [("Status",), (forecast_error,)]
    return result


def render(sections, format):
    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        for name, rows in sections.items():
            writer.writerow([name])
            writer.writerows([safe_cell(value) for value in row] for row in rows)
            writer.writerow([])
        return output.getvalue().encode("utf-8-sig"), "text/csv"
    output = io.BytesIO()
    if format == "xlsx":
        book = Workbook()
        book.remove(book.active)
        for name, rows in sections.items():
            sheet = book.create_sheet(name)
            sheet.freeze_panes = "A2"
            for row in rows:
                sheet.append([safe_cell(value) for value in row])
            for column in sheet.columns:
                sheet.column_dimensions[column[0].column_letter].width = 29
        book.save(output)
        return output.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    styles = getSampleStyleSheet()
    story = [Paragraph("Jebickson BI | Business performance report", styles["Title"])]
    for name, rows in sections.items():
        story.append(Paragraph(name, styles["Heading2"]))
        cells = [[Paragraph(escape(str(value)) if value is not None else "—", styles["BodyText"]) for value in row] for row in rows]
        table = Table(cells, colWidths=[450 / len(rows[0])] * len(rows[0]), repeatRows=1)
        table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dceae7")),
                                   ("VALIGN", (0, 0), (-1, -1), "TOP"),
                                   ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f1f5f4")])]))
        story.extend((table, Spacer(1, 14)))
    SimpleDocTemplate(output, title="Jebickson BI | Business performance report").build(story)
    return output.getvalue(), "application/pdf"
