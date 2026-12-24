import React, { useEffect, useState } from 'react';
import '@xyflow/react/dist/style.css';
import { ReactFlow, Background, Controls, MiniMap, useNodesState, Node, Edge } from '@xyflow/react';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { apiFetch, downloadAuthorizedFile } from '../api';
import { ComplaintSummary } from '../types';

export const RelationshipGraphPage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [q, setQ] = useState('');
  const [origin, setOrigin] = useState('');
  const [rawGraph, setRawGraph] = useState<any>(null);

  const load = async () => {
    try {
      const data = await apiFetch<any>(`/api/graph?q=${encodeURIComponent(q)}&origin=${encodeURIComponent(origin)}`);
      setRawGraph(data);
      setSummary(data.summary);

      const rfNodes: Node[] = data.nodes.map((n: any, idx: number) => {
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        const bg =
          n.kind === 'complaint'
            ? '#10243A'
            : n.kind === 'evidence'
            ? '#334155'
            : n.is_repeated
            ? '#00BFA6'
            : '#1E3A5F';
        return {
          id: n.id,
          position: { x: col * 240 + 40, y: row * 120 + 40 },
          data: {
            label: `${n.kind === 'indicator' ? `[${n.indicator_type}] ` : ''}${n.label}${n.connected_count > 1 ? ` (${n.connected_count})` : ''}`,
          },
          style: {
            background: bg,
            color: n.is_repeated ? '#081525' : '#FFFFFF',
            border: '1px solid #00BFA6',
            borderRadius: '10px',
            fontSize: '11px',
            padding: '8px 10px',
            fontWeight: 600,
          },
        };
      });

      const rfEdges: Edge[] = data.edges.map((e: any) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.label,
        animated: e.animated,
        style: {
          stroke: e.relationship === 'ai_inferred' ? '#F59E0B' : '#00BFA6',
          strokeDasharray: e.relationship === 'ai_inferred' ? '5 5' : undefined,
        },
      }));

      setNodes(rfNodes);
      setEdges(rfEdges);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, [origin]);

  const exportGraph = () => {
    if (!rawGraph) return;
    const blob = new Blob([JSON.stringify(rawGraph, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kaval-relationship-graph.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">Intelligence Relationship Graph</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Solid Teal edges = Observed relationships · Dashed Amber edges = AI-Inferred relationships.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Filter graph..."
            className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"
          />
          <select value={origin} onChange={(e) => setOrigin(e.target.value)} className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
            <option value="">All Relationships</option>
            <option value="observed">Observed Only</option>
            <option value="ai_inferred">AI-Inferred Only</option>
          </select>
          <button onClick={load} className="px-3 py-1.5 rounded-lg bg-[#10243A] text-white text-xs font-medium cursor-pointer">
            Refresh
          </button>
          <button onClick={exportGraph} className="px-3 py-1.5 rounded-lg border border-[var(--border-color)] text-xs font-medium flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
        </div>
      </div>

      {summary && (
        <div className="text-xs text-[var(--text-muted)]">
          Nodes: <strong>{summary.total_nodes}</strong> · Edges: <strong>{summary.total_edges}</strong> · Repeated Indicators: <strong>{summary.repeated_indicators}</strong>
        </div>
      )}

      <div className="h-[540px] rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-hidden">
        <ReactFlow onNodesChange={onNodesChange} nodes={nodes} edges={edges} fitView>
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>
    </div>
  );
};

const REPORT_TYPES = [
  { id: 'individual_complaint', label: 'Individual Complaint Report' },
  { id: 'ai_analysis', label: 'AI Analysis Report' },
  { id: 'evidence_inventory', label: 'Evidence Inventory Report' },
  { id: 'risk_assessment', label: 'Risk Assessment Report' },
  { id: 'daily_intelligence', label: 'Daily Intelligence Summary' },
  { id: 'weekly_statistical', label: 'Weekly Statistical Report' },
  { id: 'officer_review', label: 'Officer Review Report' },
  { id: 'audit_history', label: 'Audit History Export' },
  { id: 'draft_notice', label: 'Draft Notice (Requires Authorized Review)' },
];

export const ReportsPage: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [reportType, setReportType] = useState('individual_complaint');
  const [format, setFormat] = useState('pdf');
  const [complaintId, setComplaintId] = useState('');

  const load = async () => {
    try {
      const [r, c] = await Promise.all([
        apiFetch<any[]>('/api/reports'),
        apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page_size=100'),
      ]);
      setReports(r);
      setComplaints(c.items);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          report_type: reportType,
          format,
          complaint_id: complaintId ? Number(complaintId) : null,
        }),
      });
      notify('success', `Generated ${res.report_uid} (${res.format.toUpperCase()}).`);
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold font-heading">Reports & Document Generation</h1>
          <p className="text-sm text-[var(--text-muted)]">Generate traceable PDF, CSV, and Excel intelligence reports with AI attribution and review status.</p>
        </div>
        <button onClick={() => window.print()} className="no-print px-3 py-1.5 rounded-lg border border-[var(--border-color)] text-xs font-medium flex items-center gap-1.5 cursor-pointer">
          <Printer className="w-3.5 h-3.5" /> Print View
        </button>
      </div>

      <form onSubmit={generate} className="no-print rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Report Type</label>
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
            {REPORT_TYPES.map((rt) => <option key={rt.id} value={rt.id}>{rt.label}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Scope (Optional Complaint)</label>
          <select value={complaintId} onChange={(e) => setComplaintId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
            <option value="">All Authorized Records</option>
            {complaints.map((c) => <option key={c.id} value={c.id}>{c.complaint_ref}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Export Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
            <option value="pdf">PDF Document</option>
            <option value="csv">CSV Spreadsheet</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="json">Structured JSON</option>
          </select>
        </div>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm cursor-pointer">
          Generate Report
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Report ID</th>
              <th className="p-3.5">Title</th>
              <th className="p-3.5">Format</th>
              <th className="p-3.5">Generated At</th>
              <th className="p-3.5">Download</th>
            </tr>
          </thead>
          <tbody>
            {reports.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">No reports generated yet.</td></tr>
            ) : (
              reports.map((r) => (
                <tr key={r.id} className="border-b border-[var(--border-color)]">
                  <td className="p-3.5 font-mono text-xs font-semibold">{r.report_uid}</td>
                  <td className="p-3.5">{r.title}</td>
                  <td className="p-3.5 uppercase text-xs font-semibold">{r.format}</td>
                  <td className="p-3.5 text-xs text-[var(--text-muted)]">{r.created_at}</td>
                  <td className="p-3.5">
                    <button
                      onClick={() => downloadAuthorizedFile(`/api/reports/${r.id}/download`, `${r.report_uid}.${r.format}`)}
                      className="text-xs font-semibold text-[#00BFA6] flex items-center gap-1 cursor-pointer"
                    >
                      {r.format === 'xlsx' || r.format === 'csv' ? <FileSpreadsheet className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                      Download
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
