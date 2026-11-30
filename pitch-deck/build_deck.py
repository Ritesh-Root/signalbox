"""Build the TechXpress TX-MGT-02 deck on the official template backgrounds.

Run:  uv run --with python-pptx python pitch-deck/build_deck.py ["output.pptx"]
Each slide's background is the official template page (placeholder text removed),
set as the slide background so it cannot be moved or edited by accident.
All content sits inside the white box: x 0.70-12.36 in, y 2.37-6.83 in
(title slide: x 0.70-9.65 in, y 2.51-6.77 in).
"""
import os
import sys
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.oxml.ns import qn
from lxml import etree
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets")
REPO = "https://github.com/Ritesh-Root/signalbox"
# The submission form asks for the file to be named after the team.
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "The Chosen One's.pptx")

PURPLE = RGBColor(0x4B, 0x1A, 0x6B)
YELLOW = RGBColor(0xFF, 0xE0, 0x1B)
SOFTYEL = RGBColor(0xFF, 0xF7, 0xC2)
GOLD = RGBColor(0xE3, 0xB9, 0x00)
INK = RGBColor(0x2E, 0x2A, 0x3B)
MUTED = RGBColor(0x6B, 0x6B, 0x80)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
LAV = RGBColor(0xF3, 0xEE, 0xF8)
CREAM = RGBColor(0xFF, 0xFB, 0xEA)
HEAD, BODY = "Impact", "Calibri"
L, R = 1.0, 12.06          # inner left/right of the content box
W = R - L

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
prs.core_properties.title = "SignalBox: TX-MGT-02 (The Chosen One's)"
prs.core_properties.author = "The Chosen One's"
BLANK = prs.slide_layouts[6]


# ---------- helpers ----------
def T(text, **style):
    return (text, style)


def P(*runs, bullet=None, after=4, indent=0.2, align=None):
    return dict(runs=runs, bullet=bullet, after=after, indent=indent, align=align)


def _bullet(p, char, indent, color):
    pPr = p._p.get_or_add_pPr()
    pPr.set("marL", str(Emu(Inches(indent))))
    pPr.set("indent", str(-Emu(Inches(indent))))
    clr = etree.SubElement(pPr, qn("a:buClr"))
    etree.SubElement(clr, qn("a:srgbClr")).set("val", str(color))
    if char == "#":  # real auto-numbering (1. 2. 3.) so PowerPoint and Google Slides number it correctly
        etree.SubElement(pPr, qn("a:buFont")).set("typeface", "+mj-lt")
        etree.SubElement(pPr, qn("a:buAutoNum")).set("type", "arabicPeriod")
    else:
        etree.SubElement(pPr, qn("a:buFont")).set("typeface", "Arial")
        etree.SubElement(pPr, qn("a:buChar")).set("char", char)


def write(tf, paras, size=14, color=INK, font=BODY, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, margin=0.0):
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = Inches(margin)
    for i, pd in enumerate(paras):
        if isinstance(pd, str):
            pd = P(T(pd))
        elif isinstance(pd, tuple):
            pd = P(pd)
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = pd["align"] or align
        p.space_after = Pt(pd["after"])
        for text, st in pd["runs"]:
            r = p.add_run()
            r.text = text
            f = r.font
            f.name = st.get("font", font)
            f.size = Pt(st.get("size", size))
            if "bold" in st:
                f.bold = st["bold"]
            if "italic" in st:
                f.italic = st["italic"]
            f.color.rgb = st.get("color", color)
            if st.get("link"):
                r.hyperlink.address = st["link"]
        if pd["bullet"]:
            _bullet(p, pd["bullet"], pd["indent"], (pd["runs"][0][1].get("bucolor") or PURPLE))
    return tf


def text(s, x, y, w, h, paras, **kw):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    write(tb.text_frame, paras, **kw)
    return tb


def head(s, x, y, w, label, size=20, color=PURPLE):
    return text(s, x, y, w, 0.42, [P(T(label, font=HEAD, size=size, color=color), after=0)])


def shape(s, x, y, w, h, fill=None, line=None, lw=1.5, kind=MSO_SHAPE.ROUNDED_RECTANGLE, radius=0.1, dash=None):
    sh = s.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
    if line is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = line
        sh.line.width = Pt(lw)
        if dash:
            sh.line.dash_style = dash
    if kind == MSO_SHAPE.ROUNDED_RECTANGLE:
        sh.adjustments[0] = radius
    sh.shadow.inherit = False
    return sh


def picture(s, path, x, y, w, h):
    iw, ih = Image.open(path).size
    ar = iw / ih
    ww, hh = (h * ar, h) if w / h > ar else (w, w / ar)
    return s.shapes.add_picture(path, Inches(x + (w - ww) / 2), Inches(y + (h - hh) / 2), Inches(ww), Inches(hh))


def table(s, x, y, col_w, rows, row_h, size=11.5, header_size=12.5):
    shp = s.shapes.add_table(len(rows), len(col_w), Inches(x), Inches(y), Inches(sum(col_w)), Inches(row_h[0] + row_h[1] * (len(rows) - 1)))
    tbl = shp.table
    tbl.horz_banding = False
    for j, cw in enumerate(col_w):
        tbl.columns[j].width = Inches(cw)
    for i, row in enumerate(rows):
        tbl.rows[i].height = Inches(row_h[0] if i == 0 else row_h[1])
        for j, val in enumerate(row):
            c = tbl.cell(i, j)
            c.margin_left = c.margin_right = Inches(0.1)
            c.margin_top = c.margin_bottom = Inches(0.03)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            c.fill.solid()
            if i == 0:
                c.fill.fore_color.rgb = PURPLE
                write(c.text_frame, [P(T(val, bold=True, color=WHITE, size=header_size), after=0)], anchor=MSO_ANCHOR.MIDDLE)
            else:
                c.fill.fore_color.rgb = LAV if i % 2 else WHITE
                st = dict(size=size, color=INK, bold=(j == 0))
                if j == 0:
                    st["color"] = PURPLE
                write(c.text_frame, [P(T(val, **st), after=0)], anchor=MSO_ANCHOR.MIDDLE)
    return tbl


def new_slide(bg, title=None):
    s = prs.slides.add_slide(BLANK)
    _, rid = s.part.get_or_add_image_part(os.path.join(ASSETS, bg))
    bg_xml = (
        '<p:bg xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
        'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="{rid}"/><a:srcRect/>'
        '<a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg>'
    )
    s._element.find(qn("p:cSld")).insert(0, etree.fromstring(bg_xml))
    if title:
        text(s, 2.35, 0.40, 9.1, 0.95, [P(T(title, font=HEAD, size=40, color=PURPLE), after=0)],
             align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    return s


def label_value(label, value, size=18):
    return P(T(label + ": ", font=HEAD, size=size + 1, color=PURPLE), T(value, size=size, color=INK), after=7)


def bullets(items, size=12.5, after=5, char="•"):
    out = []
    for item in items:
        if isinstance(item, tuple):          # (bold lead, rest)
            lead, rest = item
            out.append(P(T(lead, bold=True, color=PURPLE, size=size), T(rest, size=size), bullet=char, after=after))
        else:
            out.append(P(T(item, size=size), bullet=char, after=after))
    return out


# ---------- 1. Title ----------
s = new_slide("bg01.jpg")
text(s, 1.05, 2.68, 8.35, 3.95, [
    label_value("Team Name", "The Chosen One's"),
    label_value("PS Category", "Management"),
    label_value("Problem Statement", "TX-MGT-02 · Integrated Event Operations Management and Real-Time "
                                     "Incident Response System for Large-Scale Institutional Events"),
    label_value("Our Solution", "SignalBox, one live control room for large events"),
    label_value("Team Members", "Ritesh Kumar Mahato (Leader), Raunaq Kumar Manjhi, Nikhil Ranjan, "
                                "Pranab Mohanty, Manisha Sharma"),
    label_value("College Name", "Siksha 'O' Anusandhan (Deemed to be University), Bhubaneswar"),
], anchor=MSO_ANCHOR.MIDDLE)

# ---------- 2. Project overview ----------
s = new_slide("bg02.jpg", "PROJECT OVERVIEW")
head(s, L, 2.52, W, "Proposed Solution")
text(s, L, 2.92, W, 0.75, [P(
    T("SignalBox", bold=True, color=PURPLE, size=14),
    T(" is a web + mobile (PWA) platform that gives organisers one live control room for the whole event, "
      "from venue setup to the final incident report. It replaces scattered WhatsApp groups, paper checklists "
      "and verbal relays with one real-time source of truth: every role sees what it needs on its own screen.",
      size=14), after=0)])
cards = [
    ("VENUE SETUP", "Zone-wise digital checklists with photo proof and a live readiness % for every zone.",
     "paper checklists"),
    ("CROWD MANAGEMENT", "Live headcount per zone from QR gate scans and volunteer counts; alerts before a zone hits its safe limit.",
     "guesswork at the gates"),
    ("VENDOR DELIVERY", "Time slots, QR gate passes and arrival tracking; any delay alerts the right coordinator.",
     "phone calls to chase trucks"),
    ("EMERGENCY RESPONSE", "QR or one-tap reports, AI triage, nearest-responder dispatch and automatic escalation.",
     "WhatsApp relays"),
]
cw, gap, cy, ch = (W - 3 * 0.2) / 4, 0.2, 3.78, 2.08
for i, (t, body, replaces) in enumerate(cards):
    x = L + i * (cw + gap)
    shape(s, x, cy, cw, ch, fill=WHITE, line=PURPLE, lw=2, radius=0.06)
    band = shape(s, x, cy, cw, 0.46, fill=PURPLE, kind=MSO_SHAPE.RECTANGLE)
    write(band.text_frame, [P(T(t, font=HEAD, size=15, color=YELLOW), after=0)], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    text(s, x + 0.14, cy + 0.56, cw - 0.28, 1.1, [P(T(body, size=13.5), after=0)])
    text(s, x + 0.14, cy + ch - 0.42, cw - 0.28, 0.34, [P(T("Replaces: ", bold=True, italic=True, size=11.5, color=PURPLE),
                                                        T(replaces, italic=True, size=11.5, color=MUTED), after=0)],
         anchor=MSO_ANCHOR.BOTTOM)
steps = [("PLAN", "zones, staff, vendors, SOPs"), ("RUN", "live dashboard"),
         ("RESPOND", "incidents in real time"), ("REVIEW", "timeline & report")]
sw = (W + 3 * 0.12) / 4
for i, (t, cap) in enumerate(steps):
    kind = MSO_SHAPE.PENTAGON if i == 0 else MSO_SHAPE.CHEVRON
    sh = shape(s, L + i * (sw - 0.12), 6.0, sw, 0.52, fill=YELLOW if i % 2 == 0 else SOFTYEL, line=PURPLE, lw=1.25, kind=kind)
    write(sh.text_frame, [P(T(t + "  ", font=HEAD, size=14, color=PURPLE), T(cap, size=11.5, color=INK), after=0)],
          align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)

# ---------- 3. Project overview (contd.) ----------
s = new_slide("bg02.jpg", "PROJECT OVERVIEW (CONTD.)")
head(s, L, 2.52, 6.4, "How It Addresses the Problem")
table(s, L, 2.95, [2.5, 3.9], [
    ("Pain point today", "How SignalBox fixes it"),
    ("Updates scattered across WhatsApp groups and calls", "One live dashboard; every update time-stamped and tied to a zone"),
    ("Paper checklists for venue setup", "Digital zone checklists with photo proof and readiness %"),
    ("Vendor deliveries chased by phone", "Delivery slots, QR gate passes and automatic delay alerts"),
    ("Crowd build-up noticed too late", "Live zone headcount with early-warning thresholds"),
    ("Incidents relayed by word of mouth", "Nearest responder auto-dispatched, with an escalation timer"),
    ("No accountability after the event", "Complete incident timeline and auto after-action report"),
], row_h=(0.34, 0.52), size=11.5)
head(s, 7.75, 2.52, 4.3, "Innovation & Uniqueness")
text(s, 7.75, 2.95, 4.32, 3.65, bullets([
    ("No app for the public: ", "a QR poster in every zone opens a report form with the location already filled in."),
    ("Escalation ladder: ", "an alert nobody accepts moves up on its own (volunteer → supervisor → control room)."),
    ("Works on weak networks: ", "the offline-first app queues reports; SMS as fallback."),
    ("AI triage, human decision: ", "reports in Odia, Hindi or English are sorted and scored; the control room confirms."),
    ("Grounded in practice: ", "follows the NDMA crowd-management guide and Incident Command System roles."),
], size=13.5, after=9))

# ---------- 4. Technical approach ----------
s = new_slide("bg03.jpg", "TECHNICAL APPROACH")
head(s, L, 2.52, 5.4, "Technologies to Be Used")
stack = [
    ("FRONTEND", "Next.js (React) PWA · Tailwind CSS · Leaflet venue maps"),
    ("REAL-TIME", "Socket.IO (WebSockets) for the live map and alerts"),
    ("BACKEND", "Node.js + Express REST API · JWT role-based login"),
    ("DATABASE", "PostgreSQL + PostGIS (zones) · Redis (pub/sub, timers)"),
    ("ALERTS", "Firebase Cloud Messaging · SMS gateway (MSG91 / Twilio)"),
    ("AI", "LLM API for report triage + keyword rule engine"),
    ("DEVOPS", "Docker · GitHub Actions · AWS / Render hosting"),
]
for i, (k, v) in enumerate(stack):
    y = 2.98 + i * 0.5
    chip = shape(s, L, y, 1.2, 0.36, fill=PURPLE, radius=0.3)
    write(chip.text_frame, [P(T(k, font=HEAD, size=12, color=YELLOW), after=0)], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    text(s, L + 1.32, y - 0.02, 4.2, 0.4, [P(T(v, size=12.5), after=0)], anchor=MSO_ANCHOR.MIDDLE)
head(s, 6.75, 2.52, 5.3, "Methodology & Implementation Process")
method = [
    ("Map the event: ", "zones and QR codes, staff roles, vendor slots, SOP playbooks."),
    ("Incident intake: ", "QR web form + volunteer app feeding a live control-room map."),
    ("Dispatch engine: ", "nearest qualified responder, acknowledgement timers, escalation."),
    ("Operations: ", "zone setup checklists, gate headcounts, vendor tracking."),
    ("Alerts: ", "push, SMS and zone broadcasts; offline queue with SMS fallback."),
    ("Test and pilot: ", "mock drill, then a campus-event pilot; tune using after-action data."),
]
for i, (lead, rest) in enumerate(method):
    y = 2.98 + i * 0.585
    n = shape(s, 6.75, y, 0.4, 0.4, fill=YELLOW, line=PURPLE, lw=1.5, kind=MSO_SHAPE.OVAL)
    write(n.text_frame, [P(T(str(i + 1), font=HEAD, size=14, color=PURPLE), after=0)], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    text(s, 7.28, y - 0.04, 4.78, 0.52, [P(T(lead, bold=True, color=PURPLE, size=12.5), T(rest, size=12.5), after=0)], anchor=MSO_ANCHOR.MIDDLE)

# ---------- 5. Architecture ----------
s = new_slide("bg03.jpg", "ARCHITECTURE / FLOW")
head(s, L, 2.52, 6, "System Architecture")
text(s, 6.5, 2.56, R - 6.5, 0.36, [P(T("Inputs → SignalBox core → the people who act", italic=True, size=12, color=MUTED), after=0)], align=PP_ALIGN.RIGHT)
picture(s, os.path.join(ASSETS, "architecture.png"), L, 2.98, W, 3.62)

# ---------- 6. Incident response flow ----------
s = new_slide("bg03.jpg", "INCIDENT RESPONSE FLOW")
head(s, L, 2.52, 6, "From Report to Resolution")
text(s, 6.5, 2.56, R - 6.5, 0.36, [P(T("Every alert has an owner and a clock", italic=True, size=12, color=MUTED), after=0)], align=PP_ALIGN.RIGHT)
picture(s, os.path.join(ASSETS, "incident_flow.png"), L, 2.98, W, 3.62)

# ---------- 7. Feasibility ----------
s = new_slide("bg04.jpg", "FEASIBILITY AND VIABILITY")
head(s, L, 2.52, W, "Feasibility Analysis")
feas = [("TECHNICAL", "Open-source, proven stack; the MVP fits the hackathon timeframe."),
        ("COST", "Pilot runs on free cloud tiers; paid SMS only for critical alerts."),
        ("HARDWARE", "None: staff phones, attendees' phones and printed QR posters."),
        ("DATA", "Starts with a venue map, zone list, staff roster and vendor list.")]
tw = (W - 3 * 0.15) / 4
for i, (k, v) in enumerate(feas):
    x = L + i * (tw + 0.15)
    shape(s, x, 2.93, tw, 1.0, fill=LAV, line=PURPLE, lw=1, radius=0.08)
    text(s, x + 0.12, 2.98, tw - 0.24, 0.92, [P(T(k, font=HEAD, size=14, color=PURPLE), after=1), P(T(v, size=11.5), after=0)])
table(s, L, 4.07, [3.7, W - 3.7], [
    ("Potential Challenges & Risks", "Strategies to Overcome Them"),
    ("Mobile networks jam in dense crowds", "Offline-first app queues reports and syncs later; SMS fallback; control room on local Wi-Fi"),
    ("Fake or prank reports", "Zone-locked QR codes, rate limits, optional photo; a volunteer checks low-priority reports first"),
    ("AI mislabels a real emergency", "Keyword rules (fire, unconscious, stampede) override AI; if unsure, treat as high; humans confirm"),
    ("Staff and volunteers don't adopt it", "Three-tap app, 10-minute briefing and a mock drill before the event"),
    ("Privacy of personal data", "Collect the minimum, role-based access, auto-delete after the event (DPDP Act, 2023)"),
], row_h=(0.34, 0.43), size=11.5)

# ---------- 8. Impact ----------
s = new_slide("bg05.jpg", "IMPACT AND BENEFITS")
kpis = [("< 60 s", "target time from a P1 report to a responder alert"),
        ("1", "live dashboard instead of many WhatsApp groups"),
        ("100%", "of incidents logged with a time-stamped trail"),
        ("0", "apps attendees must install to ask for help")]
for i, (big, cap) in enumerate(kpis):
    x = L + i * (tw + 0.15)
    shape(s, x, 2.58, tw, 1.08, fill=SOFTYEL, line=GOLD, lw=1.5, radius=0.08)
    text(s, x + 0.1, 2.6, tw - 0.2, 1.04, [P(T(big, font=HEAD, size=28, color=PURPLE), after=0),
                                         P(T(cap, size=11.5), after=0)], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
text(s, L, 3.68, W, 0.25, [P(T("Pilot targets, to be measured at the first event.", italic=True, size=9.5, color=MUTED), after=0)], align=PP_ALIGN.RIGHT)
head(s, L, 3.86, 5.4, "Impact on Target Audience")
text(s, L, 4.26, 5.35, 2.4, bullets([
    ("Organisers & administrators ", "(convocations, sports meets, festivals, summits): one live picture of the whole event."),
    ("Responders ", "(medical, security, fire): exact location and context before they arrive."),
    ("Volunteers & vendors: ", "clear tasks, slots and gate passes, with fewer phone calls."),
    ("Attendees: ", "ask for help in seconds by scanning a poster."),
], size=13.5, after=6))
head(s, 6.75, 3.86, 5.3, "Benefits of the Solution")
text(s, 6.75, 4.26, 5.3, 2.4, bullets([
    ("Social: ", "safer mass gatherings. Recent crowd crushes: Hathras 2024 (121 deaths), Bengaluru 2025 (11), Puri Rath Yatra 2025 (3)."),
    ("Economic: ", "fewer delays and idle staff; event plans reused every year."),
    ("Accountability: ", "every decision is on record for audits and inquiries."),
    ("Environmental: ", "paperless checklists, passes and reports."),
], size=13.5, after=6))

# ---------- 9. Research ----------
s = new_slide("bg06.jpg", "RESEARCH AND RESOURCES")
head(s, L, 2.52, 7.0, "References & Research Work")
refs = [
    ("NDMA (2014). ", "Managing Crowd at Events and Venues of Mass Gathering", ": guide for state governments, local authorities and organisers.",
     "https://ndma.gov.in/sites/default/files/PDF/Reports/managingcrowdsguide.pdf"),
    ("FEMA. ", "Incident Command System (ICS) Resource Center", ": command roles and escalation model.",
     "https://training.fema.gov/emiweb/is/icsresource/trainingmaterials/"),
    ("Times of India (30 Jun 2025). ", "Puri Rath Yatra stampede kills 3 as crowd swells to 20k", ".",
     "https://timesofindia.indiatimes.com/india/puri-rath-yatra-stampede-kills-3-as-crowd-swells-to-20k-outside-temple/articleshow/122149759.cms"),
    ("Wikipedia. ", "2025 Bengaluru crowd crush", " (11 deaths, ~2.5 lakh gathered).",
     "https://en.wikipedia.org/wiki/2025_Bengaluru_crowd_crush"),
    ("Wikipedia. ", "2024 Hathras crowd crush", " (121 deaths, ~2.5 lakh vs. 80,000 permitted).",
     "https://en.wikipedia.org/wiki/2024_Hathras_crowd_crush"),
    ("MeitY. ", "Digital Personal Data Protection Act, 2023", ".",
     "https://www.meity.gov.in/content/digital-personal-data-protection-act-2023"),
]
text(s, L, 2.92, 7.05, 2.1, [
    P(T(a, size=12), T(b, size=12, color=RGBColor(0x1C, 0x4F, 0xC4), link=url), T(c, size=12),
      bullet="#", indent=0.3, after=3)
    for i, (a, b, c, url) in enumerate(refs)])
head(s, L, 4.98, 7.0, "Existing Solutions We Studied", size=18)
text(s, L, 5.36, 7.05, 1.25, bullets([
    ("Ticketing apps (Eventbrite, Unstop): ", "handle entry, not live operations."),
    ("IT incident tools (PagerDuty, Opsgenie): ", "strong escalation, but built for servers, not venues."),
    ("WhatsApp + walkie-talkies: ", "fast, but no location, tracking or record. Nothing joins event ops with physical incident response."),
], size=12, after=3))
head(s, 8.4, 2.52, 3.66, "Links")
LINK = RGBColor(0x1C, 0x4F, 0xC4)
text(s, 8.4, 2.92, 3.66, 1.1, [
    P(T("Problem statement: ", bold=True, color=PURPLE, size=12),
      T("TX-MGT-02 on soatechxpress.in", size=12, color=LINK, link="https://soatechxpress.in/vortex/problem-statements"), bullet="•", after=4),
    P(T("GitHub repo: ", bold=True, color=PURPLE, size=12),
      T("github.com/Ritesh-Root/signalbox", size=12, color=LINK, link=REPO), bullet="•", after=4),
    P(T("Demo video: ", bold=True, color=PURPLE, size=12), T("shared after the build round", size=12), bullet="•", after=4),
])
ins = shape(s, 8.4, 4.12, 3.66, 2.45, fill=SOFTYEL, line=GOLD, lw=1.5, radius=0.06)
text(s, 8.58, 4.2, 3.32, 2.3, [
    P(T("KEY INSIGHT", font=HEAD, size=17, color=PURPLE), after=4),
    P(T("Hathras: ", bold=True, size=12), T("~2.5 lakh came to an event permitted for 80,000.", size=12), after=2),
    P(T("Bengaluru: ", bold=True, size=12), T("~2.5 lakh gathered; the state admitted there was no SOP.", size=12), after=2),
    P(T("Puri: ", bold=True, size=12), T("~20,000 massed outside Gundicha Temple.", size=12), after=7),
    P(T("You can't manage a crowd you can't count. SignalBox counts every zone, live.", bold=True, size=12.5, color=PURPLE), after=0),
], anchor=MSO_ANCHOR.MIDDLE)

# ---------- 10. What's next ----------
s = new_slide("bg07.jpg", "WHAT'S NEXT?")
head(s, L, 2.52, 5.3, "Expanding the Project")
text(s, L, 2.94, 5.3, 3.65, bullets([
    ("Computer vision ", "on existing CCTV for automatic crowd-density alerts."),
    ("IoT ", "panic buttons and footfall counters at gates."),
    ("Voice and IVR reporting ", "in Odia and Hindi for feature phones."),
    ("Direct hand-off ", "to 112 / 108 and police control rooms."),
    ("Multi-day mega events: ", "Rath Yatra, Bali Jatra, state sports meets."),
    ("Safety analytics ", "across events: which zones, times and setups cause trouble."),
], size=14, after=11))
head(s, 6.75, 2.52, 5.3, "Business Expansion")
road = [("DEC 26 – JAN 27", "MVP and pilot at an SOA campus event; publish the results"),
        ("Q1 2027", "5–10 colleges and event agencies across Odisha"),
        ("Q2 – Q3 2027", "Government events with district administrations (B2G)"),
        ("2028", "National SaaS; partner with event and security agencies")]
line = s.shapes.add_connector(1, Inches(7.4), Inches(3.2), Inches(7.4), Inches(5.75))
line.line.color.rgb, line.line.width = PURPLE, Pt(2.5)
for i, (d, v) in enumerate(road):
    y = 2.98 + i * 0.83
    chip = shape(s, 6.75, y, 1.3, 0.44, fill=YELLOW, line=PURPLE, lw=1.5, radius=0.25)
    write(chip.text_frame, [P(T(d, font=HEAD, size=11.5, color=PURPLE), after=0)], align=PP_ALIGN.CENTER, anchor=MSO_ANCHOR.MIDDLE)
    text(s, 8.2, y - 0.06, 3.86, 0.56, [P(T(v, size=12.5), after=0)], anchor=MSO_ANCHOR.MIDDLE)
text(s, 6.75, 6.27, 5.3, 0.35, [P(T("Funding: ", bold=True, color=PURPLE, size=12), T("university incubator and Startup Odisha support, then a seed round.", size=12), after=0)])

# ---------- 11. Prototype (working MVP) ----------
s = new_slide("bg08.jpg", "PROTOTYPE / MODEL")
head(s, L, 2.52, 4.6, "What We Built")
text(s, L, 2.9, 4.55, 0.9, [P(T("A working MVP: QR incident reporting → live control-room map → "
                                 "auto-dispatch with escalation timers. Core logic covered by automated tests.", size=12.5), after=0)])
head(s, L, 3.62, 4.6, "Key Features (working today)")
text(s, L, 4.0, 4.55, 1.35, [
    P(T(t, size=12.5), bullet="#", indent=0.3, after=4) for i, t in enumerate([
        "Report from a QR poster in under 15 seconds, zone auto-tagged",
        "Live map with incident status, responders and zone headcounts",
        "Auto-escalation and a full incident timeline for review"])])
head(s, L, 5.38, 4.6, "Demo / Repo Link")
text(s, L, 5.76, 4.55, 0.55, [P(T("github.com/Ritesh-Root/signalbox", size=12.5, color=LINK, link=REPO), after=0)])
shape(s, 5.82, 2.6, 6.26, 3.56, fill=None, line=PURPLE, lw=2, kind=MSO_SHAPE.RECTANGLE)
picture(s, os.path.join(ASSETS, "control_room.png"), 5.85, 2.63, 6.2, 3.5)
text(s, 5.82, 6.2, 6.26, 0.35, [P(T("Screenshot of the working SignalBox control room, running the demo scenario",
                                    italic=True, size=10.5, color=MUTED), after=0)], align=PP_ALIGN.CENTER)

# ---------- 12. Business model ----------
s = new_slide("bg09.jpg", "BUSINESS MODEL")
quads = [
    ("TARGET CUSTOMERS", ["Universities and colleges: convocations, fests, sports meets",
                          "Event agencies and venues (stadiums, convention centres)",
                          "Government departments and district administrations",
                          "Temple and festival committees (e.g. Rath Yatra)"]),
    ("VALUE PROPOSITION", ["One live system instead of WhatsApp, paper and spreadsheets",
                           "Faster response, so fewer incidents turn into crises",
                           "Full audit trail for accountability; no app for attendees",
                           "Reusable event templates: next year's setup in an hour"]),
    ("REVENUE STREAMS", ["Freemium: free for small events",
                         "Per-event licence priced by attendee count; annual campus or venue plan",
                         "B2G contracts plus setup, training and mock-drill services",
                         "Add-ons: SMS bundles, CCTV and IoT integrations"]),
    ("COSTS & GO-TO-MARKET", ["Costs: cloud hosting, SMS / WhatsApp messages, onboarding and support",
                              "Go-to-market: SOA events as first reference → college fest committees in Odisha → "
                              "event agencies → government tenders"]),
]
qw, qh = (W - 0.25) / 2, 1.9
for i, (t, items) in enumerate(quads):
    x = L + (i % 2) * (qw + 0.25)
    y = 2.6 + (i // 2) * (qh + 0.12)
    shape(s, x, y, qw, qh, fill=CREAM, line=PURPLE, lw=1.25, kind=MSO_SHAPE.RECTANGLE, dash=MSO_LINE_DASH_STYLE.DASH)
    text(s, x + 0.2, y + 0.12, qw - 0.4, qh - 0.2, [P(T(t, font=HEAD, size=18, color=PURPLE), after=6)] + bullets(items, size=13.5, after=5))

prs.save(OUT)
print("saved", OUT, "slides:", len(prs.slides))
