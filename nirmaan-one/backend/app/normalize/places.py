"""Place normalization: districts against a gazetteer, villages by cleaning + phonetic canonical form."""
from __future__ import annotations

import re
from functools import lru_cache

from rapidfuzz import fuzz, process

from .names import canon_token

# Karnataka districts (canonical) with common spellings, old names and HQ city names.
DISTRICTS: dict[str, list[str]] = {
    "Bagalkote": ["bagalkot", "bagalkote"],
    "Ballari": ["bellary", "ballari"],
    "Belagavi": ["belgaum", "belagavi", "belgavi", "belgam"],
    "Bengaluru Rural": ["bangalore rural", "bengaluru rural", "doddaballapur", "devanahalli"],
    "Bengaluru Urban": ["bangalore", "bengaluru", "bangalore urban", "bengaluru urban", "blore", "bangaluru", "banglore"],
    "Bidar": ["bidar"],
    "Chamarajanagar": ["chamarajanagar", "chamrajnagar", "chamarajanagara"],
    "Chikkaballapura": ["chikballapur", "chikkaballapur", "chikkaballapura", "chickballapur"],
    "Chikkamagaluru": ["chikmagalur", "chikkamagaluru", "chikmagaluru"],
    "Chitradurga": ["chitradurga", "chitrdurga"],
    "Dakshina Kannada": ["dakshina kannada", "mangalore", "mangaluru", "south canara", "dk"],
    "Davanagere": ["davangere", "davanagere"],
    "Dharwad": ["dharwad", "hubli", "hubballi", "dharwar"],
    "Gadag": ["gadag"],
    "Hassan": ["hassan", "hasan"],
    "Haveri": ["haveri"],
    "Kalaburagi": ["gulbarga", "kalaburagi", "kalburgi"],
    "Kodagu": ["kodagu", "coorg", "madikeri"],
    "Kolar": ["kolar", "kolara"],
    "Koppal": ["koppal"],
    "Mandya": ["mandya"],
    "Mysuru": ["mysore", "mysuru", "mysuru city", "maisuru"],
    "Raichur": ["raichur"],
    "Ramanagara": ["ramanagara", "ramanagaram", "ramnagar"],
    "Shivamogga": ["shimoga", "shivamogga", "shimogga"],
    "Tumakuru": ["tumkur", "tumakuru", "tumkuru"],
    "Udupi": ["udupi", "udipi"],
    "Uttara Kannada": ["uttara kannada", "karwar", "north canara"],
    "Vijayapura": ["bijapur", "vijayapura"],
    "Vijayanagara": ["hospet", "hosapete", "vijayanagara"],
    "Yadgir": ["yadgir", "yadagiri"],
}
_ALIASES = {alias: canon for canon, aliases in DISTRICTS.items() for alias in aliases + [canon.lower()]}
_SUFFIX_RE = re.compile(
    r"\b(dist|district|dt|tq|taluk|taluka|tehsil|village|vill|vlg|post|po|hobli|city|town|rural urban|karnataka|ka|india)\b\.?",
    re.I,
)
_STREET_RE = re.compile(
    r"\b(road|rd|cross|main|street|st|near|opp|ward|layout|lane|house|no|flat|block|stage|phase|behind|bus|stand|temple)\b",
    re.I,
)


def _clean(s) -> str:
    if s is None:
        return ""
    s = str(s).lower()
    s = _SUFFIX_RE.sub(" ", s)
    s = re.sub(r"[^a-z\s]", " ", s)
    return " ".join(s.split())


@lru_cache(maxsize=20_000)
def normalize_district(raw) -> str | None:
    s = _clean(raw)
    if not s:
        return None
    if s in _ALIASES:
        return _ALIASES[s]
    hit = process.extractOne(s, list(_ALIASES), scorer=fuzz.WRatio, score_cutoff=86)
    if hit:
        return _ALIASES[hit[0]]
    return s.title()


def normalize_village(raw) -> dict | None:
    s = _clean(raw)
    if not s:
        return None
    return {"clean": s, "canon": " ".join(canon_token(t) for t in s.split()), "display": s.title()}


def parse_address(raw) -> tuple[dict | None, str | None]:
    """Extract (village, district) from a free-text address like '#12, 2nd Cross, Hosahalli, Mandya Dist'."""
    if not raw:
        return None, None
    parts = [p.strip() for p in re.split(r"[,;\n]", str(raw)) if p.strip()]
    district = None
    rest = []
    for p in parts:
        c = _clean(p)
        if not c:
            continue
        if district is None and (c in _ALIASES or process.extractOne(c, list(_ALIASES), scorer=fuzz.ratio, score_cutoff=88)):
            district = normalize_district(c)
            continue
        if _STREET_RE.search(p) or re.search(r"\d", p):
            continue
        rest.append(p)
    village = normalize_village(rest[-1]) if rest else None
    return village, district


def same_village(a: dict | None, b: dict | None) -> str | None:
    """Return 'equal', 'fuzzy' or None."""
    if not a or not b:
        return None
    if a["clean"] == b["clean"] or a["canon"] == b["canon"]:
        return "equal"
    if fuzz.ratio(a["canon"], b["canon"]) >= 80:
        return "fuzzy"
    return None
