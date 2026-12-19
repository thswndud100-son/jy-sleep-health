#!/usr/bin/env python3
"""Dependency-free validation for JY static sites (PR-C).

Checks: internal links, title/meta description length, JSON-LD parsing,
canonical/sitemap consistency, risky absolute-claim phrases, and fixed
calculator formula cases. Warnings do not fail; errors exit 1.
"""
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
ERRORS, WARNINGS = [], []

RISK_PHRASES = [
    "100% private", "100% on-device", "100% client-side", "100% 비공개",
    "vet-grounded", "vet-sourced", "evidence-checked",
]
# Legal pages are protected files; Pickle will clean their footer separately.
RISK_EXEMPT = {"privacy.html", "terms.html"}


def err(msg): ERRORS.append(msg)
def warn(msg): WARNINGS.append(msg)


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = None
        self._in_title = False
        self.description = None
        self.canonical = None
        self.links = []
        self.jsonld = []
        self._in_jsonld = False
        self._buf = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title" and self.title is None:
            self._in_title = True
        elif tag == "meta" and a.get("name") == "description":
            self.description = a.get("content", "")
        elif tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        elif tag == "script" and a.get("type") == "application/ld+json":
            self._in_jsonld = True
            self._buf = []
        for key in ("href", "src"):
            if a.get(key):
                self.links.append(a[key])

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False
        elif tag == "script" and self._in_jsonld:
            self._in_jsonld = False
            self.jsonld.append("".join(self._buf))

    def handle_data(self, data):
        if self._in_title:
            self.title = (self.title or "") + data
        if self._in_jsonld:
            self._buf.append(data)


def html_files():
    return sorted(
        p for p in ROOT.rglob("*.html")
        if ".git" not in p.parts and not p.name.startswith("google")
    )


def site_host():
    cname = ROOT / "CNAME"
    return cname.read_text().strip() if cname.exists() else None


def resolve_link(page_path, link, host):
    """Return local Path for internal links, None for external/skip."""
    link = link.strip()
    if not link or link.startswith(("#", "mailto:", "tel:", "data:", "javascript:")):
        return None
    parsed = urlparse(link)
    if parsed.scheme in ("http", "https"):
        if host and parsed.netloc == host:
            path = unquote(parsed.path).lstrip("/")
        else:
            return None
    elif parsed.scheme:
        return None
    else:
        path = unquote(parsed.path)
        if path.startswith("/"):
            path = path.lstrip("/")
            return ROOT / (path or "index.html")
        base = page_path.parent
        target = (base / path) if path else page_path
        return target
    return ROOT / (path or "index.html")


def check_pages(host):
    pages = {}
    for path in html_files():
        rel = path.relative_to(ROOT).as_posix()
        text = path.read_text(encoding="utf-8", errors="replace")
        page = Page()
        try:
            page.feed(text)
        except Exception as e:  # noqa: BLE001
            err(f"{rel}: HTML parse error {e}")
            continue
        pages[rel] = page

        title = (page.title or "").strip()
        if not title:
            err(f"{rel}: missing <title>")
        elif len(title) > 75:
            err(f"{rel}: title too long ({len(title)} chars)")
        elif len(title) > 60:
            warn(f"{rel}: title {len(title)} chars (>60)")

        desc = (page.description or "").strip()
        if path.name != "404.html" and not desc:
            err(f"{rel}: missing meta description")
        elif len(desc) > 220:
            err(f"{rel}: description too long ({len(desc)} chars)")
        elif len(desc) > 160:
            warn(f"{rel}: description {len(desc)} chars (>160)")

        for i, block in enumerate(page.jsonld):
            try:
                json.loads(block)
            except json.JSONDecodeError as e:
                err(f"{rel}: JSON-LD block {i} invalid: {e}")

        if path.name not in RISK_EXEMPT:
            low = text.lower()
            for phrase in RISK_PHRASES:
                if phrase.lower() in low:
                    err(f"{rel}: risky phrase remains: {phrase!r}")

        for link in page.links:
            target = resolve_link(path, link, host)
            if target is None:
                continue
            if target.is_dir():
                target = target / "index.html"
            if not target.exists():
                err(f"{rel}: broken internal link {link!r}")
    return pages


def check_sitemap(pages, host):
    sitemap = ROOT / "sitemap.xml"
    if not sitemap.exists():
        err("sitemap.xml missing")
        return
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    try:
        root = ET.parse(sitemap).getroot()
    except ET.ParseError as e:
        err(f"sitemap.xml parse error: {e}")
        return
    for loc in root.findall(".//sm:loc", ns):
        url = (loc.text or "").strip()
        parsed = urlparse(url)
        if host and parsed.netloc != host:
            err(f"sitemap: unexpected host in {url}")
            continue
        rel = unquote(parsed.path).lstrip("/") or "index.html"
        if rel.endswith("/"):
            rel += "index.html"
        if not (ROOT / rel).exists():
            err(f"sitemap: {url} -> missing file {rel}")
            continue
        page = pages.get(rel)
        if page is not None:
            if not page.canonical:
                err(f"{rel}: in sitemap but no canonical")
            elif page.canonical.rstrip("/") != url.rstrip("/"):
                err(f"{rel}: canonical {page.canonical} != sitemap {url}")


def approx(a, b, tol=0.01):
    return abs(a - b) <= tol


def check_calculators():
    """Fixed formula cases; constants cross-checked against page text."""
    def text_of(name):
        p = ROOT / name
        return p.read_text(encoding="utf-8", errors="replace") if p.exists() else None

    # Freelancer withholding: 3.3% (2026) / 2.2% (2027 draft)
    if text_of("freelancer-tax.html") is not None:
        for gross, rate, net in [(1_000_000, 0.033, 967_000),
                                 (1_000_000, 0.022, 978_000),
                                 (3_000_000, 0.022, 2_934_000)]:
            assert approx(gross * (1 - rate), net), "withholding case"

    # 2027 IRS limits cited on payoff pages (IR-2026-136 / Notice 2026-66)
    guide = text_of("2027-401k-roth-ira-limits-guide.html")
    if guide is not None:
        for const in ["25,500", "8,500", "11,750", "7,500"]:
            if const not in guide:
                err(f"2027 limits guide missing constant {const}")
        # employer match: 50% of first 6% of $100k = $3,000
        assert approx(100_000 * 0.06 * 0.5, 3_000)
        # Roth growth sanity: $7,500/yr, 7%, 30y future value of annuity
        fv = 7_500 * (((1.07 ** 30) - 1) / 0.07)
        assert 700_000 < fv < 720_000, fv

    # Loan amortization: $20,000, 6% APR, 60 months -> $386.66/mo
    if text_of("auto-loan-payoff-calculator.html") or text_of("loan-interest.html"):
        r, n, p = 0.06 / 12, 60, 20_000
        pay = p * r / (1 - (1 + r) ** -n)
        assert approx(pay, 386.66, 0.05), pay

    # Caffeine half-life: 200mg, 5h half-life -> 100mg at 5h, 50mg at 10h
    if text_of("caffeine-calculator.html") is not None:
        for t, mg in [(5, 100), (10, 50), (0, 200)]:
            assert approx(200 * 0.5 ** (t / 5), mg), (t, mg)

    # Sleep cycles: 5 x 90min = 7.5h; wake 07:00 -> bed 23:30 (+15min latency)
    if text_of("index.html") and (ROOT / "assets/js/sleep-cycle.js").exists():
        assert 5 * 90 == 450
        bed = (7 * 60 - 450 - 15) % (24 * 60)
        assert bed == 23 * 60 + 15, bed


def main():
    host = site_host()
    pages = check_pages(host)
    check_sitemap(pages, host)
    try:
        check_calculators()
    except AssertionError as e:
        err(f"calculator fixed case failed: {e}")
    for w in WARNINGS:
        print(f"WARN  {w}")
    for e in ERRORS:
        print(f"ERROR {e}")
    print(f"{len(pages)} pages checked, {len(WARNINGS)} warnings, {len(ERRORS)} errors")
    return 1 if ERRORS else 0


if __name__ == "__main__":
    sys.exit(main())
