import hashlib
import math
import re
import time
from pathlib import Path
from typing import Any, Dict, List
from urllib.parse import urlsplit

import cv2
import httpx
import networkx as nx
import pytesseract
from PIL import Image
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Complaint, ComplaintIndicator, DigitalIndicator, Evidence
from ..services.indicator_extractor import extract_indicators

for _tesseract_path in (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
):
    if Path(_tesseract_path).exists():
        pytesseract.pytesseract.tesseract_cmd = _tesseract_path
        break


def scan_image(path: Path) -> str:
    image = cv2.imread(str(path))
    if image is None:
        return ""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    gray = cv2.fastNlMeansDenoising(gray, h=15)
    gray = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
    return pytesseract.image_to_string(Image.fromarray(gray), lang="eng+tam").strip()[:20000]


def ocr_confidence(path: Path) -> float:
    image = cv2.imread(str(path))
    if image is None:
        return 0.0
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    gray = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
    data = pytesseract.image_to_data(Image.fromarray(gray), lang="eng+tam", output_type=pytesseract.Output.DICT)
    confidences = [float(value) for value in data.get("conf", []) if str(value).replace(".", "", 1).isdigit() and float(value) >= 0]
    if not confidences:
        return 0.0
    return round(sum(confidences) / len(confidences), 1)


def extract_ocr_indicators(text: str) -> Dict[str, List[str]]:
    items = extract_indicators(text)
    grouped: Dict[str, List[str]] = {}
    allowed = {"UPI ID", "URL", "Domain", "Phone", "Bank Transfer Ref", "Bank IFSC"}
    for item in items:
        if item["type"] in allowed:
            grouped.setdefault(item["type"], [])
            if item["value"] not in grouped[item["type"]]:
                grouped[item["type"]].append(item["value"])
    return grouped


def find_campaign_matches(db: Session) -> List[Dict[str, Any]]:
    graph = nx.Graph()
    links = (
        db.query(ComplaintIndicator, DigitalIndicator)
        .join(DigitalIndicator, DigitalIndicator.id == ComplaintIndicator.indicator_id)
        .all()
    )
    for ci, ind in links:
        complaint_node = f"complaint-{ci.complaint_id}"
        indicator_node = f"indicator-{ind.id}"
        graph.add_node(complaint_node, kind="complaint")
        graph.add_node(indicator_node, kind="indicator", label=ind.value)
        graph.add_edge(
            complaint_node,
            indicator_node,
            origin=ci.origin,
            indicator_type=ind.indicator_type,
            indicator=ind.value,
        )

    matches: Dict[tuple[int, int], Dict[str, Any]] = {}
    complaints = [n for n, d in graph.nodes(data=True) if d.get("kind") == "complaint"]
    for node in complaints:
        complaint_id = int(node.split("-", 1)[1])
        neighbors = list(graph.neighbors(node))
        for indicator_node in neighbors:
            indicator_data = graph.nodes[indicator_node]
            for linked_node in graph.neighbors(indicator_node):
                if linked_node == node or int(linked_node.split("-", 1)[1]) <= complaint_id:
                    continue
                linked_id = int(linked_node.split("-", 1)[1])
                key = tuple(sorted((complaint_id, linked_id)))
                entry = matches.setdefault(
                    key,
                    {"complaint_ids": list(key), "shared_indicators": [], "observed_matches": 0, "inferred_matches": 0},
                )
                edge = graph.edges[node, indicator_node]
                origin = edge.get("origin", "observed")
                match = f"{indicator_data.get('label', '')} ({indicator_data.get('kind', 'indicator')})"
                if match not in entry["shared_indicators"]:
                    entry["shared_indicators"].append(match)
                if origin == "observed" and graph.edges[linked_node, indicator_node].get("origin") == "observed":
                    entry["observed_matches"] += 1
                else:
                    entry["inferred_matches"] += 1

    results = []
    for entry in matches.values():
        observed = entry["observed_matches"]
        inferred = entry["inferred_matches"]
        score = min(100.0, round(observed * 35.0 + inferred * 15.0, 1))
        results.append(
            {
                **entry,
                "match_score": score,
                "confidence": "High" if observed >= 2 else "Medium" if observed == 1 else "Low",
                "relationship": "Observed" if observed else "Inferred",
                "explanation": (
                    f"{observed} observed shared indicator(s) and {inferred} AI-inferred indicator(s); "
                    "shared indicators require human verification."
                ),
            }
        )
    return sorted(results, key=lambda x: x["match_score"], reverse=True)


async def ollama_embedding(text: str) -> List[float]:
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_URL.rstrip('/')}/api/embed",
                json={"model": "nomic-embed-text", "input": text[:4000]},
            )
            if response.status_code == 404:
                response = await client.post(
                f"{settings.OLLAMA_URL.rstrip('/')}/api/embeddings",
                json={"model": "nomic-embed-text", "prompt": text[:4000]},
                )
            response.raise_for_status()
            data = response.json()
            embeddings = data.get("embeddings")
            if isinstance(embeddings, list) and embeddings and isinstance(embeddings[0], list):
                return [float(v) for v in embeddings[0][:4096]]
            embedding = data.get("embedding")
            if isinstance(embedding, list) and embedding:
                return [float(v) for v in embedding[:4096]]
    except Exception:
        pass
    source = text.encode("utf-8")
    digest = hashlib.sha256(source).digest()
    return [((b / 255.0) * 2.0 - 1.0) for b in digest] * 4


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if not norm_a or not norm_b:
        return 0.0
    return dot / (norm_a * norm_b)


def analyze_url_safely(raw_url: str) -> Dict[str, Any]:
    value = raw_url.strip()
    indicators = []
    score = 0
    try:
        parsed = urlsplit(value if "://" in value else f"http://{value}")
        host = (parsed.hostname or "").lower().rstrip(".")
        if not host:
            return {"url": value, "score": 100, "level": "Invalid", "risk_indicators": ["No valid hostname"]}
        if parsed.scheme not in {"http", "https"}:
            indicators.append("Unsupported scheme")
            score += 30
        if parsed.scheme == "http":
            indicators.append("Uses unencrypted HTTP")
            score += 15
        if re.match(r"^\d{1,3}(?:\.\d{1,3}){3}$", host):
            indicators.append("Uses an IP address instead of a domain")
            score += 25
        if len(host) > 30:
            indicators.append("Unusually long hostname")
            score += 10
        if re.search(r"(?:login|verify|secure|account|bonus|reward)", host):
            indicators.append("Potential impersonation keyword in hostname")
            score += 20
        if "-" in host:
            indicators.append("Hyphenated hostname")
            score += 5
        return {
            "url": value,
            "host": host,
            "score": min(100, score),
            "level": "High" if score >= 50 else "Medium" if score >= 20 else "Low",
            "risk_indicators": indicators,
            "visited": False,
            "confidential_data_transmitted": False,
        }
    except Exception:
        return {"url": value, "score": 100, "level": "Invalid", "risk_indicators": ["Malformed URL"]}
