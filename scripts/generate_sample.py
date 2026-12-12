"""Regenerate the fictional demo data with Python 3.12."""
import csv
import random
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRODUCTS = [
    ("Studio Headphones", "Electronics", 147), ("Desk Monitor", "Electronics", 279),
    ("Task Chair", "Furniture", 320), ("Standing Desk", "Furniture", 499),
    ("Document Tray", "Office Supplies", 32), ("Planner Set", "Office Supplies", 48),
    ("Travel Backpack", "Accessories", 89), ("Cable Organizer", "Accessories", 36),
    ("Mechanical Keyboard", "Electronics", 129), ("Desk Lamp", "Furniture", 94),
    ("Marker Set", "Office Supplies", 27), ("Laptop Stand", "Accessories", 74),
]
REGIONS = ("North", "South", "East", "West", "Central")


def generate():
    rng = random.Random(4126)
    for i in range(6400):
        day = min(729, int((i / 6400) ** 0.79 * 730) + rng.randrange(0, 4))
        order_date = date(2024, 1, 1) + timedelta(days=day)
        product = rng.randrange(len(PRODUCTS))
        name, category, price = PRODUCTS[product]
        region = rng.choices(REGIONS, weights=(24, 18, 22, 27, 9))[0]
        customer = int(rng.random() ** 1.7 * 760)
        quantity = rng.choices((1, 2, 3, 4, 5, 8), weights=(37, 27, 17, 11, 6, 2))[0]
        if i % 367 == 0:
            quantity += 24
        discount = rng.choice((0, 0, 0.05, 0.10, 0.15))
        revenue = round(quantity * price * (1 - discount), 2)
        cost = round(quantity * price * (0.49 + product % 4 * 0.045), 2)
        expenses = round(3.50 + revenue * rng.uniform(0.025, 0.075) + (490 if i % 491 == 0 else 0), 2)
        yield dict(
            order_id=f"JB-{10001+i}", order_date=order_date.isoformat(),
            customer_id=f"C-{customer:04}", customer_name=f"Fictional Customer {customer:04}",
            product_id=f"P-{product+1:03}", product_name=name, category=category, region=region,
            quantity=quantity, unit_price=price, discount=discount, revenue=revenue, cost=cost,
            expenses=expenses, profit=round(revenue - cost - expenses, 2),
            payment_method=rng.choice(("Card", "Invoice", "Bank transfer", "Digital wallet")),
            order_status=rng.choices(("Completed", "Shipped", "Pending", "Returned"), (73, 16, 8, 3))[0],
            stock=8 + (day * 7 + product * 31) % 230,
        )


if __name__ == "__main__":
    target = ROOT / "datasets" / "synthetic-business-sales.csv"
    target.parent.mkdir(exist_ok=True)
    rows = iter(generate())
    first = next(rows)
    with target.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=list(first))
        writer.writeheader()
        writer.writerow(first)
        writer.writerows(rows)
    print(f"Wrote {target}")
