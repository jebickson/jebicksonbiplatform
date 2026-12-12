from collections import defaultdict

from sqlalchemy import case, select

from app.analytics import breakdown, dashboard, total, where
from app.ml import anomalies
from app.models import Record as R


def money(value):
    return f"${value:,.2f}"


def health_score(current, previous):
    if not current["records"]:
        return {"score": None, "components": []}
    growth = bool(previous and previous["records"])
    revenue = current["revenue"]
    specs = [
        ("Profit margin", current["margin"] if revenue else None, 0, 20, 40, False),
        ("Revenue change", current["revenue_growth"] if growth else None, -10, 10, 30, False),
        ("Customer change", current["customers_growth"] if growth else None, -10, 10, 20, False),
        ("Operating expenses / revenue", current["expenses"] / revenue * 100 if revenue else None, 0, 30, 10, True),
    ]
    parts = []
    for name, value, low, high, weight, inverse in specs:
        ratio = None if value is None else max(0, min(1, (value - low) / (high - low)))
        points = None if ratio is None else round((1 - ratio if inverse else ratio) * weight, 2)
        parts.append({"name": name, "value": round(value, 2) if value is not None else None,
                      "low": low, "high": high, "inverse": inverse, "points": points, "weight": weight})
    available = sum(part["weight"] for part in parts if part["points"] is not None)
    score = round(100 * sum(part["points"] or 0 for part in parts) / available) if available else None
    return {"score": score, "components": parts}


def summary(data):
    current, previous = data["kpis"], data["previous"]
    if not current["records"]:
        return "No records match the selected filters."
    text = (f'{current["orders"]:,} orders generated {money(current["revenue"])} in revenue '
            f'and {money(current["profit"])} in recorded profit, a {current["margin"]:.1f}% margin.')
    change = current["revenue_growth"]
    if previous and previous["records"] and change is not None:
        text += f" Revenue changed {change:+.1f}% from the previous comparable period."
    if data["products"]:
        leader = data["products"][0]
        text += f' {leader["name"]} led revenue at {money(leader["revenue"])}.'
    return text


def executive_dashboard(db, dataset_id, filters):
    data = dashboard(db, dataset_id, filters)
    data["brief"] = {"summary": summary(data), "health": health_score(data["kpis"], data["previous"])}
    return data


def scenario_baseline(db, scope):
    unit_price = R.extra["unit_price"].as_float()
    discount = R.extra["discount"].as_float()
    list_total = unit_price * R.quantity
    gross = case((list_total >= R.revenue, list_total),
                 (discount.between(0, 0.99), R.revenue / (1 - discount)), else_=R.revenue)
    units, revenue, cost, overhead, gross_revenue = db.execute(
        select(total(R.quantity), total(R.revenue), total(R.cost), total(R.expenses), total(gross)).where(scope)
    ).one()
    return {
        "units": units, "revenue": round(revenue, 2), "cost": round(cost, 2), "overhead": round(overhead, 2),
        "profit": round(revenue - cost - overhead, 2),
        "price": float(gross_revenue / units) if units else 0,
        "unit_cost": cost / units if units else 0,
        "discount": float(100 * (1 - revenue / gross_revenue)) if gross_revenue else 0,
    }


def seasonality(trend):
    years = defaultdict(dict)
    for row in trend:
        year, month = row["name"].split("-")
        years[year][month] = row["revenue"]
    ratios = defaultdict(list)
    for months in years.values():
        if len(months) < 12:
            continue
        average = sum(months.values()) / 12
        if average > 0:
            for month, revenue in months.items():
                ratios[month].append(revenue / average)
    signals = [(month, values) for month, values in ratios.items() if len(values) >= 2 and min(values) >= 1.15]
    if not signals:
        return None
    month, values = max(signals, key=lambda item: sum(item[1]) / len(item[1]))
    return f"Month {month} exceeded its annual monthly average by at least 15% in each of {len(values)} complete years."


def insights(db, dataset_id, filters, include_anomalies=True):
    data = dashboard(db, dataset_id, filters)
    current, previous = data["kpis"], data["previous"]
    result = {"summary": summary(data), "health": health_score(current, previous), "signals": []}
    if not current["records"]:
        return result
    scope = where(dataset_id, filters)

    def add(title, evidence, action, kind="insight"):
        result["signals"].append({"title": title, "evidence": evidence, "action": action, "kind": kind})

    if previous and previous["records"]:
        change = current["revenue_growth"]
        if change is not None:
            add("Revenue change", f"Revenue changed {change:+.1f}% versus the previous period.",
                "Compare sales by region and product to identify the main contributors.",
                "alert" if change <= -10 else "insight")
        margin = current["margin"] - previous["margin"]
        add("Profit margin change", f"Margin moved {margin:+.1f} percentage points.",
            "Review discounts and variable costs for the largest product groups.",
            "alert" if margin <= -3 else "insight")
        if current["expenses"] > previous["expenses"]:
            change = current["expenses"] - previous["expenses"]
            add("Operating expenses increased", f"Operating expenses rose by {money(change)}.",
                "Compare the expense increase with the change in revenue.", "alert")
    winners = breakdown(db, scope, R.product_name, "profit", 1, R.product_id)
    if winners:
        item = winners[0]
        add("Highest profit product", f'{item["name"]} recorded {money(item["profit"])} in profit.',
            "Review availability and demand for this product.")
    losers = breakdown(db, scope, R.product_name, "loss", 1, R.product_id)
    if losers and losers[0]["profit"] < 0:
        item = losers[0]
        add("Loss-making product", f'{item["name"]} recorded {money(item["profit"])} in profit.',
            "Check product costs and discounting before changing price.", "alert")
    customers = breakdown(db, scope & (R.customer_id != "unknown"), R.customer_name, limit=1, identity=R.customer_id)
    if customers:
        item = customers[0]
        add("High-value customer", f'{item["name"]} generated {money(item["revenue"])}.',
            "Review retention opportunities for the highest-value customers.")
    regions = breakdown(db, scope, R.region, "loss", 250)
    qualified = [row for row in regions if row["revenue"] > 0 and row["orders"] >= 5]
    if len(qualified) >= 2:
        weakest = min(qualified, key=lambda row: row["profit"] / row["revenue"])
        margin = 100 * weakest["profit"] / weakest["revenue"]
        if margin < current["margin"] - 1:
            add("Regional margin opportunity", f'{weakest["name"]} has a {margin:.1f}% margin versus {current["margin"]:.1f}% overall.',
                "Compare product mix, pricing, and costs within that region.")
    seasonal = seasonality(data["trend"])
    if seasonal:
        add("Recurring seasonal strength", seasonal, "Check staffing and inventory ahead of the recurring peak.")
    if include_anomalies:
        try:
            flagged = anomalies(db, scope, "transactions")
        except ValueError:
            flagged = None
        if flagged and flagged["items"]:
            first = flagged["items"][0]
            add("Unusual transactions", f'Isolation Forest flagged {len(flagged["items"])} displayed transactions. Order {first["order"]} ranked highest.',
                "Review flagged transactions against their source records.", "alert")
    return result
