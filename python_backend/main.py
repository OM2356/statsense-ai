from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Any, Dict, List
from database import init_db
from stat_engine import run_hypothesis_scipy, train_logistic_sklearn

init_db()

app = FastAPI(
    title="StatSense AI Python Analytics API",
    description="FastAPI + Pandas + NumPy + SciPy + Scikit-learn backend for StatSense AI",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HypothesisPayload(BaseModel):
    test_type: str
    params: Dict[str, Any]


class LogisticPayload(BaseModel):
    rows: List[Dict[str, Any]]
    feature_cols: List[str]
    target_col: str
    positive_label: str
    test_size: float = 0.25
    c_reg: float = 1.0
    seed: int = 42


@app.get("/api/health")
def health():
    return {"status": "ok", "engine": "FastAPI + SciPy + Scikit-learn"}


@app.post("/api/stats/hypothesis")
def hypothesis_endpoint(body: HypothesisPayload):
    try:
        return run_hypothesis_scipy(body.test_type, body.params)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/ml/logistic")
def logistic_endpoint(body: LogisticPayload):
    try:
        return train_logistic_sklearn(
            rows=body.rows,
            feature_cols=body.feature_cols,
            target_col=body.target_col,
            positive_label=body.positive_label,
            test_size=body.test_size,
            c_reg=body.c_reg,
            seed=body.seed,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
