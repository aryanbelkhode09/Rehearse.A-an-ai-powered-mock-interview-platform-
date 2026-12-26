from __future__ import annotations

import io
from datetime import datetime
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

BRAND_DARK = colors.HexColor("#0f172a")
BRAND_INDIGO = colors.HexColor("#4f46e5")
BRAND_CYAN = colors.HexColor("#0891b2")
BRAND_EMERALD = colors.HexColor("#059669")
BRAND_AMBER = colors.HexColor("#d97706")
BRAND_ROSE = colors.HexColor("#e11d48")
SLATE_LIGHT = colors.HexColor("#f1f5f9")
SLATE_BORDER = colors.HexColor("#cbd5e1")
SLATE_MUTED = colors.HexColor("#475569")


def _score_color(score: float) -> colors.Color:
    if score >= 80:
        return BRAND_EMERALD
    if score >= 65:
        return BRAND_AMBER
    return BRAND_ROSE


def _esc(text: Any) -> str:
    return (
        str(text or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def generate_ats_resume_pdf(title: str, structured: dict[str, Any], raw_text: str = "") -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.5 * cm,
        rightMargin=1.5 * cm,
        topMargin=1.4 * cm,
        bottomMargin=1.4 * cm,
        title=f"{title} — Rehearse.A! ATS Resume",
    )

    styles = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "NameStyle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=BRAND_DARK,
        spaceAfter=3,
    )
    contact_style = ParagraphStyle(
        "ContactStyle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=SLATE_MUTED,
        spaceAfter=8,
    )
    section_style = ParagraphStyle(
        "SectionStyle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=10.5,
        leading=14,
        textColor=BRAND_INDIGO,
        spaceBefore=10,
        spaceAfter=3,
    )
    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=13,
        textColor=BRAND_DARK,
        spaceAfter=3,
    )
    bullet_style = ParagraphStyle(
        "BulletStyle",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-7,
        spaceAfter=2,
    )

    story: list[Any] = []
    contact = structured.get("contact") or {}
    display_name = contact.get("full_name") or title or "Student Candidate"
    story.append(Paragraph(_esc(display_name), name_style))

    contact_parts = [
        contact.get("email"),
        contact.get("phone"),
        contact.get("location"),
        contact.get("linkedin"),
        contact.get("github"),
    ]
    contact_line = "  •  ".join(_esc(p) for p in contact_parts if p)
    if contact_line:
        story.append(Paragraph(contact_line, contact_style))
    story.append(HRFlowable(width="100%", thickness=1.2, color=BRAND_INDIGO, spaceAfter=8))

    if structured.get("summary"):
        story.append(Paragraph("PROFESSIONAL SUMMARY", section_style))
        story.append(Paragraph(_esc(structured["summary"]), body_style))

    education = structured.get("education") or []
    if education:
        story.append(Paragraph("EDUCATION", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
        for edu in education:
            line = f"<b>{_esc(edu.get('degree', ''))}</b> — {_esc(edu.get('institution', ''))}"
            meta = " | ".join(filter(None, [_esc(edu.get("year")), _esc(edu.get("gpa"))]))
            row = Table(
                [[Paragraph(line, body_style), Paragraph(f"<i>{meta}</i>", ParagraphStyle("R", parent=body_style, alignment=2))]],
                colWidths=[13.2 * cm, 4.8 * cm],
            )
            row.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
            story.append(row)

    experience = structured.get("experience") or []
    if experience:
        story.append(Paragraph("EXPERIENCE", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
        for exp in experience:
            header = f"<b>{_esc(exp.get('role', ''))}</b> — {_esc(exp.get('company', ''))}"
            dur = _esc(exp.get("duration", ""))
            row = Table(
                [[Paragraph(header, body_style), Paragraph(f"<i>{dur}</i>", ParagraphStyle("R2", parent=body_style, alignment=2))]],
                colWidths=[13.2 * cm, 4.8 * cm],
            )
            row.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
            story.append(row)
            for b in exp.get("bullets") or []:
                if str(b).strip():
                    story.append(Paragraph(f"• {_esc(b)}", bullet_style))
            story.append(Spacer(1, 3))

    projects = structured.get("projects") or []
    if projects:
        story.append(Paragraph("PROJECTS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
        for proj in projects:
            stack = f" <font color='#475569'>({_esc(proj.get('tech_stack'))})</font>" if proj.get("tech_stack") else ""
            story.append(Paragraph(f"<b>{_esc(proj.get('name', ''))}</b>{stack}", body_style))
            if proj.get("description"):
                story.append(Paragraph(_esc(proj["description"]), bullet_style))
            for b in proj.get("bullets") or []:
                if str(b).strip():
                    story.append(Paragraph(f"• {_esc(b)}", bullet_style))
            story.append(Spacer(1, 3))

    skills = structured.get("skills") or []
    if skills:
        story.append(Paragraph("TECHNICAL SKILLS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
        story.append(Paragraph(_esc(", ".join(str(s) for s in skills)), body_style))

    certs = structured.get("certifications") or []
    if certs:
        story.append(Paragraph("CERTIFICATIONS", section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
        for c in certs:
            if str(c).strip():
                story.append(Paragraph(f"• {_esc(c)}", bullet_style))

    if not any([education, experience, projects, skills, structured.get("summary")]) and raw_text.strip():
        story.append(Paragraph("RESUME CONTENT", section_style))
        for para in raw_text.splitlines():
            if para.strip():
                story.append(Paragraph(_esc(para.strip()), body_style))

    story.append(Spacer(1, 14))
    story.append(
        Paragraph(
            "<font color='#94a3b8' size='7.5'>Generated with Rehearse.A! ATS Resume Builder</font>",
            ParagraphStyle("Foot", parent=body_style, alignment=1),
        )
    )

    doc.build(story)
    return buf.getvalue()


def generate_scorecard_pdf(
    candidate_name: str,
    candidate_email: str,
    session_data: dict[str, Any],
    rounds: list[dict[str, Any]],
    messages_by_round: dict[str, list[dict[str, Any]]],
    proctoring_events: list[dict[str, Any]],
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=1.4 * cm,
        rightMargin=1.4 * cm,
        topMargin=1.3 * cm,
        bottomMargin=1.4 * cm,
        title=f"Rehearse.A! Scorecard — {session_data.get('role_title', 'Mock Interview')}",
    )
    styles = getSampleStyleSheet()

    def _footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#64748b"))
        canvas.drawString(1.4 * cm, 0.8 * cm, "Rehearse.A! — Confidential Student Placement Readiness Report")
        canvas.drawRightString(A4[0] - 1.4 * cm, 0.8 * cm, f"Page {_doc.page}")
        canvas.restoreState()

    h_section = ParagraphStyle(
        "HSection",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=11.5,
        leading=15,
        textColor=BRAND_DARK,
        spaceBefore=12,
        spaceAfter=5,
    )
    body = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=BRAND_DARK,
        spaceAfter=3,
    )
    muted = ParagraphStyle("Muted", parent=body, fontSize=8.5, textColor=SLATE_MUTED)

    story: list[Any] = []

    # Top Branded Banner Table
    overall = float(session_data.get("overall_score") or 0)
    date_str = str(session_data.get("created_at") or datetime.now().strftime("%Y-%m-%d"))[:10]
    banner = Table(
        [
            [
                Paragraph(
                    "<font color='#22d3ee' size='9'><b>REHEARSE.A! INTERVIEW SCORECARD</b></font><br/>"
                    f"<font color='white' size='16'><b>{_esc(session_data.get('role_title', 'Mock Interview'))}</b></font><br/>"
                    f"<font color='#cbd5e1' size='9'>Candidate: {_esc(candidate_name)} ({_esc(candidate_email)})  •  Date: {_esc(date_str)}</font>",
                    body,
                ),
                Paragraph(
                    "<font color='#cbd5e1' size='8'>OVERALL SCORE</font><br/>"
                    f"<font color='white' size='24'><b>{overall:.1f}</b></font><font color='#94a3b8' size='10'>/100</font><br/>"
                    f"<font color='#34d399' size='8.5'>Integrity: {int(session_data.get('integrity_score', 100))}%</font>",
                    ParagraphStyle("BannerR", parent=body, alignment=2, leading=16),
                ),
            ]
        ],
        colWidths=[13.2 * cm, 5.0 * cm],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BRAND_DARK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 16),
                ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                ("TOPPADDING", (0, 0), (-1, -1), 14),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 14),
                ("ROUNDEDCORNERS", [8, 8, 8, 8]),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 10))

    # 4-Axis Scorecard Grid
    story.append(Paragraph("Core Evaluation Breakdown", h_section))
    axes = [
        ("Technical Knowledge", float(session_data.get("technical_score") or 0)),
        ("Communication", float(session_data.get("communication_score") or 0)),
        ("Clarity & Conciseness", float(session_data.get("clarity_score") or 0)),
        ("Confidence & Presence", float(session_data.get("confidence_score") or 0)),
    ]
    axis_cells = []
    for label, val in axes:
        col = _score_color(val).hexval()
        axis_cells.append(
            Paragraph(
                f"<font color='#64748b' size='7.5'><b>{_esc(label.upper())}</b></font><br/>"
                f"<font color='{col}' size='16'><b>{val:.1f}</b></font><font color='#94a3b8' size='9'>/100</font>",
                ParagraphStyle("Card", parent=body, alignment=1, leading=15),
            )
        )
    axis_table = Table([axis_cells], colWidths=[4.55 * cm] * 4)
    axis_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SLATE_LIGHT),
                ("BOX", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(axis_table)

    # Soft-Skill Bot Summary
    soft = session_data.get("soft_skill_summary") or {}
    story.append(Paragraph("Soft-Skill Bot Analysis (Webcam Landmarks)", h_section))
    soft_rows = [
        [
            Paragraph("<b>Eye Contact</b>", body),
            Paragraph(f"{float(soft.get('eye_contact_avg', 76)):.1f}%", body),
            Paragraph("<b>Posture Alignment</b>", body),
            Paragraph(f"{float(soft.get('posture_avg', 80)):.1f}%", body),
            Paragraph("<b>Hand Gestures</b>", body),
            Paragraph(f"{float(soft.get('gesture_avg', 72)):.1f}%", body),
        ]
    ]
    soft_tbl = Table(soft_rows, colWidths=[3.2 * cm, 2.2 * cm, 3.6 * cm, 2.2 * cm, 3.4 * cm, 3.6 * cm])
    soft_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#eef2ff")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#c7d2fe")),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(soft_tbl)
    if soft.get("summary"):
        story.append(Spacer(1, 4))
        story.append(Paragraph(_esc(soft["summary"]), muted))

    # Round-by-Round Breakdown
    story.append(Paragraph("Round-by-Round Evaluation", h_section))
    r_data = [[
        Paragraph("<b>Round</b>", body),
        Paragraph("<b>Score</b>", body),
        Paragraph("<b>Key Feedback &amp; Improvement Focus</b>", body),
    ]]
    for r in rounds:
        rlabel = f"Round {r.get('round_number')}: {str(r.get('round_type', '')).title()}"
        rscore = f"{float(r.get('round_score') or 0):.1f}/100"
        feedback_parts = []
        if r.get("feedback_summary"):
            feedback_parts.append(_esc(r["feedback_summary"]))
        if r.get("strengths"):
            feedback_parts.append("<b>Strengths:</b> " + ", ".join(_esc(s) for s in r["strengths"][:3]))
        if r.get("improvements"):
            feedback_parts.append("<b>Improve:</b> " + ", ".join(_esc(s) for s in r["improvements"][:3]))
        fb_html = "<br/>".join(feedback_parts) if feedback_parts else "Completed successfully."
        r_data.append([Paragraph(f"<b>{_esc(rlabel)}</b>", body), Paragraph(rscore, body), Paragraph(fb_html, body)])

    r_table = Table(r_data, colWidths=[3.8 * cm, 2.2 * cm, 12.2 * cm], repeatRows=1)
    r_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), BRAND_INDIGO),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_LIGHT]),
                ("BOX", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(r_table)

    # Proctoring Integrity Log
    story.append(Paragraph("Proctoring & Integrity Log", h_section))
    if not proctoring_events:
        story.append(
            Paragraph(
                "<font color='#059669'><b>Clean Session:</b></font> No tab switches, window blurs, fullscreen exits, or face violations recorded.",
                body,
            )
        )
    else:
        p_rows = [[Paragraph("<b>Event</b>", body), Paragraph("<b>Severity</b>", body), Paragraph("<b>Timestamp</b>", body)]]
        for ev in proctoring_events[:15]:
            p_rows.append([
                Paragraph(_esc(str(ev.get("event_type", "")).replace("_", " ").title()), body),
                Paragraph(_esc(str(ev.get("severity", "warning")).upper()), body),
                Paragraph(_esc(str(ev.get("occurred_at", ""))[:19]), muted),
            ])
        p_tbl = Table(p_rows, colWidths=[6.5 * cm, 3.2 * cm, 8.5 * cm])
        p_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), SLATE_LIGHT),
                    ("BOX", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                    ("INNERGRID", (0, 0), (-1, -1), 0.5, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(p_tbl)

    # Full Questions & Answers Transcript
    story.append(Paragraph("Interview Questions &amp; Answers", h_section))
    has_messages = any(messages_by_round.values())
    if not has_messages:
        story.append(
            Paragraph(
                "No spoken Q&amp;A turns were recorded for this session.",
                muted,
            )
        )
    else:
        for r in rounds:
            msgs = messages_by_round.get(r["id"], [])
            if not msgs:
                continue
            story.append(
                Paragraph(
                    f"<b>Round {r['round_number']} — {str(r['round_type']).upper()}</b>",
                    ParagraphStyle("RH", parent=body, textColor=BRAND_INDIGO, spaceBefore=8, spaceAfter=4),
                )
            )
            q_num = 0
            a_num = 0
            for m in msgs:
                is_q = m.get("sender") == "interviewer"
                if is_q:
                    q_num += 1
                    label_html = f"<font color='#4f46e5'><b>Q{q_num} — Question:</b></font>"
                    bg = colors.HexColor("#eef2ff")
                    border = colors.HexColor("#c7d2fe")
                else:
                    a_num += 1
                    label_html = f"<font color='#065f46'><b>A{a_num} — Answer:</b></font>"
                    bg = colors.HexColor("#f8fafc")
                    border = SLATE_BORDER

                meta_parts = []
                if not is_q and m.get("speaking_wpm"):
                    meta_parts.append(f"{m['speaking_wpm']} WPM")
                if m.get("filler_word_count", 0) > 0:
                    fc = m["filler_word_count"]
                    meta_parts.append(f"{fc} filler{'s' if fc != 1 else ''}")
                meta_html = (
                    f"  <font color='#d97706' size='7.5'>[{' · '.join(meta_parts)}]</font>"
                    if meta_parts
                    else ""
                )

                qa_box = Table(
                    [[Paragraph(f"{label_html} {_esc(m.get('content', ''))}{meta_html}", body)]],
                    colWidths=[18.2 * cm],
                )
                qa_box.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, -1), bg),
                            ("BOX", (0, 0), (-1, -1), 0.5, border),
                            ("LEFTPADDING", (0, 0), (-1, -1), 9),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                            ("TOPPADDING", (0, 0), (-1, -1), 5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                        ]
                    )
                )
                story.append(qa_box)
                story.append(Spacer(1, 3))

    story.append(Spacer(1, 10 * mm))
    story.append(HRFlowable(width="100%", thickness=0.5, color=SLATE_BORDER, spaceAfter=4))
    story.append(
        Paragraph(
            "<font color='#64748b' size='8'>Prepared by <b>Rehearse.A!</b> AI Evaluation Engine. Keep practicing daily to raise your placement readiness score.</font>",
            ParagraphStyle("EndNote", parent=body, alignment=1),
        )
    )

    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buf.getvalue()
