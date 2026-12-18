"""Write the app's data back into the original planner workbook.

The workbook is patched at the XML level (not re-saved through openpyxl), so its charts,
conditional formatting, data validation and formulas survive untouched. Only the
input cells that she would normally type into are filled in, and Excel is told to
recalculate everything when the file is opened.
"""
import io
import re
import zipfile
from datetime import date
from pathlib import PurePosixPath

from lxml import etree

NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"


def q(tag):
    return f"{{{NS}}}{tag}"


def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n


def excel_serial(iso):
    return (date.fromisoformat(iso) - date(1899, 12, 30)).days


class Sheet:
    def __init__(self, xml_bytes):
        self.root = etree.fromstring(xml_bytes)
        self.data = self.root.find(q("sheetData"))
        self.rows = {int(r.get("r")): r for r in self.data.findall(q("row"))}

    def _row(self, n):
        if n in self.rows:
            return self.rows[n]
        row = etree.Element(q("row"), r=str(n))
        later = [r for k, r in self.rows.items() if k > n]
        if later:
            min(later, key=lambda e: int(e.get("r"))).addprevious(row)
        else:
            self.data.append(row)
        self.rows[n] = row
        return row

    def _cell(self, ref):
        n = int(re.search(r"\d+", ref).group(0))
        row = self._row(n)
        target = col_index(ref)
        for c in row.findall(q("c")):
            ci = col_index(c.get("r"))
            if ci == target:
                return c
            if ci > target:
                new = etree.Element(q("c"), r=ref)
                c.addprevious(new)
                return new
        new = etree.SubElement(row, q("c"), r=ref)
        return new

    def set(self, ref, value):
        if value is None or value == "":
            return
        c = self._cell(ref)
        for child in list(c):
            c.remove(child)
        c.attrib.pop("t", None)
        if isinstance(value, bool):
            value = "Yes" if value else "No"
        if isinstance(value, (int, float)):
            v = etree.SubElement(c, q("v"))
            v.text = repr(value) if isinstance(value, float) else str(value)
        else:
            c.set("t", "inlineStr")
            is_ = etree.SubElement(c, q("is"))
            t = etree.SubElement(is_, q("t"))
            t.text = str(value)
            t.set(XML_SPACE, "preserve")

    def set_date(self, ref, iso):
        if iso:
            self.set(ref, excel_serial(iso))

    def bytes(self):
        return etree.tostring(self.root, xml_declaration=True, encoding="UTF-8", standalone=True)


def _sheet_paths(zf):
    wb = etree.fromstring(zf.read("xl/workbook.xml"))
    rels = etree.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    targets = {r.get("Id"): r.get("Target") for r in rels.findall(f"{{{PKG_REL_NS}}}Relationship")}
    out = {}
    for s in wb.find(q("sheets")).findall(q("sheet")):
        t = targets[s.get(f"{{{REL_NS}}}id")]
        path = t.lstrip("/") if t.startswith("/") else str(PurePosixPath("xl") / t)
        out[s.get("name")] = path
    return out


def build_workbook(template_path, plan, data):
    with zipfile.ZipFile(template_path) as zf:
        paths = _sheet_paths(zf)
        files = {n: zf.read(n) for n in zf.namelist()}
        infos = {i.filename: i for i in zf.infolist()}

    sheets = {name: Sheet(files[p]) for name, p in paths.items()
              if name in ("Daily Progress Tracker", "Grand Test Tracker", "Subject Revision Tracker", "Error Notebook")}

    dpt = sheets["Daily Progress Tracker"]
    for day in plan["days"]:
        p = data["progress"].get(day["date"])
        if not p:
            continue
        r = day["row"]
        dpt.set(f"G{r}", p.get("topicsCompleted"))
        dpt.set(f"I{r}", p.get("mcqAttempted"))
        dpt.set(f"J{r}", p.get("mcqCorrect"))
        dpt.set(f"M{r}", p.get("pyqDone"))
        dpt.set(f"N{r}", p.get("imageDone"))
        dpt.set(f"P{r}", p.get("hours"))
        dpt.set(f"Q{r}", p.get("status"))
        dpt.set(f"S{r}", p.get("remarks"))

    gtt = sheets["Grand Test Tracker"]
    st = data["settings"]
    gtt.set("C3", st.get("marksCorrect"))
    gtt.set("C4", st.get("marksNegative"))
    gtt.set("C5", st.get("questionsPerGt"))
    for gt in plan["gts"]:
        g = data["gts"].get(gt["no"])
        if not g:
            continue
        r = gt["row"]
        for col, key in (("H", "correct"), ("I", "incorrect"), ("N", "rank"), ("O", "conceptual"),
                         ("P", "knowledgeGap"), ("Q", "silly"), ("R", "incorrectGuess"),
                         ("S", "misinterpretation"), ("T", "timeMgmt"), ("V", "weakSubjects"),
                         ("X", "actionPoints")):
            gtt.set(f"{col}{r}", g.get(key))
        if g.get("correct") is not None or g.get("analysisDone"):
            gtt.set(f"W{r}", "Yes" if g.get("analysisDone") else "No")

    srt = sheets["Subject Revision Tracker"]
    rows = {s["name"]: s["row"] for s in plan["subjects"]}
    cols = {1: ("E", "F"), 2: ("H", "I"), 3: ("K", "L"), 4: ("N", "O")}
    for s in data["subjects"]:
        r = rows.get(s["subject"])
        if not r:
            continue
        sc, dc = cols[s["rev"]]
        srt.set(f"{sc}{r}", s.get("status") or "Not Started")
        srt.set_date(f"{dc}{r}", s.get("completedOn"))

    en = sheets["Error Notebook"]
    errors = sorted(data["errors"], key=lambda e: (e.get("dateIdentified") or "", e.get("createdAt") or ""))[:300]
    for i, e in enumerate(errors):
        r = 5 + i
        en.set_date(f"B{r}", e.get("dateIdentified"))
        for col, key in (("C", "source"), ("D", "subject"), ("E", "topic"), ("F", "category"),
                         ("G", "questionRef"), ("H", "correctConcept"), ("I", "reason"), ("J", "priority")):
            en.set(f"{col}{r}", e.get(key))
        en.set_date(f"K{r}", e.get("revisitedOn"))
        en.set(f"L{r}", "Yes" if e.get("resolved") else "No")

    for name, sh in sheets.items():
        files[paths[name]] = sh.bytes()

    wb = etree.fromstring(files["xl/workbook.xml"])
    calc = wb.find(q("calcPr"))
    if calc is None:
        calc = etree.SubElement(wb, q("calcPr"))
    calc.set("fullCalcOnLoad", "1")
    files["xl/workbook.xml"] = etree.tostring(wb, xml_declaration=True, encoding="UTF-8", standalone=True)

    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, content in files.items():
            info = infos[name]
            zi = zipfile.ZipInfo(name, date_time=info.date_time)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, content)
    out.seek(0)
    return out
