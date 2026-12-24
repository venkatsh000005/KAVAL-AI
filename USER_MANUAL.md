# KAVAL AI — User Manual

1. **First-Run Setup:** Open `http://127.0.0.1:8765`, create the initial Administrator account, and sign in.
2. **Importing Complaints:** Navigate to **Import Batch** to upload UTF-8 CSV or `.xlsx` files with `Complaint ID`, `Crime Additional Information`, and optional `Suspect Details`.
3. **Inspecting & Analyzing:** Open **Complaints**, click **Inspect** on any record, and click **Run Agentic AI Analysis** to run the 9-agent local Ollama pipeline.
4. **Evidence Vault:** Upload screenshots, PDFs, or text logs under **Evidence Vault**. Use **Verify** to confirm SHA-256 integrity and **Custody** to inspect access logs.
5. **Risk & Relationship Graph:** Review Payment, Website, and Priority scores under **Risk Assessment** (confirm or mark false positives) and explore shared indicators in **Relationship Graph**.
6. **Officer Review & Reports:** Submit final verification decisions under **Complaint Details** or **Review Queue**, then generate PDF/CSV/Excel reports under **Reports**.
