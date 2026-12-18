from typing import Any, Dict, List
import numpy as np
import pandas as pd
from scipy import stats
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler


def run_hypothesis_scipy(test_type: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    alpha = float(payload.get("alpha", 0.05))
    alternative = payload.get("tail", "two-sided")

    if test_type == "one-sample-t":
        values = np.array(payload["values"], dtype=float)
        mu0 = float(payload["mu0"])
        res = stats.ttest_1samp(values, popmean=mu0, alternative=alternative)
        return {
            "statistic": float(res.statistic),
            "p_value": float(res.pvalue),
            "df": int(len(values) - 1),
            "reject_null": bool(res.pvalue < alpha),
        }

    if test_type == "two-sample-t":
        v1 = np.array(payload["values1"], dtype=float)
        v2 = np.array(payload["values2"], dtype=float)
        equal_var = bool(payload.get("equal_var", True))
        res = stats.ttest_ind(v1, v2, equal_var=equal_var, alternative=alternative)
        return {
            "statistic": float(res.statistic),
            "p_value": float(res.pvalue),
            "reject_null": bool(res.pvalue < alpha),
        }

    if test_type == "paired-t":
        b = np.array(payload["before"], dtype=float)
        a = np.array(payload["after"], dtype=float)
        res = stats.ttest_rel(a, b, alternative=alternative)
        return {
            "statistic": float(res.statistic),
            "p_value": float(res.pvalue),
            "df": int(len(a) - 1),
            "reject_null": bool(res.pvalue < alpha),
        }

    if test_type == "chi2-independence":
        table = np.array(payload["table"], dtype=float)
        chi2, p, dof, expected = stats.chi2_contingency(table, correction=False)
        return {
            "statistic": float(chi2),
            "p_value": float(p),
            "df": int(dof),
            "expected": expected.tolist(),
            "reject_null": bool(p < alpha),
        }

    if test_type == "one-way-anova":
        groups = [np.array(g, dtype=float) for g in payload["groups"]]
        f_stat, p = stats.f_oneway(*groups)
        return {
            "statistic": float(f_stat),
            "p_value": float(p),
            "reject_null": bool(p < alpha),
        }

    raise ValueError(f"Unsupported test_type: {test_type}")


def train_logistic_sklearn(
    rows: List[Dict[str, Any]],
    feature_cols: List[str],
    target_col: str,
    positive_label: str,
    test_size: float = 0.25,
    c_reg: float = 1.0,
    seed: int = 42,
) -> Dict[str, Any]:
    df = pd.DataFrame(rows).dropna(subset=feature_cols + [target_col])
    X = df[feature_cols].astype(float).values
    y = (df[target_col].astype(str).str.strip() == positive_label).astype(int).values

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=test_size, stratify=y, random_state=seed
    )

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    clf = LogisticRegression(C=c_reg, max_iter=1000, random_state=seed)
    clf.fit(X_train_s, y_train)

    probs = clf.predict_proba(X_test_s)[:, 1]
    preds = (probs >= 0.5).astype(int)
    fpr, tpr, thresholds = roc_curve(y_test, probs)
    cm = confusion_matrix(y_test, preds)

    return {
        "accuracy": float(accuracy_score(y_test, preds)),
        "precision": float(precision_score(y_test, preds, zero_division=0)),
        "recall": float(recall_score(y_test, preds, zero_division=0)),
        "f1_score": float(f1_score(y_test, preds, zero_division=0)),
        "auc": float(roc_auc_score(y_test, probs)),
        "confusion_matrix": cm.tolist(),
        "coefficients": dict(zip(feature_cols, clf.coef_[0].tolist())),
        "intercept": float(clf.intercept_[0]),
        "roc_curve": [
            {"fpr": float(f), "tpr": float(t), "threshold": float(th)}
            for f, t, th in zip(fpr, tpr, thresholds)
        ],
    }
