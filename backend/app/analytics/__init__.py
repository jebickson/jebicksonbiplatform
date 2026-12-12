from datetime import date, timedelta

from sqlalchemy import String, and_, case, cast, distinct, func, select

from app.models import Record as R


def where(dataset_id, filters):
    rules = [R.dataset_id == dataset_id]
    for column, value in ((R.region, filters.region), (R.category, filters.category)):
        if value:
            rules.append(column == value)
    if filters.start:
        rules.append(R.order_date >= filters.start)
    if filters.end:
        rules.append(R.order_date <= filters.end)
    return and_(*rules)


def total(column):
    return func.coalesce(func.sum(column), 0)


def totals(db, scope):
    row = db.execute(select(
        total(R.revenue), total(R.profit), func.count(distinct(R.order_id)),
        func.count(distinct(case((R.customer_id != "unknown", R.customer_id)))),
        total(R.cost), total(R.expenses), func.count(R.id)
    ).where(scope)).one()
    revenue, profit, orders, customers, cost, expenses, records = row
    return dict(revenue=round(revenue, 2), profit=round(profit, 2), orders=orders, customers=customers,
                aov=round(revenue / orders, 2) if orders else 0,
                margin=round(100 * profit / revenue, 2) if revenue else 0,
                cost=round(cost, 2), expenses=round(expenses, 2), records=records)


def growth(value, previous):
    return round((value - previous) / abs(previous) * 100, 2) if previous else None


def revenue_time(db, scope, monthly=True):
    key = func.substr(cast(R.order_date, String), 1, 7) if monthly else R.order_date
    rows = db.execute(select(key, total(R.revenue), total(R.profit), total(R.cost) + total(R.expenses))
                      .where(scope).group_by(key).order_by(key)).all()
    return [{"name": str(row[0]), "revenue": round(row[1], 2), "profit": round(row[2], 2), "expenses": round(row[3], 2)}
            for row in rows]


def breakdown(db, scope, label, order_by="revenue", limit=12, identity=None):
    revenue, profit, orders, units = total(R.revenue), total(R.profit), func.count(distinct(R.order_id)), total(R.quantity)
    rank = {"revenue": revenue, "profit": profit, "loss": -profit, "orders": orders}[order_by]
    display_name = func.max(label) if identity is not None else label
    group = identity if identity is not None else label
    rows = db.execute(select(display_name, revenue, profit, orders, units).where(scope).group_by(group)
                      .order_by(rank.desc(), group).limit(limit))
    return [{"name": name, "revenue": round(rev, 2), "profit": round(net, 2), "orders": count, "units": qty}
            for name, rev, net, count, qty in rows]


def inventory(db, scope):
    latest = func.row_number().over(partition_by=R.product_id, order_by=(R.order_date.desc(), R.id.desc()))
    snapshots = select(R.product_id, R.product_name, R.order_date, R.stock, latest.label("rank")).where(
        scope, R.stock.is_not(None)).subquery()
    rows = db.execute(select(snapshots.c.product_id, snapshots.c.product_name, snapshots.c.order_date, snapshots.c.stock)
                      .where(snapshots.c.rank == 1).order_by(snapshots.c.stock, snapshots.c.product_id).limit(100))
    return [{"id": key, "name": name, "date": str(day), "stock": stock} for key, name, day, stock in rows]


def dashboard(db, dataset_id, filters):
    scope = where(dataset_id, filters)
    current = totals(db, scope)
    earliest, latest = db.execute(select(func.min(R.order_date), func.max(R.order_date))
                                  .where(where(dataset_id, filters.model_copy(update={"start": None, "end": None})))).one()
    start, end = filters.start or earliest, filters.end or latest
    previous = period = None
    if start and end and date.min < start <= end:
        prev_end = start - timedelta(days=1)
        prev_start = prev_end - timedelta(days=min((end - start).days, (prev_end - date.min).days))
        period = {"start": prev_start.isoformat(), "end": prev_end.isoformat()}
        previous = totals(db, where(dataset_id, filters.model_copy(update={"start": prev_start, "end": prev_end})))
    for field in ("revenue", "customers"):
        current[f"{field}_growth"] = growth(current[field], previous[field]) if previous else None
    return {
        "kpis": current, "previous": previous, "previous_period": period, "trend": revenue_time(db, scope),
        "categories": breakdown(db, scope, R.category), "regions": breakdown(db, scope, R.region),
        "products": breakdown(db, scope, R.product_name, identity=R.product_id),
        "statuses": breakdown(db, scope, R.order_status, "orders"),
        "bounds": {"start": earliest, "end": latest},
    }
