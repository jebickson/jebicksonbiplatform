from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Index, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def utcnow():
    return datetime.now(timezone.utc)


class Timestamp:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Role(Base):
    __tablename__ = "roles"
    name: Mapped[str] = mapped_column(String(24), primary_key=True)


class User(Timestamp, Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(ForeignKey("roles.name"), default="viewer")
    theme: Mapped[str] = mapped_column(String(12), default="light")
    token_version: Mapped[int] = mapped_column(default=0)


class Dataset(Timestamp, Base):
    __tablename__ = "datasets"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(140))
    filename: Mapped[str] = mapped_column(String(255))
    synthetic: Mapped[bool] = mapped_column(default=False)
    row_count: Mapped[int] = mapped_column(default=0)
    quality: Mapped[float] = mapped_column(Float, default=0)
    details: Mapped[dict] = mapped_column(JSON, default=dict)


class DatasetChild:
    id: Mapped[int] = mapped_column(primary_key=True)
    dataset_id: Mapped[int] = mapped_column(ForeignKey("datasets.id", ondelete="CASCADE"), index=True)


class Record(DatasetChild, Base):
    __tablename__ = "dataset_records"
    __table_args__ = (
        Index("ix_records_dataset_date", "dataset_id", "order_date"),
        Index("ix_records_dataset_region_category", "dataset_id", "region", "category"),
    )
    order_date: Mapped[date] = mapped_column(Date)
    order_id: Mapped[str] = mapped_column(String(160))
    customer_id: Mapped[str] = mapped_column(String(160))
    customer_name: Mapped[str] = mapped_column(String(160))
    product_id: Mapped[str] = mapped_column(String(160))
    product_name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(160))
    region: Mapped[str] = mapped_column(String(160))
    order_status: Mapped[str] = mapped_column(String(160))
    payment_method: Mapped[str] = mapped_column(String(160))
    quantity: Mapped[int] = mapped_column(Integer)
    revenue: Mapped[float] = mapped_column(Numeric(18, 2, asdecimal=False))
    cost: Mapped[float] = mapped_column(Numeric(18, 2, asdecimal=False))
    expenses: Mapped[float] = mapped_column(Numeric(18, 2, asdecimal=False))
    profit: Mapped[float] = mapped_column(Numeric(18, 2, asdecimal=False))
    stock: Mapped[int | None] = mapped_column(Integer)
    extra: Mapped[dict] = mapped_column(JSON)


class Entity(DatasetChild, Timestamp):
    key: Mapped[str] = mapped_column(String(160))
    detail: Mapped[dict] = mapped_column(JSON)


class Product(Entity, Base):
    __tablename__ = "products"


class Customer(Entity, Base):
    __tablename__ = "customers"


class Order(Entity, Base):
    __tablename__ = "orders"


class Inventory(Entity, Base):
    __tablename__ = "inventory"


class Fact(DatasetChild, Timestamp):
    record_id: Mapped[int] = mapped_column(ForeignKey("dataset_records.id", ondelete="CASCADE"), unique=True)
    amount: Mapped[float] = mapped_column(Numeric(18, 2, asdecimal=False))


class Sale(Fact, Base):
    __tablename__ = "sales"


class Expense(Fact, Base):
    __tablename__ = "expenses"


class Forecast(DatasetChild, Timestamp, Base):
    __tablename__ = "forecasts"
    result: Mapped[dict] = mapped_column(JSON)


class Anomaly(DatasetChild, Timestamp, Base):
    __tablename__ = "anomalies"
    result: Mapped[dict] = mapped_column(JSON)


class Report(DatasetChild, Timestamp, Base):
    __tablename__ = "reports"
    format: Mapped[str] = mapped_column(String(12))
    filters: Mapped[dict] = mapped_column(JSON)


class Notification(Timestamp, Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(String(300))
    read: Mapped[bool] = mapped_column(default=False)


class AuditLog(Timestamp, Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    action: Mapped[str] = mapped_column(String(80), index=True)
    detail: Mapped[dict] = mapped_column(JSON, default=dict)


class EtlJob(Timestamp, Base):
    __tablename__ = "etl_jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    dataset_id: Mapped[int | None] = mapped_column(ForeignKey("datasets.id", ondelete="SET NULL"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(24))
    detail: Mapped[dict] = mapped_column(JSON, default=dict)
