import React, { useEffect, useState } from 'react';
import { Upload, Plus, Search, Eye, Cpu, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../api';
import { ComplaintSummary } from '../types';

export const ComplaintManagementPage: React.FC<{
  onSelectComplaint: (id: number) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ onSelectComplaint, notify }) => {
  const [items, setItems] = useState<ComplaintSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priority, setPriority] = useState('');
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newRef, setNewRef] = useState('');
  const [newText, setNewText] = useState('');
  const [newSuspect, setNewSuspect] = useState('');
  const [newLoss, setNewLoss] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), page_size: '20' });
      if (q) params.set('q', q);
      if (statusFilter) params.set('status_filter', statusFilter);
      if (priority) params.set('priority', priority);
      const res = await apiFetch<{ total: number; items: ComplaintSummary[] }>(`/api/complaints?${params}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, statusFilter, priority]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          complaint_ref: newRef,
          raw_text: newText,
          suspect_details: newSuspect,
          reported_loss_amount: newLoss ? Number(newLoss) : null,
        }),
      });
      notify('success', `Complaint ${newRef} created.`);
      setShowNew(false);
      setNewRef('');
      setNewText('');
      setNewSuspect('');
      setNewLoss('');
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">Complaint Management</h1>
          <p className="text-sm text-[var(--text-muted)]">Search, filter, and inspect authorized cybercrime complaints ({total} total).</p>
        </div>
        <button
          onClick={() => setShowNew(!showNew)}
          className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Complaint
        </button>
      </div>

      {showNew && (
        <form onSubmit={handleCreate} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
          <h2 className="font-semibold font-heading text-base">Register Complaint</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              required
              placeholder="Complaint Reference ID (e.g. CMP-2026-001)"
              value={newRef}
              onChange={(e) => setNewRef(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
            />
            <input
              type="number"
              min="0"
              placeholder="Reported Loss Amount (INR, optional)"
              value={newLoss}
              onChange={(e) => setNewLoss(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Crime Additional Information (English, Tamil, or Tanglish)"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
          />
          <input
            placeholder="Suspect Details (optional: handles, phone, domain)"
            value={newSuspect}
            onChange={(e) => setNewSuspect(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
          />
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#10243A] text-white text-sm font-medium cursor-pointer">
              Save Complaint
            </button>
            <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-3 items-center rounded-xl p-4 border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--text-muted)]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search ID, text, suspect, category..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
        >
          <option value="">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Escalated">Escalated</option>
          <option value="Verified">Verified</option>
          <option value="Dismissed">Dismissed</option>
        </select>
        <select
          value={priority}
          onChange={(e) => { setPriority(e.target.value); setPage(1); }}
          className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
        >
          <option value="">All Priorities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
        <button onClick={load} className="px-3 py-1.5 rounded-lg bg-[#10243A] text-white text-xs font-medium cursor-pointer">
          Apply
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Ref ID</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Language</th>
              <th className="p-3.5">Indicators</th>
              <th className="p-3.5">Linked</th>
              <th className="p-3.5">Priority</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="p-6 text-center text-[var(--text-muted)]">Loading complaints...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={8} className="p-6 text-center text-[var(--text-muted)]">No complaints match your filters.</td></tr>
            ) : (
              items.map((c) => (
                <tr key={c.id} className="border-b border-[var(--border-color)] hover:bg-[#00BFA6]/5">
                  <td className="p-3.5 font-semibold">{c.complaint_ref}</td>
                  <td className="p-3.5">{c.fraud_category}</td>
                  <td className="p-3.5">{c.language_detected}</td>
                  <td className="p-3.5">{c.indicator_count}</td>
                  <td className="p-3.5">{c.linked_complaints}</td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-500/15">{c.review_priority}</span>
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[#00BFA6]/15 text-[#00BFA6]">{c.status}</span>
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => onSelectComplaint(c.id)}
                      className="text-xs font-semibold text-[#00BFA6] flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const ComplaintImportPage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ import_id: number; total_rows: number; added: number; skipped: number } | null>(null);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<any>('/api/complaints/import', { method: 'POST', body: fd });
      setResult(res);
      notify('success', `Imported ${res.added} new complaints (${res.skipped} unchanged skipped).`);
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold font-heading">Complaint Import</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Upload UTF-8 CSV or XLSX files with headers <code>Complaint ID</code> and <code>Crime Additional Information</code> (optional <code>Suspect Details</code>).
        </p>
      </div>
      <form onSubmit={handleImport} className="rounded-xl p-6 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-4">
        <label className="block border-2 border-dashed border-[var(--border-color)] rounded-xl p-8 text-center cursor-pointer hover:border-[#00BFA6]">
          <Upload className="w-8 h-8 mx-auto mb-2 text-[#00BFA6]" />
          <div className="text-sm font-medium">{file ? file.name : 'Choose .csv or .xlsx file (max 3 MB, 2,000 rows)'}</div>
          <input type="file" accept=".csv,.xlsx" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </label>
        <button
          type="submit"
          disabled={!file || uploading}
          className="px-5 py-2.5 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm disabled:opacity-50 cursor-pointer"
        >
          {uploading ? 'Importing & Extracting Indicators...' : 'Upload & Process Batch'}
        </button>
      </form>

      {result && (
        <div className="rounded-xl p-5 border border-[#00BFA6]/40 bg-[#00BFA6]/10 text-sm space-y-1">
          <div className="font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#00BFA6]" /> Batch #{result.import_id} Processed</div>
          <div>Total rows parsed: {result.total_rows} · Added: {result.added} · Unchanged skipped: {result.skipped}</div>
        </div>
      )}
    </div>
  );
};

export const ComplaintDetailPage: React.FC<{
  complaintId: number | null;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ complaintId, notify }) => {
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [decision, setDecision] = useState('Pending');
  const [remarks, setRemarks] = useState('');

  const load = async () => {
    if (!complaintId) return;
    setLoading(true);
    try {
      const d = await apiFetch<any>(`/api/complaints/${complaintId}`);
      setDetail(d);
      setDecision(d.status);
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [complaintId]);

  const runAI = async () => {
    if (!complaintId) return;
    setAnalyzing(true);
    try {
      await apiFetch(`/api/ai/analyze/${complaintId}`, { method: 'POST' });
      notify('success', '9-agent AI analysis completed.');
      load();
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const saveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintId || savingReview) return;
    setSavingReview(true);
    try {
      const result = await apiFetch<{ duplicate?: boolean }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({ complaint_id: complaintId, decision, remarks }),
      });
      notify('success', result.duplicate ? 'Duplicate review prevented; existing review reused.' : 'Officer review recorded.');
      setRemarks('');
      load();
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setSavingReview(false);
    }
  };

  if (!complaintId) return <div className="p-6 text-sm text-[var(--text-muted)]">Select a complaint from Complaint Management to inspect its details.</div>;
  if (loading || !detail) return <div className="p-6 text-sm text-[var(--text-muted)]">Loading complaint intelligence...</div>;

  const latestAI = detail.analyses?.[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">{detail.complaint_ref}</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {detail.fraud_category} · {detail.language_detected} · Priority: <strong>{detail.review_priority}</strong> · Status: <strong>{detail.status}</strong>
          </p>
        </div>
        <button
          onClick={runAI}
          disabled={analyzing}
          className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Cpu className="w-4 h-4" /> {analyzing ? 'Running 9-Agent Pipeline...' : 'Run Agentic AI Analysis'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">Source Complaint Text</h2>
            <p className="text-sm whitespace-pre-wrap">{detail.raw_text}</p>
            {detail.suspect_details && (
              <p className="text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-color)]">
                Suspect Details: {detail.suspect_details}
              </p>
            )}
          </div>

          {latestAI && (
            <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold font-heading">Latest AI Analysis ({latestAI.model_name})</h2>
                <span className="text-xs px-2 py-0.5 rounded bg-slate-500/15">{latestAI.status} · {latestAI.duration_ms} ms</span>
              </div>
              <p className="text-sm">{latestAI.summary}</p>
              {latestAI.error_message && (
                <div className="text-xs text-amber-500 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> {latestAI.error_message}
                </div>
              )}
              <div className="text-xs text-[var(--text-muted)]">
                9-Agent Execution Steps: {latestAI.trace?.map((t: any) => `${t.step}. ${t.agent} (${t.status})`).join(' → ')}
              </div>
            </div>
          )}

          <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)]">
            <h2 className="text-base font-semibold font-heading mb-3">Extracted Indicators ({detail.indicators.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {detail.indicators.map((ind: any, idx: number) => (
                <div key={idx} className="p-3 rounded-lg border border-[var(--border-color)] text-xs space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span>{ind.type}</span>
                    <span className={ind.origin === 'observed' ? 'text-[#00BFA6]' : 'text-amber-500'}>{ind.origin}</span>
                  </div>
                  <div className="break-all">{ind.value}</div>
                  <div className="text-[var(--text-muted)]">{ind.other_complaints} other complaint(s)</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <form onSubmit={saveReview} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
            <h2 className="text-base font-semibold font-heading">Officer Review (Mandatory Verification)</h2>
            <select
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
            >
              <option value="Pending">Pending</option>
              <option value="Verified">Verified</option>
              <option value="Escalated">Escalated</option>
              <option value="Dismissed">Dismissed</option>
            </select>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Record officer verification remarks..."
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
            />
            <button type="submit" disabled={savingReview} className="w-full py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm cursor-pointer disabled:opacity-50">
              {savingReview ? 'Saving...' : 'Save Officer Review'}
            </button>
          </form>

          <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2">
            <h2 className="text-base font-semibold font-heading">Risk Indicators</h2>
            {detail.risk_assessments.map((r: any) => (
              <div key={r.id} className="p-3 rounded-lg border border-[var(--border-color)] text-xs">
                <div className="flex justify-between font-semibold">
                  <span className="uppercase">{r.assessment_type}</span>
                  <span>{r.level} ({r.score}/100)</span>
                </div>
                <div className="text-[var(--text-muted)] mt-1">{r.red_flags.join('; ') || 'No red flags'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
