#!/usr/bin/env python3
"""Generate one static HTML file per route with its own title, description and canonical.
Files are written as <route>.html so GitHub Pages serves them with HTTP 200."""
import json, re, os, html, datetime
BASE = "https://www.tidigakyrkan.se"
SITE = "Tidiga kyrkan"
tpl = open("index.html", encoding="utf-8").read()
books = {b["slug_sv"]: b for b in json.load(open("data/bible_books.json"))}
fathers = {f["slug"]: f for f in json.load(open("data/church_fathers.json"))}
arts = {a["slug"]: a for a in json.load(open("data/tk_artiklar.json"))}
posts = {a["slug"]: a for a in json.load(open("data/tk_inlagg.json"))}
def clean(s): return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()
def trim(s, n):
    s = clean(s)
    return s if len(s) <= n else s[:n-1].rsplit(" ", 1)[0] + "…"
def nice(t):  # ALL-CAPS titles -> sentence case
    t = clean(t)
    return t.capitalize() if t.isupper() else t
def meta(path):
    p = path.strip("/").split("/")
    if p[0] == "bibel" and len(p) == 3 and p[1] in books:
        b = books[p[1]]
        return (f"{b['name_sv']} {p[2]}, kyrkofädernas kommentarer | {SITE}",
                f"Läs vad kyrkofäderna skrev om {b['name_sv']} kapitel {p[2]}. Kommentarer från den tidiga kyrkan, översatta till svenska, vers för vers.")
    if p[0] == "bibel" and len(p) == 2 and p[1] in books:
        b = books[p[1]]
        return (f"{b['name_sv']}, kommentarer av kyrkofäderna | {SITE}",
                f"Kyrkofädernas kommentarer till {b['name_sv']} på svenska. Välj bland {b['chapter_count']} kapitel och läs den tidiga kyrkans tolkning.")
    if p[0] == "kyrkofader" and len(p) == 2 and p[1] in fathers:
        f = fathers[p[1]]; n = f["display_name_sv"]; c = f.get("century_label") or "den tidiga kyrkan"
        return (f"{n}, kyrkofader från {c} | {SITE}",
                f"Läs {n} ({c}) på svenska: kommentarer till Bibeln och texter från kyrkofadern.")
    if p[0] == "tidiga-kyrkan" and len(p) == 3 and p[1] == "artikel" and p[2] in arts:
        a = arts[p[2]]
        return (f"{trim(nice(a['title']), 70)} | {SITE}", trim(a["content"], 155))
    if p[0] == "tidiga-kyrkan" and len(p) == 3 and p[1] == "inlagg" and p[2] in posts:
        a = posts[p[2]]
        return (f"{trim(nice(a['title']), 70)} | {SITE}",
                f"{nice(a['title'])}: citat från kyrkofäderna och den tidiga kyrkan, på svenska.")
    if p[0] == "amne" and len(p) == 2:
        t = p[1].replace("-", " ").capitalize()
        return (f"{t}, den tidiga kyrkan och kyrkofäderna | {SITE}",
                f"{t}: texter, citat och kommentarer från kyrkofäderna och den tidiga kyrkan, på svenska.")
    fixed = {"bibel": ("Bibeln med kyrkofädernas kommentarer", "Bläddra bok för bok genom Bibeln och läs kyrkofädernas kommentarer på svenska."),
             "kyrkofader": ("Kyrkofäderna", "Alla kyrkofäder på ett ställe: läs deras kommentarer och texter på svenska."),
             "tidiga-kyrkan": ("Artiklar och citat om den tidiga kyrkan", "Artiklar och citat om den tidiga kyrkan, apostolisk tro och tradition, på svenska."),
             "projekt": ("Andra projekt", "Andra projekt kopplade till Tidiga kyrkan.")}
    if p[0] in fixed and len(p) == 1:
        t, d = fixed[p[0]]; return (f"{t} | {SITE}", d)
    return None
def render(path, title, desc):
    h = tpl
    url = BASE + path
    e = html.escape
    h = re.sub(r"<title>.*?</title>", lambda m: f"<title>{e(title)}</title>", h, 1, re.S)
    h = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + e(desc, True), h, 1)
    h = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda m: m.group(1) + url, h, 1)
    h = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda m: m.group(1) + url, h, 1)
    h = re.sub(r'(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*', lambda m: m.group(1) + e(title, True), h)
    h = re.sub(r'(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*', lambda m: m.group(1) + e(desc, True), h)
    h = h.replace('<div id="root"></div>', f'<div id="root"><h1>{e(title.split(" | ")[0])}</h1><p>{e(desc)}</p></div>', 1)
    return h
sm = open("sitemap.xml", encoding="utf-8").read()
today = datetime.date.today().isoformat()
paths = [re.sub(r"^https?://[^/]+", "", u) or "/" for u in re.findall(r"<loc>([^<]+)</loc>", sm)]
n = skipped = 0
for path in paths:
    if path == "/": continue
    m = meta(path)
    if not m: skipped += 1; print("no meta:", path); continue
    out = path.strip("/") + ".html"
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    open(out, "w", encoding="utf-8").write(render(path, *m)); n += 1
sm = re.sub(r"<lastmod>[^<]*</lastmod>", f"<lastmod>{today}</lastmod>", sm)
open("sitemap.xml", "w", encoding="utf-8").write(sm)
print("generated", n, "skipped", skipped)
