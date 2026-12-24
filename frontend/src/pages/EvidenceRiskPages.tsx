import React, { useEffect, useState } from 'react';
import { FileCheck2, Download, ShieldCheck, CheckCircle, XCircle, Upload } from 'lucide-react';
import { apiFetch, downloadAuthorizedFile } from '../api';
import { ComplaintSummary } from '../types';

export const EvidenceManagementPage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [items, setItems] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [complaintId, setComplaintId] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [custody, setCustody] = useState<{ ref: string; logs: any[] } | null>(null);

  const load = async () => {
    try {
      const [ev, comp] = await Promise.all([
        apiFetch<any[]>('/api/evidence'),
        apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page_size=100'),
      ]);
      setItems(ev);
      setComplaints(comp.items);
      if (!complaintId && comp.items.length) setComplaintId(String(comp.items[0].id));
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !complaintId) return;
    try {
      const fd = new FormData();
      fd.append('complaint_id', complaintId);
      fd.append('notes', notes);
      fd.append('file', file);
      await apiFetch('/api/evidence/upload', { method: 'POST', body: fd });
      notify('success', 'Evidence stored with SHA-256 hash & custody log.');
      setFile(null);
      setNotes('');
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  const verify = async (id: number) => {
    try {
      const res = await apiFetch<any>(`/api/evidence/${id}/verify`);
      notify(res.valid ? 'success' : 'error', `${res.reference_number}: ${res.valid ? 'SHA-256 Verified' : res.sha256}`);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  const viewCustody = async (id: number, ref: string) => {
    try {
      const logs = await apiFetch<any[]>(`/api/evidence/${id}/custody`);
      setCustody({ ref, logs });
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading">Digital Evidence Management</h1>
        <p className="text-sm text-[var(--text-muted)]">Authorized evidence repository with SHA-256 integrity verification, OCR extraction, and chain-of-custody logs.</p>
      </div>

      <form onSubmit={upload} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Complaint</label>
          <select value={complaintId} onChange={(e) => setComplaintId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
            {complaints.map((c) => <option key={c.id} value={c.id}>{c.complaint_ref}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Evidence File</label>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-xs" />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Source / capture notes" className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        </div>
        <button type="submit" disabled={!file || !complaintId} className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
          <Upload className="w-4 h-4" /> Store Evidence
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Ref #</th>
              <th className="p-3.5">Filename</th>
              <th className="p-3.5">SHA-256</th>
              <th className="p-3.5">OCR Excerpt</th>
              <th className="p-3.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">No evidence items uploaded.</td></tr>
            ) : (
              items.map((ev) => (
                <tr key={ev.id} className="border-b border-[var(--border-color)]">
                  <td className="p-3.5 font-semibold">{ev.reference_number}</td>
                  <td className="p-3.5">{ev.filename}</td>
                  <td className="p-3.5 font-mono text-xs">{ev.sha256_hash.slice(0, 16)}...</td>
                  <td className="p-3.5 max-w-xs truncate text-xs text-[var(--text-muted)]">{ev.ocr_text || '—'}</td>
                  <td className="p-3.5 flex gap-2">
                    <button onClick={() => verify(ev.id)} className="text-xs text-[#00BFA6] font-semibold flex items-center gap-1 cursor-pointer">
                      <FileCheck2 className="w-3.5 h-3.5" /> Verify
                    </button>
                    <button onClick={() => viewCustody(ev.id, ev.reference_number)} className="text-xs font-medium cursor-pointer">
                      Custody
                    </button>
                    <button onClick={() => downloadAuthorizedFile(`/api/evidence/${ev.id}/download`, ev.filename)} className="text-xs font-medium flex items-center gap-1 cursor-pointer">
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {custody && (
        <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold font-heading text-sm">Chain of Custody — {custody.ref}</h2>
            <button onClick={() => setCustody(null)} className="text-xs text-[var(--text-muted)] cursor-pointer">Close</button>
          </div>
          {custody.logs.map((l) => (
            <div key={l.id} className="text-xs border-t border-[var(--border-color)] pt-2">
              <strong>{l.action}</strong> · {l.created_at} — {l.details}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RiskAssessmentPage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [risks, setRisks] = useState<any[]>([]);
  const [filterType, setFilterType] = useState('');

  const load = async () => {
    try {
      const data = await apiFetch<any[]>(`/api/risk?assessment_type=${filterType}`);
      setRisks(data);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, [filterType]);

  const confirm = async (id: number, fp: boolean) => {
    try {
      await apiFetch(`/api/risk/${id}/confirm`, {
        method: 'PATCH',
        body: JSON.stringify({ officer_confirmed: true, false_positive: fp }),
      });
      notify('success', fp ? 'Marked as false positive.' : 'Risk assessment confirmed by officer.');
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">Risk Assessment</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Independent Payment, Website, and Review Priority indicators. Scores represent review indicators only, never proof of criminal activity.
          </p>
        </div>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
          <option value="">All Assessment Types</option>
          <option value="payment">Payment Risk</option>
          <option value="website">Website Risk</option>
          <option value="priority">Review Priority</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {risks.length === 0 ? (
          <div className="col-span-2 p-8 text-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-muted)]">
            No risk assessments available. Import or evaluate complaints first.
          </div>
        ) : (
          risks.map((r) => (
            <div key={r.id} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">{r.complaint_ref} · <span className="uppercase text-[#00BFA6]">{r.assessment_type}</span></span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-500/15">{r.level} ({r.score}/100)</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">{r.explanation}</p>
              <div className="text-xs"><strong>Red Flags ({r.applicable_criteria_count}):</strong> {r.red_flags.join('; ') || 'None'}</div>
              <div className="text-xs text-[var(--text-muted)]"><strong>Missing Info:</strong> {r.missing_info.join('; ') || 'None'}</div>
              <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-color)]">
                {r.officer_confirmed ? (
                  <span className="text-xs font-semibold flex items-center gap-1 text-[#00BFA6]">
                    <ShieldCheck className="w-4 h-4" /> {r.false_positive ? 'Officer Marked False Positive' : 'Officer Confirmed'}
                  </span>
                ) : (
                  <>
                    <button onClick={() => confirm(r.id, false)} className="px-3 py-1 rounded bg-[#00BFA6] text-[#081525] text-xs font-semibold flex items-center gap-1 cursor-pointer">
                      <CheckCircle className="w-3.5 h-3.5" /> Confirm
                    </button>
                    <button onClick={() => confirm(r.id, true)} className="px-3 py-1 rounded border border-[var(--border-color)] text-xs flex items-center gap-1 cursor-pointer">
                      <XCircle className="w-3.5 h-3.5" /> False Positive
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const ReviewQueuePage: React.FC<{
  onSelectComplaint: (id: number) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ onSelectComplaint, notify }) => {
  const [reviews, setReviews] = useState<any[]>([]);
  const [pending, setPending] = useState<ComplaintSummary[]>([]);

  const load = async () => {
    try {
      const [rev, comp] = await Promise.all([
        apiFetch<any[]>('/api/reviews'),
        apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?status_filter=Pending&page_size=50'),
      ]);
      setReviews(rev);
      setPending(comp.items);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading">Officer Review Queue</h1>
        <p className="text-sm text-[var(--text-muted)]">Pending complaints requiring mandatory human verification and recent review history.</p>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Pending Complaint</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Priority</th>
              <th className="p-3.5">Linked Cases</th>
              <th className="p-3.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {pending.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">No pending complaints in queue.</td></tr>
            ) : (
              pending.map((c) => (
                <tr key={c.id} className="border-b border-[var(--border-color)]">
                  <td className="p-3.5 font-semibold">{c.complaint_ref}</td>
                  <td className="p-3.5">{c.fraud_category}</td>
                  <td className="p-3.5">{c.review_priority}</td>
                  <td className="p-3.5">{c.linked_complaints}</td>
                  <td className="p-3.5">
                    <button onClick={() => onSelectComplaint(c.id)} className="text-xs font-semibold text-[#00BFA6] cursor-pointer">
                      Review Complaint →
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2">
        <h2 className="font-semibold font-heading text-base">Recent Officer Decisions ({reviews.length})</h2>
        {reviews.slice(0, 15).map((r) => (
          <div key={r.id} className="text-xs border-t border-[var(--border-color)] pt-2 flex justify-between">
            <span><strong>{r.complaint_ref}</strong> → {r.decision} ({r.reviewer}): {r.remarks || 'No remarks'}</span>
            <span className="text-[var(--text-muted)]">{r.created_at}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
