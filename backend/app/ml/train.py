"""Train and save the five models:  python -m app.ml.train"""
from __future__ import annotations

from .service import model_service


def main() -> None:
    ev = model_service.retrain()
    d = ev["dataset"]
    print(f"Trained on {d['n_train']} patients, tested on {d['n_test']} (seed {ev['seed']}).")
    print(f"{'Model':22s} {'Test acc':>9s} {'Test AUC':>9s} {'CV acc':>14s}")
    for name, m in ev["models"].items():
        t, cv = m["test"], m["cv"]
        print(f"{name:22s} {t['accuracy']:9.3f} {t['roc_auc']:9.3f} "
              f"{cv['accuracy_mean']:7.3f} +/- {cv['accuracy_std']:.3f}")


if __name__ == "__main__":
    main()
