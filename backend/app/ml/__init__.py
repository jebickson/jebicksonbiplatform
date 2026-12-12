from datetime import timedelta
import numpy as np
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.preprocessing import StandardScaler
from sqlalchemy import distinct, func, select

from app.analytics import revenue_time, total
from app.models import Record as R


def forecast(db, scope, horizon, metric="revenue"):
    series = revenue_time(db, scope, monthly=False)
    if len(series) < 28:
        raise ValueError("Forecasting requires sales on at least 28 separate dates.")
    from datetime import date
    observed = {date.fromisoformat(row["name"]): row[metric] for row in series}
    start, end = min(observed), max(observed)
    size = (end - start).days + 1
    if size > 3660 or (date.max - end).days < horizon:
        raise ValueError("Forecasting supports date ranges up to ten years with room for the prediction horizon.")
    dates = [start + timedelta(days=i) for i in range(size + horizon)]
    actual = np.array([observed.get(day, 0) for day in dates[:size]])
    x = np.array([[i / 30, *(int(day.weekday() == j) for j in range(7))] for i, day in enumerate(dates)])
    split = int(size * 0.8)
    regression = Ridge(alpha=2).fit(x[:split], actual[:split])
    baseline = np.full(size - split, actual[split - 7:split].mean())
    predicted = regression.predict(x[split:size])
    if metric == "revenue":
        predicted = np.maximum(predicted, 0)
    metrics = {}
    for name, values in (("baseline", baseline), ("regression", predicted)):
        metrics[name] = {"mae": round(float(mean_absolute_error(actual[split:], values)), 2),
                         "rmse": round(float(np.sqrt(mean_squared_error(actual[split:], values))), 2)}
    model = min(metrics, key=lambda name: metrics[name]["mae"])
    future = (np.full(horizon, actual[-7:].mean()) if model == "baseline"
              else Ridge(alpha=2).fit(x[:size], actual).predict(x[size:]))
    if metric == "revenue":
        future = np.maximum(future, 0)
    return {
        "model": model, "metric": metric, "metrics": metrics, "holdout_start": dates[split].isoformat(),
        "training_days": split, "holdout_days": size - split, "horizon": horizon,
        "history": [{"name": day.isoformat(), metric: float(value)} for day, value in zip(dates[:size], actual)],
        "future": [{"name": day.isoformat(), "forecast": round(float(value), 2)} for day, value in zip(dates[size:], future)],
    }


def anomalies(db, scope, mode):
    query = select(R.id, R.order_id, R.order_date, R.revenue, R.expenses, R.quantity, R.profit).where(scope)
    rows = db.execute(query.order_by(R.order_date.desc(), R.id.desc()).limit(10000)).all()
    if len(rows) < 20:
        raise ValueError("Anomaly detection requires at least 20 records.")
    X = np.array([row[3:] for row in rows], dtype=float)
    indexes = {"sales": [0], "expenses": [1], "transactions": [0, 1, 2, 3]}[mode]
    selected = X[:, indexes]
    if not np.any(np.ptp(selected, axis=0)):
        raise ValueError("The selected measurements must vary to detect anomalies.")
    forest = IsolationForest(n_estimators=100, contamination=0.03, random_state=42, n_jobs=1).fit(selected)
    scores = forest.decision_function(selected)
    median = np.median(selected, axis=0)
    spread = np.maximum(np.percentile(selected, 75, axis=0) - np.percentile(selected, 25, axis=0), 1)
    names = ["Revenue", "Expenses", "Quantity", "Profit"]
    items = []
    for i in np.argsort(scores)[:100]:
        if scores[i] >= 0:
            break
        deviation = (selected[i] - median) / spread
        j = int(np.argmax(np.abs(deviation)))
        row = rows[i]
        items.append({"id": row.id, "order": row.order_id, "date": str(row.order_date),
                      "revenue": row.revenue, "expenses": row.expenses, "score": round(float(-scores[i]), 5),
                      "reason": f"{names[indexes[j]]} is {'above' if deviation[j] >= 0 else 'below'} the median ({median[j]:,.2f})."})
    return {"mode": mode, "analyzed_records": len(rows), "items": items}


def segments(db, scope):
    rows = db.execute(select(R.customer_id, func.max(R.order_date), func.count(distinct(R.order_id)), total(R.revenue))
                      .where(scope, R.customer_id != "unknown").group_by(R.customer_id)
                      .order_by(R.customer_id).limit(20001)).all()
    if len(rows) < 6:
        raise ValueError("RFM segmentation requires at least six identifiable customers.")
    if len(rows) > 20000:
        raise ValueError("Filter to no more than 20,000 customers for RFM segmentation.")
    latest = max(row[1] for row in rows)
    x = np.array([((latest - last).days, orders, revenue) for _, last, orders, revenue in rows])
    if len(np.unique(x, axis=0)) < 3:
        raise ValueError("RFM segmentation requires at least three distinct customer profiles.")
    labels = KMeans(n_clusters=3, n_init=10, random_state=42).fit_predict(StandardScaler().fit_transform(x))
    output = []
    for label in sorted(set(labels)):
        members = x[labels == label]
        output.append({"customers": len(members), "recency": round(float(members[:, 0].mean()), 1),
                       "frequency": round(float(members[:, 1].mean()), 1),
                       "monetary": round(float(members[:, 2].mean()), 2)})
    output.sort(key=lambda group: group["monetary"], reverse=True)
    return [{"name": name, **group} for name, group in zip(("High spend", "Mid spend", "Lower spend"), output)]
