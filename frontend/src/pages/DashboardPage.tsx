import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  BadgeCheck,
  BellRing,
  ChevronRight,
  Cpu,
  FilePlus2,
  FileText,
  FolderLock,
  Gauge,
  GitBranch,
  Link2,
  Network,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  Wallet,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { apiFetch } from '../api';
import { useI18n } from '../i18n/I18nContext';
import { useAuth } from '../auth/AuthContext';
import { AIHealth, ComplaintSummary, DashboardStats } from '../types';
import { Badge, PriorityBadge, RefChip, StatusBadge } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';
import { Card, CardHeader, SectionLabel } from '../ui/Card';
import { DataTable, Column } from '../ui/DataTable';
import { EmptyState } from '../ui/States';
import { StatTile } from '../ui/StatTile';
import { dayKey, formatCompactINR, formatDateTime, formatNumber, formatRelative, humanise } from '../utils/format';

/* ---------------------------------------------------------------------------
   Payload shapes used on this screen. The graph and campaign endpoints return
   container objects, so only the counts are read here.
   ------------------------------------------------------------------------ */

interface AlertItem {
  id: number;
  alert_type: string;
  title: string;
  message: string;
  severity: string;
  complaint_id: number | null;
  read: boolean;
  created_at: string | null;
}

interface AnalysisItem {
  id: number;
  complaint_id: number;
  model_name: string;
  language: string;
  summary: string;
  fraud_category: string;
  status: string;
  duration_ms: number | null;
  created_at: string | null;
}

interface HeatmapFeature {
  district: string;
  count: number;
  synthetic?: boolean;
}

interface HeatmapPayload {
  synthetic_demo: boolean;
  precision: string;
  features: HeatmapFeature[];
}

interface GraphPayload {
  nodes?: Record<string, unknown> | unknown[];
  edges?: unknown[];
}

const CHART_COLORS = ['#841039','#ce9323','#008774','#6855a1','#4b728a','#be6236'];

const PRIORITY_RANK: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

const PIPELINE_STAGES = [
  { key: 'understanding', label: 'Complaint Understanding' },
  { key: 'language', label: 'Language Understanding' },
  { key: 'indicators', label: 'Indicator Extraction' },
  { key: 'classification', label: 'Fraud Classification' },
  { key: 'correlation', label: 'Historical Correlation' },
  { key: 'evidence', label: 'Evidence Summarisation' },
  { key: 'risk', label: 'Risk Explanation' },
  { key: 'report', label: 'Report Generation' },
  { key: 'verification', label: 'Output Verification' },
];

/** Shared tooltip so every chart in the application reads the same. */
const ChartTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-sm border border-line bg-surface px-2.5 py-1.5 shadow-raised">
      {label && <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-dim">{label}</p>}
      {payload.map((entry: any) => (
        <p key={entry.dataKey ?? entry.name} className="flex items-center gap-1.5 text-[11.5px] text-ink">
          <span className="size-1.5 rounded-full" style={{ background: entry.color ?? entry.payload?.fill }} aria-hidden />
          <span className="text-secondary">{entry.name}</span>
          <span className="ml-auto font-mono font-medium tabular-nums">{entry.value}</span>
        </p>
      ))}
    </div>
  );
};


import {NAV_GROUPS,isDestinationVisible} from '../layout/nav';
import {Link} from 'react-router-dom';
import {useToast} from '../ui/Toast';

const screens={
 graph:React.lazy(()=>import('./GraphReportsPages').then(m=>({default:m.RelationshipGraphPage}))),
 heatmap:React.lazy(()=>import('./AdvancedPages').then(m=>({default:m.HeatmapPage}))),
 pipeline:React.lazy(()=>import('./IntelligencePages').then(m=>({default:m.AIIntelligencePage}))),
 alerts:React.lazy(()=>import('./AdvancedPages').then(m=>({default:m.AlertsPage})))
};

function KavalTools(){
 const auth=useAuth(), {t}=useI18n(), {notify}=useToast();

 const [tab,setTab]=useState<keyof typeof screens|'tools'|''>('');

 const Panel=tab && tab!=='tools'?screens[tab]:null;

 const tabs=[
  ['tools','dash.quickActions'],
  ['pipeline','nav.aiPipeline'],
  ['heatmap','nav.heatmap'],
  ['graph','nav.graph'],
  ['alerts','nav.alerts']
 ] as const;

 return <section className="rounded-lg border border-line bg-surface p-3 shadow-card">

  <div className="flex flex-wrap gap-2">
   {tabs.map(([key,label])=>
    <button key={key}
     aria-expanded={tab===key}
     className="rounded-sm border border-line px-3 py-2 text-xs font-semibold hover:border-gold aria-expanded:bg-gold aria-expanded:text-page"
     onClick={()=>setTab(tab===key?'':key)}>
     {t(label)}
    </button>
   )}
  </div>

  {tab==='tools' && (
   <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
    {NAV_GROUPS.map(group=>
     <div key={group.id}>
      <h3 className="mb-1 text-xs font-bold text-gold">
       {t(group.labelKey)}
      </h3>

      {group.items.filter(i=>
       i.path!=='/' && isDestinationVisible(i,auth)
      ).map(i=>
       <Link key={i.path}
        to={i.path}
        className="flex items-center gap-2 rounded-sm p-2 text-sm hover:bg-hover">
        <i.icon className="size-4 text-accent"/>
        {t(i.labelKey)}
       </Link>
      )}
     </div>
    )}

    <Link to="/voice" className="text-sm text-accent">
     {t('nav.voice')}
    </Link>
   </div>
  )}

  {Panel && (
   <div className="mt-4 min-w-0 overflow-auto">
    <React.Suspense fallback={<p>{t('state.loadingTitle')}</p>}>
     <Panel notify={notify}/>
    </React.Suspense>
   </div>
  )}

 </section>;
}


function CoverageRadar({rows,tamil}:{rows:ComplaintSummary[];tamil:boolean}){
  const [selected,select]=useState(0);
  const valid=(x?:string|null)=>!!x?.trim() && !/^(unknown|other unknown|unclassified|unspecified|n\/a|none|not specified|-)$/i.test(x.trim());
  const axes:[string,(c:ComplaintSummary)=>boolean,string][]=[
    [tamil?'முடிவு':'Decision', c=>['Verified','Escalated','Dismissed'].includes(c.status),tamil?'சரிபார்ப்பு, மேல்நிலை அல்லது தள்ளுபடி':'Verified, escalated or dismissed'],
    [tamil?'குறிகாட்டி':'Indicators', c=>c.indicator_count>0,tamil?'ஒரு குறிகாட்டியாவது உள்ளது':'At least one recorded indicator'],
    [tamil?'மாவட்டம்':'District', c=>valid(c.district),tamil?'மாவட்டம் பதிவானது':'District recorded'],
    [tamil?'வகை':'Category', c=>valid(c.fraud_category),tamil?'வகை பதிவானது':'Fraud category recorded'],
    [tamil?'முன்னுரிமை':'Priority', c=>Object.hasOwnProperty.call(PRIORITY_RANK,c.review_priority),tamil?'முன்னுரிமை பதிவானது':'Critical, high, medium or low priority assigned']
  ];
  const counts=axes.map(([,test])=>rows.filter(test).length);
  const point=(i:number,r:number)=>{const a=i*Math.PI*2/5;return [110+Math.sin(a)*r,110-Math.cos(a)*r]};
  const poly=(v:number[])=>v.map((n,i)=>point(i,n).join(',')).join(' ');
  const radii=counts.map(n=>84*n/rows.length);
  return <>
    <small>{tamil?'காட்டப்படும் புகார்கள்':'Loaded complaints'} · {rows.length} · 0–100%</small>
    <div className="kw-radar">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        {[1,2,3,4,5].map(n=><polygon key={n} points={poly(Array(5).fill(n*16.8))} stroke="var(--line-strong)" fill="none"/>)}
        {axes.map(([name],i)=><line key={name} x1="110" y1="110" x2={point(i,84)[0]} y2={point(i,84)[1]} stroke="var(--line-strong)"/>)}
        <polygon points={poly(radii)} fill="#d9a637" fillOpacity=".24" stroke="var(--kw-bar)" strokeWidth="2.5" strokeLinejoin="round"/>
        {radii.map((r,i)=><g key={i}>
         <circle cx={point(i,r)[0]} cy={point(i,r)[1]} r={selected===i?6:4} fill={selected===i?'#efb837':'var(--kw-bar)'} stroke="var(--surface-card)" strokeWidth="1.5"/>
         <text x={point(i,101)[0]} y={point(i,101)[1]+4} textAnchor="middle" fill="var(--text-secondary)" fontSize="13">{i+1}</text>
        </g>)}
      </svg>
      <div>{axes.map(([name],i)=><button key={name} aria-pressed={selected===i} onClick={()=>select(i)}>
        <span>{i+1}. {name}</span><b>{Math.round(counts[i]*100/rows.length)}%</b>
      </button>)}</div>
    </div>
    <p className="kw-detail" aria-live="polite"><b>{counts[selected]} / {rows.length}</b> · {axes[selected][2]}</p>
    <small>{tamil?'தரவு விவரம் மட்டும் · தணிக்கை மதிப்பெண் அல்ல':'Record coverage only · No compliance rating'}</small>
  </>;
}

export const DashboardPage: React.FC = () => {
  const { t, intlLocale, locale } = useI18n();
  const { isAdmin, canWrite } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState(false);
  const [recent, setRecent] = useState(true);
  const [days, setDays] = useState(7);
  const [listUnavailable,setListUnavailable] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [complaints, setComplaints] = useState<ComplaintSummary[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisItem[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapPayload | null>(null);
  const [campaignCount, setCampaignCount] = useState<number | null>(null);
  const [graphCounts, setGraphCounts] = useState<{ nodes: number; edges: number } | null>(null);
  const [aiHealth, setAiHealth] = useState<AIHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setError('');
    const [statsRes, listRes, alertsRes, analysesRes, heatRes, campaignRes, graphRes, healthRes] = await Promise.allSettled([
      apiFetch<DashboardStats>('/api/complaints/stats'),
      apiFetch<{ items: ComplaintSummary[] }>('/api/complaints?page=1&page_size=200'),
      apiFetch<{ items: AlertItem[] }>('/api/advanced/alerts'),
      apiFetch<AnalysisItem[]>('/api/ai/analyses'),
      apiFetch<HeatmapPayload>('/api/advanced/heatmap/tamil-nadu'),
      apiFetch<{ matches: unknown[] }>('/api/advanced/campaigns'),
      apiFetch<GraphPayload>('/api/graph'),
      apiFetch<AIHealth>('/api/ai/health'),
    ]);

    if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    else setError(statsRes.reason instanceof Error ? statsRes.reason.message : 'Unable to load dashboard metrics');

    setListUnavailable(listRes.status !== 'fulfilled');
    if (listRes.status === 'fulfilled') setComplaints(listRes.value.items ?? []);
    if (alertsRes.status === 'fulfilled') setAlerts(alertsRes.value.items ?? []);
    if (analysesRes.status === 'fulfilled') setAnalyses(analysesRes.value ?? []);
    if (heatRes.status === 'fulfilled') setHeatmap(heatRes.value);
    if (campaignRes.status === 'fulfilled') setCampaignCount((campaignRes.value.matches ?? []).length);
    if (graphRes.status === 'fulfilled') {
      const payload = graphRes.value;
      const nodes = Array.isArray(payload.nodes) ? payload.nodes.length : Object.keys(payload.nodes ?? {}).length;
      setGraphCounts({ nodes, edges: (payload.edges ?? []).length });
    }
    if (healthRes.status === 'fulfilled') setAiHealth(healthRes.value);

    setUpdatedAt(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // Alerts are polled rather than pushed: the backend exposes no WebSocket route.
    const timer = window.setInterval(load, 45_000);
    return () => window.clearInterval(timer);
  }, [load]);

  /* ---------------- derived figures (all from fetched records) ------------- */

  const totalLoss = useMemo(
    () => complaints.reduce((sum, item) => sum + (item.reported_loss_amount ?? 0), 0),
    [complaints],
  );

  const ta = locale === 'ta';
  const trend = useMemo(() => {
    const today = new Date();
    const localKey = (d:Date) => dayKey(new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString());
    return Array.from({length:days},(_,i)=>{
      const d=new Date(today);
      d.setDate(d.getDate()-days+1+i);
      const key=localKey(d);
      const batch=complaints.filter(c=>c.created_at && Number.isFinite(Date.parse(c.created_at)) && localKey(new Date(c.created_at))===key);
      return {day:d.toLocaleDateString(intlLocale,days===7?{weekday:'short'}:{day:'numeric',month:'short'}),
        count:batch.length, verified:batch.filter(c=>c.status==='Verified').length,
        pending:batch.filter(c=>/pending/i.test(c.status)).length,
        high:batch.filter(c=>['Critical','High'].includes(c.review_priority)).length};
    });
  },[complaints,days,intlLocale]);
  function spark(k:'count'|'verified'|'pending'|'high',color:string){
    const v=trend.map(r=>r[k]);
    if(listUnavailable||!Math.max(...v))return null;
    const points=v.map((y,i)=>(i*84/(v.length-1))+','+(28-24*y/Math.max(...v))).join(' ');
    return <svg className="kw-spark" viewBox="0 0 84 32" aria-hidden="true">
      <polygon points={'0,32 '+points+' 84,32'} fill={color} opacity=".08"/>
      <polyline points={points} stroke={color} strokeWidth="2.3" strokeLinejoin="round" fill="none"/>
    </svg>;
  }
  const categoryMix = useMemo(() => {
    const rows = (stats?.by_category ?? []).filter((row) => row.count > 0);
    return rows.sort((a, b) => b.count - a.count).slice(0, 6);
  }, [stats]);

  const distribution = categories ? categoryMix : [...(stats?.by_priority??[])].sort((a,b)=>(PRIORITY_RANK[a.name]??9)-(PRIORITY_RANK[b.name]??9));
  const total = stats?.total_complaints ?? 0;
  const priorityRows = useMemo(
    () =>
      [...complaints]
        .sort((a, b) => {
          const rank = recent ? 0 : (PRIORITY_RANK[a.review_priority] ?? 9) - (PRIORITY_RANK[b.review_priority] ?? 9);
          if (rank !== 0) return rank;
          return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
        })
        .slice(0, 6),
    [complaints,recent],
  );

  const districtRows = useMemo(
    () => [...(heatmap?.features ?? [])].sort((a, b) => b.count - a.count).slice(0, 6),
    [heatmap],
  );

  const lastAnalysis = analyses[0] ?? null;
  const unreadAlerts = alerts.filter((alert) => !alert.read).length;
  const isEmpty = !loading && stats !== null && stats.total_complaints === 0;

  const priorityColumns: Column<ComplaintSummary>[] = [
    {
      key: 'ref',
      header: t('common.reference'),
      render: (row) => <RefChip>{row.complaint_ref}</RefChip>,
      width: '7.5rem',
    },
    {
      key: 'title',
      header: t('common.title'),
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-[12.5px] font-medium text-ink">{row.title}</p>
          <p className="truncate text-[10.5px] text-dim">{row.fraud_category || t('common.noData')}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      header: t('common.priority'),
      width: '6rem',
      render: (row) => <PriorityBadge priority={row.review_priority} label={t(`priority.${row.review_priority?.toLowerCase()}` as never) || row.review_priority} />,
    },
    {
      key: 'status',
      header: t('common.status'),
      width: '6rem',
      hideBelow: 'md',
      render: (row) => <StatusBadge status={row.status} label={humanise(row.status)} />,
    },
    {
      key: 'loss',
      header: t('dash.losses'),
      align: 'right',
      width: '6.5rem',
      hideBelow: 'lg',
      render: (row) => (
        <span className="font-mono text-[11.5px] tabular-nums text-secondary">
          {row.reported_loss_amount ? formatCompactINR(row.reported_loss_amount, intlLocale) : '—'}
        </span>
      ),
    },
    {
      key: 'created',
      header: t('common.created'),
      align: 'right',
      width: '5.5rem',
      hideBelow: 'xl',
      render: (row) => <span className="font-mono text-[10.5px] text-dim">{formatRelative(row.created_at, intlLocale)}</span>,
    },
  ];

  return (
    <div className="kw-dashboard space-y-3.5">
      {/* ---------------- Header ---------------- */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-[19px] font-semibold leading-tight text-ink">{t('dash.title')}</h1>
            <Badge tone={aiHealth?.status === 'online' ? 'success' : 'warning'} dot>
              {aiHealth?.status === 'online' ? aiHealth.configured_model : t('shell.aiOffline')}
            </Badge>
          </div>
          <p className="mt-1 max-w-3xl text-[12px] leading-relaxed text-secondary">{t('dash.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          {updatedAt && (
            <span className="hidden font-mono text-[10px] uppercase tracking-wider text-dim sm:block">
              {t('dash.updated')} {formatDateTime(updatedAt.toISOString(), intlLocale)}
            </span>
          )}
          <IconButton label={t('dash.refresh')} onClick={load} variant="secondary">
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          </IconButton>
          <Button variant="secondary" size="md" onClick={() => navigate('/alerts')} leftIcon={<BellRing className="size-3.5" />}>
            {t('nav.alerts')}
            {unreadAlerts > 0 && <Badge tone="danger" className="ml-1">{unreadAlerts}</Badge>}
          </Button>
          {canWrite && <Button onClick={()=>navigate('/complaints/new')} variant="primary" leftIcon={<FilePlus2 className="size-4"/>}>{t('nav.complaintNew')}</Button>}
          <Button variant="secondary" size="md" onClick={() => navigate('/copilot')} leftIcon={<Cpu className="size-3.5" />}>
            {t('nav.aiCopilot')}
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-sm border border-danger-line bg-danger-wash px-3 py-2 text-[12px] text-danger-text">
          {error}
        </div>
      )}

      <KavalTools />
      {/* ---------------- Empty register ---------------- */}
      {isEmpty ? (
        <Card className="py-4">
          <EmptyState
            icon={<FileText className="size-5" />}
            title={t('dash.emptyTitle')}
            body={t('dash.emptyBody')}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {canWrite && (
                  <>
                    <Button variant="primary" onClick={() => navigate('/complaints/import')} leftIcon={<Upload className="size-3.5" />}>
                      {t('dash.emptyCta')}
                    </Button>
                    <Button variant="secondary" onClick={() => navigate('/complaints/new')} leftIcon={<FilePlus2 className="size-3.5" />}>
                      {t('dash.emptyCtaSecondary')}
                    </Button>
                  </>
                )}
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <section className="kw-stats" aria-label={t('dash.title')}>
           <StatTile
              label={t('dash.totalComplaints')}
              value={loading ? '—' : formatNumber(stats?.total_complaints, intlLocale)}
              icon={spark('count','#941440')}
              loading={loading}
              onClick={() => navigate('/complaints')}
              footnote={t('dash.viewRegister')}
              className="min-w-0"
            />
           <StatTile
              label={t('dash.pendingReview')}
              value={loading ? '—' : formatNumber(stats?.pending_review, intlLocale)}
              tone="gold"
              icon={spark('pending','#c6921f')}
              loading={loading}
              onClick={() => navigate('/review')}
              footnote={t('nav.reviewQueue')}
              className="min-w-0"
            />
           <StatTile
              label={t('dash.highPriority')}
              value={loading ? '—' : formatNumber(stats?.high_critical_priority, intlLocale)}
              tone="danger"
              icon={spark('high','#de3844')}
              loading={loading}
              onClick={() => navigate('/complaints?priority=High')}
              footnote={t('metric.escalated') + ': ' + formatNumber(stats?.escalated, intlLocale)}
              className="min-w-0"
            />
           <StatTile label={t('metric.verified')} value={formatNumber(stats?.verified,intlLocale)} loading={loading} icon={spark('verified','#008b74')} footnote={t('dash.viewRegister')} onClick={()=>navigate('/complaints')}/>
          </section>
          <div className="kw-charts">
            <Card className="min-w-0">
              <div className="kw-head"><h2>{ta?'புகார் வரவு':'Complaint trends'}</h2>
                <select value={days} aria-label={ta?'காலம்':'Date range'} onChange={e=>setDays(Number(e.target.value))}>
                  {[7,14].map(d=><option key={d} value={d}>{ta?'கடந்த '+d+' நாட்கள்':'Last '+d+' days'}</option>)}
                </select>
              </div>
              <div className="kw-legend"><span>{ta?'பெறப்பட்டவை':'Received'}</span><span>{t('metric.verified')}</span></div>
              <div style={{height:192}}>
              {listUnavailable || !complaints.length ? <p>{t('common.noData')}</p> :
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} barGap={3} margin={{top:8,right:4,bottom:0,left:0}}>
                  <CartesianGrid vertical={false} stroke="var(--line)"/>
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:'var(--text-secondary)',fontSize:11}} minTickGap={8}/>
                  <YAxis width={34} allowDecimals={false} axisLine={false} tickLine={false} tick={{fill:'var(--text-secondary)',fontSize:11}}/>
                  <Tooltip content={<ChartTooltip/>} cursor={{fill:'var(--surface-hover)'}}/>
                  <Bar name={ta?'பெறப்பட்டவை':'Received'} dataKey="count" maxBarSize={26} radius={[7,7,0,0]} fill="var(--kw-bar)" isAnimationActive={false}/>
                  <Bar name={t('metric.verified')} dataKey="verified" maxBarSize={26} radius={[7,7,0,0]} fill="#d69f33" isAnimationActive={false}/>
                </BarChart>
              </ResponsiveContainer>}
              </div>
              <small>{ta?'அதிகபட்சம் 200 புகார்கள் · பெறப்பட்ட தேதியின்படி தற்போதைய நிலை':'Up to 200 records · current status grouped by date received'}</small>
            </Card>
            <Card className="min-w-0">
              <div className="kw-head"><h2>{categories?t('dash.categoryMix'):ta?'முன்னுரிமை விவரம்':'Priority distribution'}</h2>
                <button className="kw-switch" onClick={()=>setCategories(!categories)}><GitBranch size={14}/>{categories?t('common.priority'):ta?'வகை':'Category'}</button>
              </div>
              <small>{formatNumber(total,intlLocale)} {t('nav.complaints')}{categories?(ta?' · முதல் 6':' · Top 6'):''}</small>
              {!distribution.length && <p>{t('common.noData')}</p>}
              <div className="kw-bars">{distribution.map((row,i)=>{
                const pct=total?row.count*100/total:0;
                const color=categories?CHART_COLORS[i]:({Critical:'#9a1537',High:'#db3547',Medium:'#d69f27',Low:'#00977d'} as Record<string,string>)[row.name]||'#65718b';
                return <div key={row.name}>
                  <div className="kw-row"><b>{!categories && row.name in PRIORITY_RANK?t(('priority.'+row.name.toLowerCase()) as never):row.name}</b><strong>{formatNumber(row.count,intlLocale)}</strong><span>{pct.toFixed(1)}%</span></div>
                  <div className="kw-track"><div style={{background:color,width:Math.min(100,pct)+'%'}}/></div>
                </div>;
              })}</div>
            </Card>
          </div>

          <div className="kw-charts">
                      <Card className="min-w-0" flush>
              <div className="p-3.5 pb-1">
                <CardHeader
                  title={recent?(ta?'சமீபத்திய புகார்கள்':'Recent complaints'):t('dash.priorityTable')}
                  meta={`${priorityRows.length} / ${formatNumber(stats?.total_complaints, intlLocale)}`}
                  icon={<ShieldAlert className="size-3.5" />}
                  actions={<> <button className="kw-switch" onClick={()=>setRecent(!recent)}>{recent?t('common.priority'):(ta?'சமீபத்தியவை':'Recent')}</button>
                    <Button variant="quiet" size="sm" onClick={() => navigate('/complaints')} rightIcon={<ChevronRight className="size-3" />}>
                      {t('common.all')}
                    </Button></>
                  }
                />
              </div>
              <DataTable
                columns={priorityColumns}
                rows={priorityRows}
                rowKey={(row) => row.id}
                loading={loading}
                density="compact"
                onRowClick={(row) => navigate(`/complaints/${row.id}`)}
                empty={<EmptyState compact title={t('common.noData')} body={t('state.emptyBody')} />}
              />
            </Card>


            <Card className="min-w-0 kw-coverage">
              <h2>{ta?'விசாரணைத் தரவு நிலை':'Investigation coverage'}</h2>
              {listUnavailable || !complaints.length ? <p>{t('common.noData')}</p> :
              <CoverageRadar rows={complaints} tamil={ta}/>}
            </Card>
          </div>
          {/* ---------------- Pipeline / activity / actions ---------------- */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
            <Card className="lg:col-span-5" flush>
              <div className="p-3.5 pb-2.5">
                <CardHeader
                  title={t('dash.agentMonitor')}
                  meta={lastAnalysis ? `${lastAnalysis.model_name} · ${formatDateTime(lastAnalysis.created_at, intlLocale)}` : locale === 'ta' ? 'இயக்கம் பதிவு இல்லை' : 'No run recorded'}
                  icon={<Cpu className="size-3.5" />}
                  actions={
                    <IconButton label={t('nav.aiPipeline')} size="sm" onClick={() => navigate('/pipeline')}>
                      <ChevronRight className="size-3.5" />
                    </IconButton>
                  }
                />
              </div>

              <ol className="px-3.5 pb-3">
                {PIPELINE_STAGES.map((stage, index) => (
                  <li key={stage.key} className="flex items-center gap-2.5 py-1">
                    <span className="grid size-4 shrink-0 place-items-center rounded-full border border-line bg-inset font-mono text-[8.5px] text-dim">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-secondary">{stage.label}</span>
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        lastAnalysis?.status === 'Completed' ? 'bg-success' : lastAnalysis ? 'bg-warning' : 'bg-[var(--line-strong)]',
                      )}
                      aria-hidden
                    />
                  </li>
                ))}
              </ol>

              <div className="border-t border-line bg-elevated px-3.5 py-2 text-[10.5px] leading-snug text-dim">
                {lastAnalysis
                  ? `${lastAnalysis.status} · ${lastAnalysis.duration_ms ? `${lastAnalysis.duration_ms} ms` : '—'} · ${humanise(lastAnalysis.fraud_category) || t('common.noData')}`
                  : locale === 'ta'
                    ? 'புகார் பகுப்பாய்வு செய்யப்பட்டதும் நிலை இங்கு தெரியும்.'
                    : 'Stage status appears once a complaint has been analysed.'}
              </div>
            </Card>

            <Card className="lg:col-span-4" flush>
              <div className="p-3.5 pb-1">
                <CardHeader
                  title={t('dash.recentActivity')}
                  meta={`${unreadAlerts} ${locale === 'ta' ? 'புதியது' : 'new'}`}
                  icon={<BellRing className="size-3.5" />}
                  actions={
                    <IconButton label={t('shell.viewAllAlerts')} size="sm" onClick={() => navigate('/alerts')}>
                      <ChevronRight className="size-3.5" />
                    </IconButton>
                  }
                />
              </div>

              {alerts.length === 0 ? (
                <EmptyState compact title={t('shell.noNotifications')} body={t('state.emptyBody')} icon={<BellRing className="size-4" />} />
              ) : (
                <ul className="divide-y divide-[var(--line)] pb-1">
                  {alerts.slice(0, 5).map((alert) => (
                    <li key={alert.id}>
                      <button
                        type="button"
                        onClick={() => (alert.complaint_id ? navigate(`/complaints/${alert.complaint_id}`) : navigate('/alerts'))}
                        className="flex w-full items-start gap-2 px-3.5 py-2 text-left transition-colors hover:bg-hover cursor-pointer"
                      >
                        <span
                          className={cn(
                            'mt-1.5 size-1.5 shrink-0 rounded-full',
                            alert.read ? 'bg-[var(--line-strong)]' : 'bg-accent',
                          )}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11.5px] font-medium text-ink">{alert.title}</span>
                          <span className="mt-0.5 line-clamp-1 block text-[10.5px] text-secondary">{alert.message}</span>
                          <span className="mt-0.5 block font-mono text-[9.5px] text-dim">{formatRelative(alert.created_at, intlLocale)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader title={t('dash.quickActions')} as="h3" />
              <div className="space-y-1.5">
                {[
                  { label: t('nav.semanticSearch'), icon: Search, to: '/search', show: true },
                  { label: t('nav.evidence'), icon: FolderLock, to: '/evidence', show: true },
                  { label: t('nav.indicators'), icon: Link2, to: '/indicators', show: true },
                  { label: t('nav.batchImport'), icon: Upload, to: '/complaints/import', show: canWrite },
                  { label: t('nav.auditLogs'), icon: BadgeCheck, to: '/audit', show: isAdmin },
                ]
                  .filter((action) => action.show)
                  .map((action) => {
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.to}
                        type="button"
                        onClick={() => navigate(action.to)}
                        className="group flex w-full items-center gap-2 rounded-sm border border-transparent px-2 py-1.5 text-left text-[12px] text-secondary transition-colors hover:border-line hover:bg-hover hover:text-ink cursor-pointer"
                      >
                        <Icon className="size-3.5 shrink-0 text-dim group-hover:text-accent" aria-hidden />
                        <span className="truncate">{action.label}</span>
                        <ChevronRight className="ml-auto size-3 shrink-0 text-dim opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                      </button>
                    );
                  })}
              </div>

              <div className="mt-3 rounded-sm border border-line bg-inset p-2.5">
                <SectionLabel>{t('dash.districtSpread')}</SectionLabel>
                <div className="mt-2 flex items-end justify-between gap-1">
                  <div>
                    <p className="font-display text-[18px] font-semibold leading-none text-ink tabular-nums">
                      {graphCounts ? formatNumber(graphCounts.nodes, intlLocale) : '—'}
                    </p>
                    <p className="mt-1 text-[10px] text-dim">{locale === 'ta' ? 'பிணைய முனைகள்' : 'Network nodes'}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-[18px] font-semibold leading-none text-ink tabular-nums">
                      {graphCounts ? formatNumber(graphCounts.edges, intlLocale) : '—'}
                    </p>
                    <p className="mt-1 text-[10px] text-dim">{locale === 'ta' ? 'இணைப்புகள்' : 'Links'}</p>
                  </div>
                </div>
                <Button variant="quiet" size="sm" fullWidth className="mt-2 justify-start px-1" onClick={() => navigate('/graph')} rightIcon={<ChevronRight className="size-3" />}>
                  {t('nav.graph')}
                </Button>
              </div>
            </Card>
          </div>

          {/* ---------------- Priority register + districts ---------------- */}
          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
            <div className="kw-more xl:col-span-7"><StatTile
              label={t('dash.aiAnalysed')}
              value={loading ? '—' : formatNumber(analyses.length, intlLocale)}
              tone="accent"
              icon={<Cpu className="size-3.5" />}
              loading={loading}
              onClick={() => navigate('/pipeline')}
              footnote={locale === 'ta' ? 'சமீபத்திய 100 இயக்கங்கள்' : 'Latest 100 runs'}
              className="rounded-none border-0 shadow-none border-b border-line xl:border-b-0"
            />
<StatTile
              label={t('dash.campaigns')}
              value={loading ? '—' : campaignCount === null ? '—' : formatNumber(campaignCount, intlLocale)}
              tone="gold"
              icon={<Network className="size-3.5" />}
              loading={loading}
              onClick={() => navigate('/campaigns')}
              footnote={t('nav.campaigns')}
              className="rounded-none border-0 shadow-none border-b border-line sm:border-b-0 xl:border-b-0"
            />
<StatTile
              label={t('dash.losses')}
              value={loading ? '—' : formatCompactINR(totalLoss, intlLocale)}
              tone="danger"
              icon={<Wallet className="size-3.5" />}
              loading={loading}
              footnote={locale === 'ta' ? 'புகாரளிக்கப்பட்டது, சமீபத்திய 200' : 'Reported, latest 200 records'}
              className="rounded-none border-0 shadow-none"
            /></div>
            <Card className="xl:col-span-5" flush>
              <div className="p-3.5 pb-2">
                <CardHeader
                  title={t('dash.districtSpread')}
                  meta={heatmap?.precision}
                  icon={<Gauge className="size-3.5" />}
                  actions={
                    heatmap?.synthetic_demo ? (
                      <Badge tone="warning" title={locale === 'ta' ? 'உண்மையான மாவட்டத் தரவு இல்லை' : 'No district data present'}>
                        {locale === 'ta' ? 'செயற்கை' : 'Synthetic'}
                      </Badge>
                    ) : (
                      <Badge tone="success">{locale === 'ta' ? 'உண்மையானது' : 'Observed'}</Badge>
                    )
                  }
                />
              </div>

              {districtRows.length === 0 ? (
                <EmptyState compact title={t('common.noData')} body={t('state.emptyBody')} />
              ) : (
                <ul className="space-y-2 px-3.5 pb-3.5">
                  {districtRows.map((row) => {
                    const max = Math.max(...districtRows.map((item) => item.count), 1);
                    return (
                      <li key={row.district}>
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-[11.5px] text-secondary">{row.district}</span>
                          <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-ink">{row.count}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-inset)]">
                          <div
                            className="h-full rounded-full bg-accent transition-[width] duration-300"
                            style={{ width: `${Math.max(2, (row.count / max) * 100)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="border-t border-line px-3.5 py-2">
                <Button variant="quiet" size="sm" onClick={() => navigate('/heatmap')} rightIcon={<ChevronRight className="size-3" />}>
                  {t('nav.heatmap')}
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
