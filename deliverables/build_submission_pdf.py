#!/usr/bin/env python3
"""
Builds a unified submission PDF from deliverables/submission.md and validates
assignment length constraints (Q4-Q20 <= 150 words each; Q21 between 750-1500 words).
"""
import argparse
import os
import re
import sys
import textwrap
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, Preformatted, SimpleDocTemplate, Spacer


def count_words(text: str) -> int:
    # Strip markdown formatting tokens before counting words
    cleaned = re.sub(r"```.*?```", lambda m: m.group(0).replace("```", " "), text, flags=re.S)
    cleaned = re.sub(r"[#>*`|_\[\]()]", " ", cleaned)
    return len([w for w in cleaned.split() if any(c.isalnum() for c in w)])


def validate_sections(md_text: str) -> list[str]:
    errors: list[str] = []
    # Validate Q4..Q20 blocks (delimited by "## Q<n>." headings)
    pattern = re.compile(r"^## (Q(\d+)\.\s+[^\n]+)\n(.*?)(?=^## |\Z)", re.M | re.S)
    matches = pattern.findall(md_text)
    found_nums = set()
    for heading, num_str, body in matches:
        num = int(num_str)
        found_nums.add(num)
        if 4 <= num <= 20:
            wc = count_words(body)
            print(f"  Word check {heading[:48]:48s} -> {wc} words")
            if wc > 150:
                errors.append(f"Q{num} exceeds 150-word limit ({wc} words)")
        elif num == 21:
            wc = count_words(body)
            print(f"  Word check {heading[:48]:48s} -> {wc} words")
            if not (750 <= wc <= 1500):
                errors.append(f"Q21 article must be 750-1500 words (got {wc})")
    for req in range(4, 22):
        if req not in found_nums:
            errors.append(f"Missing section Q{req}")
    return errors


def render_pdf(md_text: str, out_pdf: str) -> None:
    doc = SimpleDocTemplate(
        out_pdf,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title="Frugal Testing AI-Native Software Engineer Intern Submission",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontSize=16, spaceBefore=14, spaceAfter=8, textColor=colors.HexColor("#0f172a"))
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12.5, spaceBefore=12, spaceAfter=6, textColor=colors.HexColor("#1e3a8a"))
    h3 = ParagraphStyle("H3", parent=styles["Heading3"], fontSize=10.5, spaceBefore=8, spaceAfter=4, textColor=colors.HexColor("#334155"))
    body = ParagraphStyle("Body", parent=styles["BodyText"], fontSize=9.5, leading=13.5, spaceAfter=5, textColor=colors.HexColor("#1e293b"))
    bullet = ParagraphStyle("Bullet", parent=body, leftIndent=14, firstLineIndent=-8, spaceAfter=3)
    code_style = ParagraphStyle("CodeBlock", fontName="Courier", fontSize=7.8, leading=10.5, backColor=colors.HexColor("#f1f5f9"), textColor=colors.HexColor("#0f172a"), leftIndent=8, rightIndent=8, spaceBefore=4, spaceAfter=6)

    def fmt_inline(s: str) -> str:
        s = escape(s)
        s = re.sub(r"`([^`]+)`", r'<font face="Courier" size="8.5">\1</font>', s)
        s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
        s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", s)
        return s

    def wrap_code_line(raw: str, max_width: int = 92) -> list[str]:
        if len(raw) <= max_width:
            return [raw]
        indent_len = len(raw) - len(raw.lstrip(" "))
        subsequent = " " * min(indent_len + 2, 8)
        return textwrap.wrap(
            raw,
            width=max_width,
            subsequent_indent=subsequent,
            break_long_words=True,
            break_on_hyphens=False,
        )

    story = []
    lines = md_text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.strip().startswith("```"):
            code_lines = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.extend(wrap_code_line(lines[i]))
                i += 1
            story.append(Preformatted("\n".join(code_lines), code_style))
        elif line.startswith("# "):
            story.append(Paragraph(fmt_inline(line[2:].strip()), h1))
        elif line.startswith("## "):
            story.append(Paragraph(fmt_inline(line[3:].strip()), h2))
        elif line.startswith("### "):
            story.append(Paragraph(fmt_inline(line[4:].strip()), h3))
        elif line.strip().startswith(("- ", "* ")):
            story.append(Paragraph("&bull; " + fmt_inline(line.strip()[2:].strip()), bullet))
        elif re.match(r"^\d+\.\s+", line.strip()):
            story.append(Paragraph(fmt_inline(line.strip()), bullet))
        elif line.strip() == "---":
            story.append(Spacer(1, 8))
        elif line.strip() == "":
            story.append(Spacer(1, 4))
        else:
            story.append(Paragraph(fmt_inline(line.strip()), body))
        i += 1

    doc.build(story)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="deliverables/submission.md")
    parser.add_argument("--output", default="deliverables/CandidateName_CollegeName_RollNumber.pdf")
    args = parser.parse_args()

    with open(args.input, "r", encoding="utf-8") as f:
        md_text = f.read()

    print("Validating Section B word limits:")
    errors = validate_sections(md_text)
    if errors:
        for err in errors:
            print("VALIDATION ERROR:", err, file=sys.stderr)
        return 1

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    render_pdf(md_text, args.output)
    print(f"Generated PDF successfully: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
