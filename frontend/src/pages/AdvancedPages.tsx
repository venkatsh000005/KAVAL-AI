import { AlertPreferences } from '../AlertPreferences';
import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { apiFetch, getToken } from '../api';
import { ComplaintSummary } from '../types';

type Notify = (type: 'success' | 'error' | 'info', msg: string) => void;

const loadComplaints = async (): Promise<ComplaintSummary[]> => {
  const data = await apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page_size=100');
  return data.items;
};

const ComplaintSelect: React.FC<{ value: string; onChange: (value: string) => void; complaints: ComplaintSummary[] }> =
  ({ value, onChange, complaints }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
      <option value="">Select complaint</option>
      {complaints.map((complaint) => (
        <option key={complaint.id} value={complaint.id}>{complaint.complaint_ref}</option>
      ))}
    </select>
  );

export const CopilotPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [complaintId, setComplaintId] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<any>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => { loadComplaints().then(setComplaints).catch((e) => notify('error', e.message)); }, []);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintId) return;
    setRunning(true);
    try {
      setAnswer(await apiFetch('/api/advanced/copilot', { method: 'POST', body: JSON.stringify({ complaint_id: Number(complaintId), question }) }));
    } catch (e: any) { notify('error', e.message); } finally { setRunning(false); }
  };

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold font-heading">AI Investigation Copilot</h1><p className="text-sm text-[var(--text-muted)]">Grounded local-Ollama assistance with source references. Human review required.</p></div>
      <form onSubmit={ask} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
        <ComplaintSelect value={complaintId} onChange={setComplaintId} complaints={complaints} />
        <textarea value={question} onChange={(e) => setQuestion(e.target.value)} minLength={3} maxLength={2000} placeholder="Ask about the authorized complaint and attached evidence..." className="w-full min-h-24 px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <button disabled={running || !complaintId} className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm disabled:opacity-50">Ask Copilot</button>
      </form>
      {answer && <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3"><div className="text-sm whitespace-pre-wrap">{answer.answer}</div><div className="text-xs text-[var(--text-muted)]">Confidence: {answer.confidence} · Sources: {answer.sources.map((s: any) => s.reference).join(', ')}</div></div>}
    </div>
  );
};

export const OCRScannerPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [evidenceId, setEvidenceId] = useState('');
  const [evidence, setEvidence] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  useEffect(() => { apiFetch<any[]>('/api/evidence').then(setEvidence).catch((e) => notify('error', e.message)); }, []);
  const scan = async () => {
    if (!evidenceId) return;
    try { setResult(await apiFetch(`/api/advanced/ocr/${evidenceId}/scan`, { method: 'POST' })); } catch (e: any) { notify('error', e.message); }
  };
  const verify = async () => {
    if (!result) return;
    try {
      await apiFetch(`/api/advanced/ocr/${result.id}/verify`, { method: 'POST', body: JSON.stringify({ verified: true, officer_notes: 'Officer verified extracted evidence' }) });
      setResult({ ...result, officer_verified: true });
      notify('success', 'OCR extraction verified.');
    } catch (e: any) { notify('error', e.message); }
  };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Intelligent OCR Evidence Scanner</h1><p className="text-sm text-[var(--text-muted)]">Extract text locally. All extracted indicators require officer verification.</p></div><div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] flex gap-3"><select value={evidenceId} onChange={(e) => setEvidenceId(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"><option value="">Select evidence</option>{evidence.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference_number}</option>)}</select><button onClick={scan} className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] text-sm font-semibold">Scan Evidence</button></div>{result && <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3"><div className="text-xs text-[var(--text-muted)]">OCR confidence: {result.confidence ?? 0}% · Pages: {result.page_count ?? 1} · Officer verification required</div><pre className="text-xs whitespace-pre-wrap max-h-64 overflow-auto">{result.extracted_text}</pre><pre className="text-xs whitespace-pre-wrap">{JSON.stringify(result.indicators, null, 2)}</pre><button onClick={verify} disabled={result.officer_verified} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm disabled:opacity-50">{result.officer_verified ? 'Verified' : 'Officer Verify Extraction'}</button></div>}</div>;
};

export const CampaignsPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [matches, setMatches] = useState<any[]>([]);
  useEffect(() => { apiFetch<{ matches: any[] }>('/api/advanced/campaigns').then((d) => setMatches(d.matches)).catch((e) => notify('error', e.message)); }, []);
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Fraud Campaign Detection</h1><p className="text-sm text-[var(--text-muted)]">Explainable network matches. Observed and inferred relationships remain separate.</p></div><div className="grid gap-3">{matches.length ? matches.map((m, i) => <div key={i} className="rounded-xl p-4 border border-[var(--border-color)] bg-[var(--bg-card)]"><div className="font-semibold text-sm">Score {m.match_score} · {m.confidence} · {m.relationship}</div><div className="text-xs text-[var(--text-muted)] mt-1">Cases: {m.complaint_ids.join(', ')}</div><div className="text-xs mt-2">{m.explanation}</div></div>) : <div className="rounded-xl p-6 border border-[var(--border-color)] text-sm text-[var(--text-muted)]">No campaign matches found.</div>}</div></div>;
};

export const SemanticSearchPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [mode, setMode] = useState('');
  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const d = await apiFetch<{ results: any[]; mode: string }>('/api/advanced/semantic-search', { method: 'POST', body: JSON.stringify({ query, limit: 10 }) }); setResults(d.results); setMode(d.mode); } catch (e: any) { notify('error', e.message); }
  };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Semantic Case Search</h1><p className="text-sm text-[var(--text-muted)]">Authorized local search with Ollama embeddings and a labeled fallback when unavailable.</p></div><form onSubmit={search} className="flex gap-3"><input value={query} onChange={(e) => setQuery(e.target.value)} minLength={2} className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm" placeholder="Search complaint meaning..." /><button className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] text-sm font-semibold">Search</button></form>{mode && <div className="text-xs text-[var(--text-muted)]">Search mode: {mode === 'semantic_nomic_embed_text' ? 'Semantic — nomic-embed-text' : 'Local keyword fallback'}</div>}<div className="rounded-xl border border-[var(--border-color)] overflow-hidden">{results.map((r) => <div key={r.complaint_id} className="p-4 border-b border-[var(--border-color)] text-sm"><strong>{r.complaint_ref}</strong> · score {r.score} · {r.status}</div>)}</div></div>;
};

export const TimelinePage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [complaintId, setComplaintId] = useState('');
  const [events, setEvents] = useState<any[]>([]);
  useEffect(() => { loadComplaints().then(setComplaints).catch((e) => notify('error', e.message)); }, []);
  const load = async () => { if (!complaintId) return; try { const d = await apiFetch<{ events: any[] }>(`/api/advanced/timeline/${complaintId}`); setEvents(d.events); } catch (e: any) { notify('error', e.message); } };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Investigation Timeline</h1><p className="text-sm text-[var(--text-muted)]">Chronological complaint, evidence, AI and officer events.</p></div><div className="flex gap-3"><ComplaintSelect value={complaintId} onChange={setComplaintId} complaints={complaints} /><button onClick={load} className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] text-sm font-semibold">Load Timeline</button>{complaintId && <button onClick={() => download(`/api/advanced/timeline/${complaintId}?format=csv`, `timeline_${complaintId}.csv`)} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">Export CSV</button>}</div><div className="rounded-xl border border-[var(--border-color)]">{events.map((ev, i) => <div key={i} className="p-4 border-b border-[var(--border-color)] text-sm"><div className="font-semibold">{ev.title}</div><div className="text-xs text-[var(--text-muted)]">{ev.created_at} · {ev.event_type}</div></div>)}</div></div>;
};

const download = (path: string, name: string) => {
  const token = getToken();
  fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => r.blob()).then((blob) => {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  });
};

export const PhishingPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<any>(null);
  const analyze = async (e: React.FormEvent) => { e.preventDefault(); try { setResult(await apiFetch('/api/advanced/phishing/analyze', { method: 'POST', body: JSON.stringify({ url }) })); } catch (e: any) { notify('error', e.message); } };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Phishing Intelligence</h1><p className="text-sm text-[var(--text-muted)]">Safe local URL analysis. Suspicious URLs are never visited or shared externally.</p></div><form onSubmit={analyze} className="flex gap-3"><input value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm" placeholder="https://example.test" /><button className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] text-sm font-semibold">Analyze Safely</button></form>{result && <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"><div className="font-semibold">{result.level} risk · score {result.score}</div><div className="mt-2 text-[var(--text-muted)]">{result.risk_indicators?.join('; ') || 'No indicators identified'}</div><div className="mt-2 text-xs">Visited: No · Confidential data transmitted: No</div></div>}</div>;
};

export const HeatmapPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [data, setData] = useState<any>(null);
  useEffect(() => { apiFetch('/api/advanced/heatmap/tamil-nadu').then(setData).catch((e) => notify('error', e.message)); }, []);
  const districts: Record<string, [number, number]> = { Chennai: [13.08,80.27], Coimbatore:[11.0,76.96], Madurai:[9.93,78.12], Trichy:[10.79,78.70], Salem:[11.66,78.14], Tirunelveli:[8.71,77.76], Vellore:[12.92,79.13], Thanjavur:[10.79,79.13] };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Tamil Nadu Cybercrime Heatmap</h1><p className="text-sm text-amber-600">Synthetic demonstration data · District-level aggregation only · No victim locations.</p></div>{data ? <div className="h-[540px] rounded-xl overflow-hidden border border-[var(--border-color)]"><MapContainer center={[11.1,78.7]} zoom={7} style={{ height:'100%', width:'100%' }}><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />{data.features.map((f: any) => districts[f.district] ? <CircleMarker key={f.district} center={districts[f.district]} radius={8 + f.count} pathOptions={{ color:'#00BFA6', fillColor:'#00BFA6', fillOpacity:.7 }}><Popup>{f.district}: {f.count} synthetic cases</Popup></CircleMarker> : null)}</MapContainer></div> : <div className="text-sm text-[var(--text-muted)]">Loading heatmap...</div>}</div>;
};

export const AlertsPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [live, setLive] = useState('Connecting...');
  const [alerts, setAlerts] = useState<any[]>([]);
  const load = () => apiFetch<{ items:any[] }>('/api/advanced/alerts').then((d) => setAlerts(d.items)).catch((e) => notify('error', e.message));
  useEffect(() => {
    load();
    const token = getToken();
    if (!token) return;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let attempts = 0;
    const connect = () => {
      const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${protocol}://${location.hostname.endsWith('.vercel.app') ? 'engines-examination-evaluation-marsh.trycloudflare.com' : location.host}/api/advanced/ws/alerts?token=${encodeURIComponent(token)}`);
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'connected' && message.authenticated) { attempts=0; setLive('Live'); }
          if (message.type === 'alert') window.dispatchEvent(new Event('kaval-refresh-alerts'));
          
        } catch {}
        load();
      };
      socket.onclose = () => {
        setLive('Reconnecting - automatic refresh enabled');
        if (reconnectTimer) window.clearTimeout(reconnectTimer);
        attempts = Math.min(attempts + 1, 6);
        reconnectTimer = window.setTimeout(connect, Math.min(30000, 1000 * (2 ** attempts)));
      };
      socket.onerror = () => setLive('Connection interrupted - automatic refresh enabled');
    };
    connect();
    return () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if(socket){socket.onclose=null;socket.onerror=null;socket.onmessage=null;socket.close();}
    };
  }, []);
  useEffect(() => {
    const syncAlerts = (event: Event) => {
      const items = (event as CustomEvent).detail;

      if (Array.isArray(items)) {
        setAlerts(items);
      }
    };

    window.addEventListener('kaval-alert-data', syncAlerts);

    return () => {
      window.removeEventListener('kaval-alert-data', syncAlerts);
    };
  }, []);

  const markRead = async (id:number) => { try { await apiFetch(`/api/advanced/alerts/${id}/read`, { method:'POST' }); load(); } catch(e:any){notify('error',e.message);} };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Real-Time Intelligence Alerts</h1><p className="text-sm text-[var(--text-muted)]">Connection: <span role="status">{live}</span></p></div><AlertPreferences /><div className="grid gap-3">{alerts.length ? alerts.map((a) => <div key={a.id} className="rounded-xl p-4 border border-[var(--border-color)] bg-[var(--bg-card)] flex justify-between gap-3"><div><div className="font-semibold text-sm">{a.title}</div><div className="text-xs text-[var(--text-muted)]">{a.message}</div></div><button onClick={() => markRead(a.id)} disabled={a.read} className="text-xs disabled:opacity-50">{a.read?'Read':'Mark read'}</button></div>) : <div className="rounded-xl p-6 border border-[var(--border-color)] text-sm text-[var(--text-muted)]">No alerts yet.</div>}</div></div>;
};

export const ReportVerificationPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  const [code, setCode] = useState('');
  useEffect(() => { apiFetch<any[]>('/api/reports').then(setReports).catch((e) => notify('error', e.message)); }, []);
  const create = async (id:number) => { try { setResult(await apiFetch(`/api/advanced/reports/${id}/verification`, { method:'POST' })); notify('success','Report verification created.'); } catch(e:any){notify('error',e.message);} };
  const verify = async (e:React.FormEvent) => { e.preventDefault(); try { setResult(await apiFetch(`/api/advanced/verify/${code}`)); } catch(e:any){notify('error',e.message);} };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Smart Report Verification</h1><p className="text-sm text-[var(--text-muted)]">SHA-256 integrity and QR verification without confidential report data.</p></div><div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="p-3 text-left">Report</th><th className="p-3 text-left">Action</th></tr></thead><tbody>{reports.map((r) => <tr key={r.id}><td className="p-3">{r.report_uid}</td><td className="p-3"><button onClick={() => create(r.id)} className="text-xs text-[#00BFA6]">Create verification</button></td></tr>)}</tbody></table></div><form onSubmit={verify} className="flex gap-3"><input value={code} onChange={(e)=>setCode(e.target.value)} placeholder="KV-..." className="flex-1 px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm" /><button className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">Verify Code</button></form>{result && <pre className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] text-xs whitespace-pre-wrap">{JSON.stringify(result,null,2)}</pre>}</div>;
};

export const VoiceAssistantPage: React.FC<{ notify: Notify }> = ({ notify }) => {
  const [language, setLanguage] = useState('en-IN');
  const [spoken, setSpoken] = useState('');
  const [speechRate, setSpeechRate] = useState(1);
  const [searchResults, setSearchResults] = useState<ComplaintSummary[]>([]);
  // KAVAL_VOICE_STOP_FIX
  const recognitionRef = React.useRef<any>(null);
  const [recording, setRecording] = useState(false);
  const stopRecording = () => {
    const r = recognitionRef.current;
    recognitionRef.current = null;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { r.abort(); } catch { try { r.stop(); } catch {} } }
    setRecording(false);
  };
  useEffect(() => () => {
    const r = recognitionRef.current;
    recognitionRef.current = null;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { r.abort(); } catch {} }
    window.speechSynthesis?.cancel();
  }, []);
  const start = () => {
    if (recognitionRef.current) return;
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) { notify('error','Browser speech recognition is unavailable.'); return; }
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = language;
    recognition.onresult = async (event:any) => {
      const transcript = event.results[0][0].transcript;
      setSpoken(transcript);
      const normalized = transcript.toLowerCase();
      if (normalized.startsWith('search ') || normalized.includes('complaint') && normalized.includes('search')) {
        const query = transcript.replace(/^(search|complaint search)\s*/i, '').trim();
        try {
          const data = await apiFetch<{ items: ComplaintSummary[] }>(`/api/complaints?q=${encodeURIComponent(query)}&page_size=10`);
          setSearchResults(data.items);
        } catch (e: any) {
          notify('error', e.message);
        }
      }
      if (normalized.includes('stop speaking')) speechSynthesis.cancel();
    };
    const finish = () => { if (recognitionRef.current === recognition) { recognitionRef.current = null; setRecording(false); } };
    recognition.onend = finish;
    recognition.onerror = () => { finish(); notify('error','Speech recognition failed.'); };
    try { recognition.start(); setRecording(true); } catch { finish(); notify('error','Unable to start recording.'); }
  };
  const read = (text:string) => {
    if (!('speechSynthesis' in window)) { notify('error','Browser speech synthesis is unavailable.'); return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = speechRate;
    speechSynthesis.speak(utterance);
  };
  const stop = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };
  return <div className="space-y-6"><div><h1 className="text-2xl font-bold font-heading">Multilingual Voice Assistant</h1><p className="text-sm text-[var(--text-muted)]">English, Tamil and Tanglish browser speech support. Sensitive actions require explicit confirmation.</p></div><div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3"><div className="flex flex-wrap gap-3"><select value={language} onChange={(e)=>setLanguage(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm"><option value="en-IN">English</option><option value="ta-IN">Tamil</option><option value="en-IN">Tanglish</option></select><label className="text-xs flex items-center gap-2">Speed<select value={speechRate} onChange={(e)=>setSpeechRate(Number(e.target.value))} className="px-2 py-1 rounded border border-[var(--border-color)] bg-[var(--bg-card)]"><option value="0.75">Slow</option><option value="1">Normal</option><option value="1.25">Fast</option></select></label></div><button disabled={recording} onClick={start} className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] text-sm font-semibold">Start Voice Input</button><button type="button" onClick={stopRecording} disabled={!recording} className="ml-2 px-4 py-2 rounded-lg border border-line disabled:opacity-50">Stop Recording</button><div className="text-sm">Recognized: {spoken || 'None'}</div><div className="flex gap-2"><button onClick={()=>read(spoken || 'No investigation summary has been selected.')} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">Read Text Aloud</button><button onClick={stop} className="px-4 py-2 rounded-lg border border-[var(--border-color)] text-sm">Stop Speaking</button></div>{searchResults.length > 0 && <div className="text-xs space-y-1">{searchResults.map((result)=><div key={result.id}>{result.complaint_ref} · {result.status}</div>)}</div>}</div></div>;
};
