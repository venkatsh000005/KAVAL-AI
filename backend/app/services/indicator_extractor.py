import re
from typing import Dict, List
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

PAYMENT_GATEWAY_KEYWORDS = (
    "razorpay",
    "paytm",
    "phonepe",
    "gpay",
    "googlepay",
    "cashfree",
    "payu",
    "stripe",
    "paypal",
    "instamojo",
    "bharatpe",
)

PAYMENT_LINK_DOMAINS = (
    "rzp.io",
    "paytm.me",
    "phon.pe",
    "upi://",
    "paypal.me",
    "pmny.in",
)


def extract_indicators(text: str) -> List[Dict[str, str]]:
    """
    Deterministic regex-based digital & payment indicator extraction.
    Returns a deduplicated list of {type, value, normalized, context}.
    """
    body = text or ""
    found: dict[tuple[str, str], Dict[str, str]] = {}

    def add(ind_type: str, raw_val: str, norm_val: str, ctx: str = "") -> None:
        key = (ind_type, norm_val)
        if key not in found and norm_val:
            found[key] = {
                "type": ind_type,
                "value": raw_val.strip(),
                "normalized": norm_val.strip(),
                "context": ctx[:200],
            }

    def normalize_url(raw_url: str) -> str:
        try:
            parts = urlsplit(raw_url)
            host = (parts.hostname or "").lower().removeprefix("www.")
            if not host:
                return raw_url.rstrip("/").lower()
            port = f":{parts.port}" if parts.port and parts.port not in (80, 443) else ""
            scheme = parts.scheme.lower()
            cleaned_query = [
                (key.lower(), value)
                for key, value in parse_qsl(parts.query, keep_blank_values=True)
                if key.lower() not in {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"}
            ]
            query = urlencode(cleaned_query, doseq=True)
            path = re.sub(r"/+", "/", parts.path or "")
            if path != "/":
                path = path.rstrip("/")
            else:
                path = ""
            return urlunsplit((scheme, f"{host}{port}", path or "", query, "")).lower()
        except (TypeError, ValueError):
            return raw_url.rstrip("/").lower()

    # 1. URLs & Domains
    for m in re.finditer(r"https?://[^\s<>\"']+", body, re.I):
        url = m.group(0).rstrip(".,);")
        normalized_url = normalize_url(url)
        add("URL", url, normalized_url, body[max(0, m.start() - 25) : m.end() + 25])
        try:
            host = urlsplit(url).hostname
            if host:
                clean_host = host.rstrip(".,)").removeprefix("www.").lower()
                add("Domain", clean_host, clean_host, url)
                if any(pl in url.lower() for pl in PAYMENT_LINK_DOMAINS) or "pay" in clean_host:
                    add("Payment Link", url, normalized_url, "URL matched payment-link pattern")
        except ValueError:
            pass

    # UPI deep links (upi://pay?pa=...)
    for m in re.finditer(r"upi://[^\s<>\"']+", body, re.I):
        uri = m.group(0).rstrip(".,);")
        add("Payment Link", uri, uri.lower(), "UPI deep link")

    # 2. Emails vs UPI IDs
    known_upi_hosts = {
        "okicici", "okhdfcbank", "oksbi", "okaxis", "ybl", "apl",
        "ibl", "axl", "paytm", "upi", "pingpay", "waicici",
    }
    for m in re.finditer(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*", body.lower()):
        alias = m.group(0)
        domain_part = alias.split("@", 1)[1]
        if "." in domain_part and domain_part not in known_upi_hosts:
            add("Email", alias, alias, body[max(0, m.start() - 20) : m.end() + 20])
        else:
            add("UPI ID", alias, alias, body[max(0, m.start() - 20) : m.end() + 20])

    # 3. Indian Mobile Numbers
    for m in re.finditer(r"(?<!\d)(?:\+?91[ -]?)?([6-9]\d{4}[ -]?\d{5})(?!\d)", body):
        digits = re.sub(r"\D", "", m.group(1))
        if len(digits) == 10:
            add("Phone", digits, digits, body[max(0, m.start() - 20) : m.end() + 20])

    # 4. Bank transfer references (IFSC, UTR, Account hints)
    for m in re.finditer(r"\b([A-Z]{4}0[A-Z0-9]{6})\b", body):
        add("Bank IFSC", m.group(1), m.group(1).upper(), "IFSC code pattern")
    for m in re.finditer(r"(?i)\b(?:utr|rrn|ref(?:\s*no)?|txn)\s*[:#-]?\s*([A-Z0-9]{10,22})\b", body):
        add("Bank Transfer Ref", m.group(1), m.group(1).upper(), m.group(0))

    # 5. QR payment / Gateway / Crypto / Gift card references
    for m in re.finditer(r"(?i)\b(qr\s*code|scan\s+and\s+pay|bharat\s*qr)\b", body):
        add("QR Payment Ref", m.group(0), "qr-payment-mentioned", body[max(0, m.start() - 25) : m.end() + 25])

    for gw in PAYMENT_GATEWAY_KEYWORDS:
        if re.search(rf"(?i)\b{re.escape(gw)}\b", body):
            add("Payment Gateway", gw.title(), gw.lower(), f"Gateway keyword: {gw}")

    # Crypto (BTC / ETH / USDT-TRC20)
    for m in re.finditer(r"\b(bc1[a-zA-HJ-NP-Z0-9]{25,39}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b", body):
        add("Crypto Address", m.group(1), m.group(1), "Bitcoin address pattern")
    for m in re.finditer(r"\b(0x[a-fA-F0-9]{40})\b", body):
        add("Crypto Address", m.group(1), m.group(1).lower(), "EVM/ERC20 address pattern")
    for m in re.finditer(r"\b(T[A-Za-z1-9]{33})\b", body):
        add("Crypto Address", m.group(1), m.group(1), "TRC20/TRON address pattern")

    # Gift cards
    for m in re.finditer(r"(?i)\b(amazon\s+gift\s+card|google\s+play\s+card|apple\s+gift\s+card|steam\s+card|gift\s+voucher)\b", body):
        add("Gift Card Ref", m.group(0), m.group(0).lower(), body[max(0, m.start() - 20) : m.end() + 20])

    return sorted(found.values(), key=lambda x: (x["type"], x["normalized"]))
