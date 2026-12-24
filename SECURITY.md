# KAVAL AI — Security & Safeguards

- **Authentication & Sessions:** `bcrypt` password hashing (cost 12), SHA-256 hashed session tokens with configurable expiration, login rate limiting (5 attempts / 15 min), and RBAC enforcement on every protected endpoint.
- **Input Isolation & Prompt Injection Defense:** Complaint text is treated as untrusted input, wrapped in `<complaint>` delimiters, and sanitized against instruction-override patterns before local LLM prompting.
- **File Upload Safety:** Strict extension allowlist, 10 MB upload cap (3 MB for CSV/XLSX imports), Excel zip-bomb decompression limit (12 MB), local storage outside webroot, and SHA-256 integrity verification.
- **HTTP Hardening:** `TrustedHostMiddleware`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`.
- **Human-in-the-Loop:** AI outputs and risk scores are labeled as review indicators requiring officer verification; no automated notices or enforcement actions are executed.
