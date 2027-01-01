"""Opens each file of out/ and reads its words back: one line of JSON, a word on each file."""
import json
import os
import shutil
import subprocess
import tempfile
import zipfile

MOST = 6000
ERRORS = ("#REF!", "#DIV/0!", "#NAME?", "#VALUE!", "#N/A", "#NUM!")
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "out")


class Wrong(Exception):
    pass


def sheet(path):
    try:
        import openpyxl
    except ImportError:
        return office(path)
    book = openpyxl.load_workbook(path)
    formulas = any(c.data_type == "f" for s in book for row in s.iter_rows() for c in row)
    read = path
    if formulas and shutil.which("soffice"):
        # A formula has no value until something computes it: LibreOffice does, in a copy.
        to = tempfile.mkdtemp()
        subprocess.run(
            ["soffice", "--headless", "--convert-to", "xlsx", "--outdir", to, path],
            capture_output=True, timeout=90, check=False,
        )
        copy = os.path.join(to, os.path.basename(path))
        read = copy if os.path.exists(copy) else path
    values = openpyxl.load_workbook(read, data_only=True)
    lines, wrong = [], []
    for s in values:
        lines.append(f"[{s.title}: {s.max_row} rows, {s.max_column} columns]")
        rows = list(s.iter_rows(values_only=True))
        for n, row in enumerate(rows, 1):
            wrong += [f"{s.title} row {n}: {v}" for v in row if v in ERRORS]
            # The beginning, and the end where totals are.
            if n <= 15 or n > len(rows) - 5:
                lines.append(" | ".join("" if v is None else str(v) for v in row))
            elif n == 16:
                lines.append("…")
    if wrong:
        raise Wrong("; ".join(wrong[:5]))
    return "\n".join(lines)


def office(path):
    with zipfile.ZipFile(path) as z:
        if z.testzip() or "[Content_Types].xml" not in z.namelist():
            raise Wrong("does not open")
    return ""


def word(path):
    try:
        import docx
    except ImportError:
        return office(path)
    d = docx.Document(path)
    return "\n".join(
        [p.text for p in d.paragraphs if p.text.strip()]
        + [" | ".join(c.text for c in r.cells) for t in d.tables for r in t.rows]
    )


def slides(path):
    try:
        import pptx
    except ImportError:
        return office(path)
    lines = []
    for n, s in enumerate(pptx.Presentation(path).slides, 1):
        lines.append(f"[Slide {n}]")
        lines += [x.text_frame.text for x in s.shapes if x.has_text_frame and x.text_frame.text]
    return "\n".join(lines)


def pdf(path):
    with open(path, "rb") as f:
        if f.read(5) != b"%PDF-":
            raise Wrong("does not open")
    try:
        import pypdf
    except ImportError:
        return ""
    pages = pypdf.PdfReader(path).pages
    if not len(pages):
        raise Wrong("has no page")
    return f"[{len(pages)} pages]\n" + "\n".join((p.extract_text() or "") for p in pages[:10])


def picture(path):
    try:
        from PIL import Image
    except ImportError:
        return ""
    with Image.open(path) as i:
        i.load()
        return f"[{i.width} x {i.height} pixels]"


def archive(path):
    with zipfile.ZipFile(path) as z:
        if z.testzip():
            raise Wrong("does not open")
        return "\n".join(z.namelist()[:200])


def text(path):
    with open(path, encoding="utf-8-sig") as f:
        words = f.read()
    if path.lower().endswith(".json"):
        json.loads(words)
    return words


KINDS = {
    "xlsx": sheet, "xlsm": sheet, "docx": word, "pptx": slides, "pdf": pdf, "zip": archive,
    "png": picture, "jpg": picture, "jpeg": picture, "webp": picture, "gif": picture,
    "csv": text, "tsv": text, "txt": text, "md": text, "json": text, "html": text, "ics": text,
    "svg": text, "xml": text, "vcf": text,
}

told = {}
for name in sorted(os.listdir(out))[:50]:
    path = os.path.join(out, name)
    if os.path.islink(path) or not os.path.isfile(path):
        continue
    one = {"ok": False, "words": "", "wrong": ""}
    try:
        if not os.path.getsize(path):
            raise Wrong("is empty")
        one["words"] = KINDS.get(name.rsplit(".", 1)[-1].lower(), lambda p: "")(path)[:MOST]
        one["ok"] = True
    except Wrong as e:
        one["wrong"] = str(e)[:300]
    except Exception as e:
        one["wrong"] = f"does not open: {type(e).__name__}"
    told[name] = one
print("\n" + json.dumps(told))
