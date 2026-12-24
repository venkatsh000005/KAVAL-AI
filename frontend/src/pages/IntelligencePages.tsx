import React, { useEffect, useState } from 'react';
import { Cpu, ShieldBan, CreditCard, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api';
import { AIHealth, ComplaintSummary } from '../types';

export const AIIntelligencePage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [health, setHealth] = useState<AIHealth | null>(null);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [running, setRunning] = useState(false);

  const load = async () => {
    try {
      const [h, a, c] = await Promise.all([
        apiFetch<AIHealth>('/api/ai/health'),
        apiFetch<any[]>('/api/ai/analyses'),
        apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page_size=100'),
      ]);
      setHealth(h);
      setAnalyses(a);
      setComplaints(c.items);
      if (!selectedId && c.items.length) setSelectedId(String(c.items[0].id));
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runAnalysis = async (background: boolean) => {
    if (!selectedId) return;
    setRunning(true);
    try {
      await apiFetch(`/api/ai/analyze/${selectedId}?background=${background}`, { method: 'POST' });
      notify('success', background ? 'AI analysis queued in background.' : '9-agent analysis completed.');
      load();
    } catch (e: any) {
      notify('error', e.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">AI Intelligence (9-Agent Pipeline)</h1>
          <p className="text-sm text-[var(--text-muted)]">Local Ollama inference with structured JSON output, offline fallback, and human review checkpoints.</p>
        </div>
        <button onClick={load} className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] text-xs flex items-center gap-1.5 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
        </button>
      </div>

      <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Cpu className={`w-6 h-6 ${health?.status === 'online' ? 'text-[#00BFA6]' : 'text-amber-500'}`} />
          <div>
            <div className="font-semibold text-sm">
              Ollama Status: <span className={health?.status === 'online' ? 'text-[#00BFA6]' : 'text-amber-500'}>{health?.status?.toUpperCase()}</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Endpoint: {health?.url} · Model: {health?.configured_model} · Available: {health?.model_available ? 'Yes' : 'No'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
          >
            {complaints.map((c) => (
              <option key={c.id} value={c.id}>{c.complaint_ref}</option>
            ))}
          </select>
          <button
            onClick={() => runAnalysis(false)}
            disabled={!selectedId || running}
            className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm disabled:opacity-50 cursor-pointer"
          >
            {running ? 'Running...' : 'Run 9-Agent Analysis'}
          </button>
          <button
            onClick={() => runAnalysis(true)}
            disabled={!selectedId || running}
            className="px-3 py-2 rounded-lg border border-[var(--border-color)] text-sm cursor-pointer disabled:opacity-50"
          >
            Run in Background
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Complaint ID</th>
              <th className="p-3.5">Language</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Duration</th>
              <th className="p-3.5">Summary</th>
            </tr>
          </thead>
          <tbody>
            {analyses.length === 0 ? (
              <tr><td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">No AI analyses recorded yet.</td></tr>
            ) : (
              analyses.map((a) => (
                <tr key={a.id} className="border-b border-[var(--border-color)]">
                  <td className="p-3.5 font-semibold">#{a.complaint_id}</td>
                  <td className="p-3.5">{a.language}</td>
                  <td className="p-3.5">{a.fraud_category}</td>
                  <td className="p-3.5"><span className="px-2 py-0.5 rounded bg-slate-500/15 text-xs">{a.status}</span></td>
                  <td className="p-3.5">{a.duration_ms} ms</td>
                  <td className="p-3.5 max-w-md truncate">{a.summary}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const IndicatorsPage: React.FC<{
  paymentOnly?: boolean;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ paymentOnly = false, notify }) => {
  const [items, setItems] = useState<any[]>([]);
  const [blacklist, setBlacklist] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [bType, setBType] = useState('Domain');
  const [bVal, setBVal] = useState('');

  const load = async () => {
    try {
      const [inds, bl] = await Promise.all([
        apiFetch<any[]>(`/api/indicators?payment_only=${paymentOnly}&q=${encodeURIComponent(q)}`),
        apiFetch<any[]>('/api/indicators/blacklist'),
      ]);
      setItems(inds);
      setBlacklist(bl);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, [paymentOnly]);

  const addBlacklist = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/indicators/blacklist', {
        method: 'POST',
        body: JSON.stringify({ indicator_type: bType, value: bVal, source_name: 'Authorized Officer Entry' }),
      });
      notify('success', `Added ${bVal} to authorized blacklist.`);
      setBVal('');
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-heading flex items-center gap-2">
          {paymentOnly && <CreditCard className="w-6 h-6 text-[#00BFA6]" />}
          {paymentOnly ? 'Payment Intelligence' : 'Digital Indicators & Blacklist'}
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {paymentOnly
            ? 'UPI IDs, payment links, bank IFSC/UTR refs, QR codes, gateways, crypto addresses, and gift card references.'
            : 'Observed and AI-inferred indicators with cross-complaint frequency and authorized blacklist matching.'}
        </p>
      </div>

      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && load()}
          placeholder="Search indicator value..."
          className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
        />
        <button onClick={load} className="px-4 py-2 rounded-lg bg-[#10243A] text-white text-sm font-medium cursor-pointer">
          Search
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Type</th>
              <th className="p-3.5">Value</th>
              <th className="p-3.5">Source</th>
              <th className="p-3.5">Connected Complaints</th>
              <th className="p-3.5">Blacklist</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">No indicators found.</td></tr>
            ) : (
              items.map((ind) => (
                <tr key={ind.id} className="border-b border-[var(--border-color)]">
                  <td className="p-3.5 font-medium">{ind.type}</td>
                  <td className="p-3.5 break-all">{ind.value}</td>
                  <td className="p-3.5 text-xs">{ind.source}</td>
                  <td className="p-3.5 font-semibold">{ind.complaint_count}</td>
                  <td className="p-3.5">
                    {ind.is_blacklisted ? (
                      <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-500 text-xs font-semibold">Blacklisted</span>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">None</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!paymentOnly && (
        <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-4">
          <h2 className="text-base font-semibold font-heading flex items-center gap-2">
            <ShieldBan className="w-4 h-4 text-[#00BFA6]" /> Authorized Domain / Indicator Blacklist ({blacklist.length})
          </h2>
          <form onSubmit={addBlacklist} className="flex flex-wrap gap-2">
            <select value={bType} onChange={(e) => setBType(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
              <option>Domain</option>
              <option>UPI ID</option>
              <option>Phone</option>
              <option>Email</option>
              <option>Crypto Address</option>
            </select>
            <input
              required
              value={bVal}
              onChange={(e) => setBVal(e.target.value)}
              placeholder="Indicator value to add to authorized watchlist"
              className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm cursor-pointer">
              Add Record
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
