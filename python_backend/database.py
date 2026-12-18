import os
from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, String, Text, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Supports SQLite for local dev and PostgreSQL for production
# Example PostgreSQL URL: postgresql+psycopg://user:password@host:5432/statsense
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./statsense.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class DatasetModel(Base):
    __tablename__ = "datasets"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    description = Column(String(300), nullable=False, default="")
    is_synthetic = Column(Boolean, nullable=False, default=False)
    columns_json = Column(Text, nullable=False)
    rows_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class AnalysisHistoryModel(Base):
    __tablename__ = "analysis_history"

    id = Column(String(64), primary_key=True, index=True)
    module = Column(String(80), nullable=False)
    title = Column(String(160), nullable=False)
    dataset_name = Column(String(120), nullable=False)
    summary = Column(String(500), nullable=False)
    result_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
