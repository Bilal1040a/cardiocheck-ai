"""The 13 UCI Cleveland inputs: labels, valid values and plain-language explanations.

This is the single source of truth. The intake agent validates against it, the API sends it
to the frontend (which builds its form tooltips from it), and the PDF report prints from it.
Categorical values use the exact codes the models were trained on.
"""
from __future__ import annotations

FEATURES = ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
            "thalach", "exang", "oldpeak", "slope", "ca", "thal"]
NUMERIC = ["age", "trestbps", "chol", "thalach", "oldpeak", "ca"]
CATEGORICAL = ["sex", "cp", "fbs", "restecg", "exang", "slope", "thal"]

FEATURE_META: dict[str, dict] = {
    "age": {
        "label": "Age", "group": "About you", "kind": "number", "integer": True,
        "min": 18, "max": 120, "unit": "years", "step": 1,
        "help": "Age in years. The dataset only contains adults aged about 29 to 77.",
    },
    "sex": {
        "label": "Sex", "group": "About you", "kind": "choice",
        "options": {0: "Female", 1: "Male"},
        "help": "Sex as recorded in the dataset. The dataset has roughly twice as many men as women.",
    },
    "cp": {
        "label": "Chest pain type", "group": "Symptoms", "kind": "choice",
        "options": {1: "Typical angina", 2: "Atypical angina", 3: "Non-anginal pain", 4: "No chest pain"},
        "help": ("Typical angina is pressure or tightness brought on by effort or stress and eased by rest. "
                 "Atypical angina has some of those features. Non-anginal pain is unlikely to come from "
                 "the heart. 'No chest pain' means asymptomatic."),
    },
    "trestbps": {
        "label": "Resting blood pressure", "group": "Vitals and blood tests", "kind": "number", "integer": True,
        "min": 70, "max": 250, "unit": "mm Hg", "step": 1,
        "help": "The top (systolic) blood pressure number measured at rest.",
    },
    "chol": {
        "label": "Serum cholesterol", "group": "Vitals and blood tests", "kind": "number", "integer": True,
        "min": 100, "max": 600, "unit": "mg/dl", "step": 1,
        "help": "Total cholesterol in the blood, in mg/dl.",
    },
    "fbs": {
        "label": "Fasting blood sugar above 120 mg/dl", "group": "Vitals and blood tests", "kind": "choice",
        "options": {0: "No", 1: "Yes"},
        "help": "Whether blood sugar measured after fasting was higher than 120 mg/dl.",
    },
    "restecg": {
        "label": "Resting ECG result", "group": "Heart tests", "kind": "choice",
        "options": {0: "Normal", 1: "ST-T wave abnormality", 2: "Left ventricular hypertrophy"},
        "help": ("Result of an electrocardiogram taken at rest. ST-T wave abnormality means T-wave changes or "
                 "ST segment shifts. Left ventricular hypertrophy means a thickened main pumping chamber."),
    },
    "thalach": {
        "label": "Maximum heart rate achieved", "group": "Heart tests", "kind": "number", "integer": True,
        "min": 60, "max": 220, "unit": "bpm", "step": 1,
        "help": "The highest heart rate reached during an exercise stress test.",
    },
    "exang": {
        "label": "Exercise-induced angina", "group": "Heart tests", "kind": "choice",
        "options": {0: "No", 1: "Yes"},
        "help": "Whether chest pain (angina) was brought on by the exercise test.",
    },
    "oldpeak": {
        "label": "ST depression (oldpeak)", "group": "Heart tests", "kind": "number", "integer": False,
        "min": 0, "max": 7, "unit": "mm", "step": 0.1,
        "help": "How far the ST segment on the ECG drops during exercise compared with rest.",
    },
    "slope": {
        "label": "Slope of the peak exercise ST segment", "group": "Heart tests", "kind": "choice",
        "options": {1: "Upsloping", 2: "Flat", 3: "Downsloping"},
        "help": "The direction of the ST segment at peak exercise on the ECG.",
    },
    "ca": {
        "label": "Major vessels coloured by fluoroscopy", "group": "Heart tests", "kind": "number", "integer": True,
        "min": 0, "max": 3, "unit": "vessels", "step": 1,
        "help": "Number of major heart vessels (0 to 3) that show up when dye is used during an X-ray scan.",
    },
    "thal": {
        "label": "Thalassemia (thallium stress test)", "group": "Heart tests", "kind": "choice",
        "options": {3: "Normal", 6: "Fixed defect", 7: "Reversible defect"},
        "help": ("Result of a thallium stress test, which shows blood flow to the heart muscle. "
                 "A fixed defect is a permanent area of reduced flow; a reversible defect appears only under stress."),
    },
}

URGENT_SYMPTOMS = [
    {"id": "chest_pain_rest", "label": "Chest pain, pressure or tightness right now or at rest"},
    {"id": "breathless", "label": "Sudden or severe shortness of breath"},
    {"id": "fainting", "label": "Fainting or feeling about to faint"},
    {"id": "radiating_pain", "label": "Pain spreading to the arm, jaw, neck or back"},
    {"id": "cold_sweat", "label": "Cold sweat, nausea or sudden dizziness with chest discomfort"},
]

DISCLAIMER = (
    "CardioCheck AI is an educational hackathon prototype. It is not a medical device, it has not been "
    "clinically validated, and its estimates are not a diagnosis. Do not use it to make health decisions. "
    "If you have symptoms or concerns, talk to a qualified healthcare professional. If you think you may be "
    "having a medical emergency, contact your local emergency services immediately."
)

LIMITATIONS = [
    "The Cleveland dataset has only 303 patients from a single hospital, collected decades ago.",
    "About two thirds of the patients are men, so the models may be less reliable for women.",
    "Models were tested on 61 held-out patients, so one patient changes accuracy by about 1.6 points.",
    "Results show statistical patterns in this dataset, not medical causes. Model agreement is not clinical certainty.",
    "Inputs such as chest pain type and thalassemia are coded categories treated as numbers by these models.",
]


def option_label(feature: str, value) -> str:
    meta = FEATURE_META[feature]
    if meta["kind"] == "choice":
        try:
            return meta["options"][int(value)]
        except (KeyError, ValueError, TypeError):
            return str(value)
    unit = f" {meta['unit']}" if meta.get("unit") else ""
    if meta.get("integer"):
        return f"{int(round(float(value)))}{unit}"
    return f"{float(value):.1f}{unit}"


def public_meta() -> list[dict]:
    """JSON friendly description sent to the frontend."""
    out = []
    for name in FEATURES:
        meta = dict(FEATURE_META[name])
        meta["name"] = name
        if "options" in meta:
            meta["options"] = [{"value": k, "label": v} for k, v in meta["options"].items()]
        out.append(meta)
    return out
