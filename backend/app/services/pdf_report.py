"""Printable PDF report built with reportlab from the same data the results page shows."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (HRFlowable, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate,
                                Spacer, Table, TableStyle)

from ..features import FEATURE_META, FEATURES, URGENT_SYMPTOMS, option_label

NAVY, BLUE, TEAL, SLATE, LINE, PALE = (colors.HexColor(c) for c in
                                       ("#102A43", "#2563EB", "#14B8A6", "#52667A", "#D5DEE9", "#F5F8FC"))
ROSE = colors.HexColor("#BE123C")


def _styles():
    ss = getSampleStyleSheet()
    base = ParagraphStyle("b", parent=ss["Normal"], fontName="Helvetica", fontSize=9.5, leading=14, textColor=NAVY)
    return {
        "body": base,
        "small": ParagraphStyle("s", parent=base, fontSize=8, leading=11, textColor=SLATE),
        "h1": ParagraphStyle("h1", parent=base, fontName="Helvetica-Bold", fontSize=22, leading=26),
        "h2": ParagraphStyle("h2", parent=base, fontName="Helvetica-Bold", fontSize=13, leading=17, spaceBefore=14, spaceAfter=6),
        "h3": ParagraphStyle("h3", parent=base, fontName="Helvetica-Bold", fontSize=10, leading=13, spaceBefore=6),
        "cell": ParagraphStyle("c", parent=base, fontSize=9, leading=12),
        "cellb": ParagraphStyle("cb", parent=base, fontSize=9, leading=12, fontName="Helvetica-Bold"),
        "head": ParagraphStyle("hd", parent=base, fontSize=8.5, leading=11, fontName="Helvetica-Bold", textColor=colors.white),
    }


def _p(t, st):
    return Paragraph(escape(str(t)), st)


def _footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.line(18 * mm, 15 * mm, A4[0] - 18 * mm, 15 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(SLATE)
    canvas.drawString(18 * mm, 10.5 * mm, "CardioCheck AI  |  Educational prototype, not a medical device or a diagnosis")
    canvas.drawRightString(A4[0] - 18 * mm, 10.5 * mm, f"Page {doc.page}")
    canvas.restoreState()


def _table(rows, widths, header=True, zebra=True):
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
             ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
             ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6)]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), NAVY))
    if zebra:
        for i in range(1 if header else 0, len(rows)):
            if i % 2 == 0:
                style.append(("BACKGROUND", (0, i), (-1, i), PALE))
    t.setStyle(TableStyle(style))
    return t


def build_pdf(payload: dict, path: Path) -> int:
    st = _styles()
    W = A4[0] - 36 * mm
    doc = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=22 * mm, title="CardioCheck AI assessment report",
                            author="CardioCheck AI")
    s: list = []
    try:
        date = datetime.fromisoformat(str(payload.get("date"))).strftime("%d %B %Y, %H:%M")
    except Exception:
        date = str(payload.get("date", ""))
    s += [_p("CardioCheck AI", ParagraphStyle("brand", parent=st["h3"], textColor=BLUE, fontSize=11)),
          _p("Heart health screening report", st["h1"]), Spacer(1, 3),
          _p(f"Assessment date: {date}   |   Assessment ID: {payload.get('assessment_id', '')[:8]}   |   Run {payload.get('run', 1)}", st["small"]),
          HRFlowable(width="100%", thickness=1.2, color=TEAL, spaceBefore=6, spaceAfter=8)]

    urgent = [u["label"] for u in URGENT_SYMPTOMS if u["id"] in (payload.get("urgent_symptoms") or [])]
    if urgent:
        box = Table([[Paragraph("<b>Seek medical evaluation now.</b> You reported symptoms that can need urgent care: "
                                + escape("; ".join(urgent).lower()) + ". Do not rely on this report. Contact your local emergency "
                                "services or a clinician right away.", ParagraphStyle("u", parent=st["body"], textColor=ROSE))]],
                    colWidths=[W])
        box.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 1.2, ROSE), ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF1F2")),
                                 ("LEFTPADDING", (0, 0), (-1, -1), 9), ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
        s += [box, Spacer(1, 8)]

    failure = payload.get("failure")
    nar = (payload.get("narratives") or {})
    s.append(_p("Summary", st["h2"]))
    if failure:
        s.append(_p(nar.get("report", {}).get("text", "The assessment could not be completed."), st["body"]))
    else:
        summ, preds = payload["summary"], payload["predictions"]
        s.append(_p(nar.get("report", {}).get("text", summ["label"]), st["body"]))
        s.append(Spacer(1, 4))
        s.append(_p(f"Model agreement: {summ['agreement'] * 100:.0f}% ({summ['models_positive']} of {summ['models_total']} models above "
                    f"the {payload['threshold']:.2f} threshold). Average estimate: {summ['mean_probability'] * 100:.0f}%.", st["cellb"]))
        rows = [[_p(h, st["head"]) for h in ("Model", "Estimated probability", "Predicted class at threshold")]]
        for p in preds:
            rows.append([_p(p["model_name"], st["cell"]), _p(f"{p['estimated_probability'] * 100:.1f}%", st["cell"]),
                         _p("Disease pattern" if p["predicted_class"] else "No disease pattern", st["cell"])])
        s += [Spacer(1, 6), _table(rows, [W * .38, W * .27, W * .35])]
        s.append(_p("Probabilities are model outputs on a small historical dataset. They are estimates of similarity to patients in that "
                    "dataset, not the chance that you have heart disease.", st["small"]))

    s.append(_p("Submitted health parameters", st["h2"]))
    rows = [[_p(h, st["head"]) for h in ("Parameter", "Value")]]
    for f in FEATURES:
        rows.append([_p(FEATURE_META[f]["label"], st["cell"]), _p(option_label(f, payload["parameters"][f]), st["cellb"])])
    s.append(_table(rows, [W * .6, W * .4]))

    if payload.get("analysis"):
        a = payload["analysis"]
        s.append(_p("Data observations", st["h2"]))
        for b in a["reference_bands"]:
            s.append(_p("\u2022 " + b["text"], st["body"]))
        for pat in a["patterns"]:
            s.append(_p("\u2022 " + pat["text"], st["body"]))
        for w in a.get("warnings", []):
            s.append(_p("\u2022 " + w["message"], st["body"]))

    ex = payload.get("explanation")
    if ex:
        s.append(_p("What moved the estimates", st["h2"]))
        s.append(_p(ex["narrative"]["text"], st["body"]))
        rows = [[_p(h, st["head"]) for h in ("Input (Logistic Regression)", "Your value", "Push on estimate")]]
        for d in ex["logistic"][:8]:
            rows.append([_p(d["label"], st["cell"]), _p(d["value_label"], st["cell"]),
                         _p(("towards disease pattern" if d["contribution"] > 0 else "away from disease pattern") + f" ({d['contribution']:+.2f})", st["cell"])])
        s += [Spacer(1, 5), _table(rows, [W * .42, W * .26, W * .32])]
        if ex.get("disagreement") and ex["disagreement"].get("drivers"):
            s.append(_p("Why the models disagree", st["h3"]))
            s.append(_p("Models split on: " + ", ".join(d["label"] for d in ex["disagreement"]["drivers"]) + ". "
                        "Different algorithms weigh the same inputs differently.", st["body"]))
        s.append(_p("Method: " + ex["method"] + " Influence is not medical causation.", st["small"]))

    res = payload.get("research")
    s.append(_p("Educational information", st["h2"]))
    if res and res.get("available"):
        for e in res["entries"]:
            tag = "Related to your results" if e["personalised"] else "General information"
            s.append(KeepTogether([_p(f"{e['title']}  ({tag})", st["h3"]), _p(e["summary"], st["body"]),
                                   _p(f"Source: {e['source']['publisher']}, {e['source']['title']}. {e['source']['url']}", st["small"])]))
    else:
        s.append(_p((res or {}).get("limitation", "Educational information was not available for this report."), st["body"]))

    s.append(_p("Limitations", st["h2"]))
    for l in payload["limitations"]:
        s.append(_p("\u2022 " + l, st["body"]))
    s.append(_p("Medical disclaimer", st["h2"]))
    s.append(_p(payload["disclaimer"], st["body"]))
    doc.build(s, onFirstPage=_footer, onLaterPages=_footer)
    return Path(path).stat().st_size
