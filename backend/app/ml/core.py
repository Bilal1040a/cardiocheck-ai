"""CardioCheck ML core, carried over unchanged from the Streamlit project.

Preprocessing (median/mode imputation + scaling) lives inside each scikit-learn Pipeline, so it
is learned from training rows only. This is what prevents train/test leakage.
"""
from __future__ import annotations

import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

from ..features import CATEGORICAL, FEATURES, NUMERIC

SEED = 42
MODEL_NAMES = ["Logistic Regression", "Decision Tree", "Random Forest", "SVM", "KNN"]
DEFAULT_MODEL = "Logistic Regression"


def load_data(path) -> pd.DataFrame:
    """Read the UCI file, add column names and turn '?' into NaN."""
    return pd.read_csv(path, header=None, names=FEATURES + ["num"], na_values="?")


def split_data(df: pd.DataFrame):
    """Binary target (0 = no disease, 1 = disease) and a stratified 80/20 split."""
    X = df[FEATURES]
    y = (df["num"] > 0).astype(int)
    return train_test_split(X, y, test_size=0.2, stratify=y, random_state=SEED)


def make_preprocessor() -> ColumnTransformer:
    numeric = Pipeline([("impute", SimpleImputer(strategy="median")), ("scale", StandardScaler())])
    categorical = Pipeline([("impute", SimpleImputer(strategy="most_frequent")), ("scale", StandardScaler())])
    return ColumnTransformer([("num", numeric, NUMERIC), ("cat", categorical, CATEGORICAL)])


def make_models() -> dict[str, Pipeline]:
    estimators = {
        "Logistic Regression": LogisticRegression(max_iter=1000),
        "Decision Tree": DecisionTreeClassifier(max_depth=4, random_state=SEED),
        "Random Forest": RandomForestClassifier(n_estimators=300, random_state=SEED),
        "SVM": CalibratedClassifierCV(SVC(), ensemble=False),
        "KNN": KNeighborsClassifier(n_neighbors=7),
    }
    return {name: Pipeline([("prep", make_preprocessor()), ("model", est)])
            for name, est in estimators.items()}


def make_cv() -> StratifiedKFold:
    return StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
