import React, { useEffect, useState } from 'react';
import { UserPlus, Shield, Database, Save } from 'lucide-react';
import { apiFetch } from '../api';
import { UserProfile } from '../types';

export const AuditLogsPage: React.FC<{ notify: (t: 'success' | 'error' | 'info', m: string) => void }> = ({ notify }) => {
  const [logs, setLogs] = useState<any[]>([]);
  useEffect(() => {
    apiFetch<any[]>('/api/admin/audit-logs').then(setLogs).catch((e) => notify('error', e.message));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold font-heading">Audit Logs</h1>
      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Timestamp</th>
              <th className="p-3.5">User</th>
              <th className="p-3.5">Action</th>
              <th className="p-3.5">Resource</th>
              <th className="p-3.5">IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-[var(--border-color)] text-xs">
                <td className="p-3.5 text-[var(--text-muted)]">{l.created_at}</td>
                <td className="p-3.5 font-semibold">{l.username}</td>
                <td className="p-3.5">{l.action}</td>
                <td className="p-3.5">{l.resource_type}:{l.resource_id}</td>
                <td className="p-3.5">{l.ip_address || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const UserManagementPage: React.FC<{ notify: (t: 'success' | 'error' | 'info', m: string) => void }> = ({ notify }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [roleName, setRoleName] = useState('Cyber Patrolling Officer');

  const load = () => apiFetch<UserProfile[]>('/api/auth/users').then(setUsers).catch((e) => notify('error', e.message));
  useEffect(() => { load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify({ username, full_name: fullName, password, role_name: roleName }),
      });
      notify('success', `User ${username} created.`);
      setUsername(''); setFullName(''); setPassword('');
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  const toggle = async (u: UserProfile) => {
    try {
      await apiFetch(`/api/auth/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      notify('success', `Updated ${u.username} status.`);
      load();
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold font-heading">User Management (RBAC)</h1>
      <form onSubmit={create} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <input required placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <input required placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <input required type="password" minLength={10} placeholder="Password (min 10)" value={password} onChange={(e) => setPassword(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <select value={roleName} onChange={(e) => setRoleName(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] text-sm">
          <option>Administrator</option>
          <option>Cyber Patrolling Officer</option>
          <option>Intelligence Analyst</option>
          <option>Read-only Reviewer</option>
        </select>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer">
          <UserPlus className="w-4 h-4" /> Create User
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border-color)] text-xs uppercase text-[var(--text-muted)]">
            <tr>
              <th className="p-3.5">Username</th>
              <th className="p-3.5">Full Name</th>
              <th className="p-3.5">Role</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[var(--border-color)]">
                <td className="p-3.5 font-semibold">{u.username}</td>
                <td className="p-3.5">{u.full_name}</td>
                <td className="p-3.5">{u.role}</td>
                <td className="p-3.5">{u.is_active ? 'Active' : 'Disabled'}</td>
                <td className="p-3.5">
                  <button onClick={() => toggle(u)} className="text-xs font-semibold text-[#00BFA6] cursor-pointer">
                    {u.is_active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AISettingsPage: React.FC<{ notify: (t: 'success' | 'error' | 'info', m: string) => void }> = ({ notify }) => {
  const [url, setUrl] = useState('http://localhost:11434');
  const [model, setModel] = useState('qwen2.5:1.5b');
  const [timeoutSec, setTimeoutSec] = useState(45);

  useEffect(() => {
    apiFetch<any>('/api/ai/settings').then((s) => {
      setUrl(s.ollama_url);
      setModel(s.ollama_model);
      setTimeoutSec(s.timeout_seconds);
    }).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ai/settings', {
        method: 'PUT',
        body: JSON.stringify({ ollama_url: url, ollama_model: model, timeout_seconds: Number(timeoutSec) }),
      });
      notify('success', 'Local AI settings saved.');
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-bold font-heading">AI Settings (Local Ollama)</h1>
      <form onSubmit={save} className="rounded-xl p-6 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-4">
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Ollama Base URL</label>
          <input value={url} onChange={(e) => setUrl(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Ollama Model</label>
          <input value={model} onChange={(e) => setModel(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        </div>
        <div>
          <label className="block text-xs text-[var(--text-muted)] mb-1">Request Timeout (Seconds)</label>
          <input type="number" min={5} max={300} value={timeoutSec} onChange={(e) => setTimeoutSec(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        </div>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm flex items-center gap-1.5 cursor-pointer">
          <Save className="w-4 h-4" /> Save AI Configuration
        </button>
      </form>
    </div>
  );
};

export const SystemSettingsPage: React.FC<{ notify: (t: 'success' | 'error' | 'info', m: string) => void }> = ({ notify }) => {
  const [check, setCheck] = useState<any>(null);
  const runCheck = () => apiFetch<any>('/api/admin/consistency-check').then(setCheck).catch((e) => notify('error', e.message));
  useEffect(() => { runCheck(); }, []);

  const backup = async () => {
    try {
      const res = await apiFetch<any>('/api/admin/backup', { method: 'POST' });
      notify('success', `Backup created: ${res.backup_file} (${res.complaints_exported} complaints).`);
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold font-heading">System Settings & Maintenance</h1>
      <EmailControlCenter />
<EmailDeliveryStatistics />
      <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-sm flex items-center gap-2"><Database className="w-4 h-4 text-[#00BFA6]" /> Database Consistency</span>
          <button onClick={runCheck} className="text-xs font-semibold text-[#00BFA6] cursor-pointer">Re-check</button>
        </div>
        {check && (
          <div className="text-xs space-y-1 text-[var(--text-muted)]">
            <div>Dialect: <strong>{check.database.dialect}</strong> · Connected: <strong>{String(check.database.connected)}</strong></div>
            <div>Complaints: {check.counts.complaints} · Indicators: {check.counts.indicators} · Evidence: {check.counts.evidence} · Reviews: {check.counts.reviews}</div>
          </div>
        )}
        <button onClick={backup} className="px-4 py-2 rounded-lg bg-[#10243A] text-white text-sm font-medium cursor-pointer">
          Create Local JSON Backup
        </button>
      </div>
    </div>
  );
};

export const UserProfilePage: React.FC<{
  user: UserProfile;
  notify: (t: 'success' | 'error' | 'info', m: string) => void;
}> = ({ user, notify }) => {
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [activity, setActivity] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<any[]>('/api/auth/activity').then(setActivity).catch(() => {});
  }, []);

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: curPw, new_password: newPw }),
      });
      notify('success', 'Password updated.');
      setCurPw(''); setNewPw('');
    } catch (e: any) {
      notify('error', e.message);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold font-heading">User Profile</h1>
      <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-1 text-sm">
        <div className="flex items-center gap-2 font-semibold"><Shield className="w-4 h-4 text-[#00BFA6]" /> {user.full_name} ({user.username})</div>
        <div className="text-xs text-[var(--text-muted)]">Role: {user.role} · Last Login: {user.last_login_at || 'Current session'}</div>
      </div>

      <form onSubmit={changePw} className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-3">
        <h2 className="font-semibold font-heading text-base">Change Password</h2>
        <input required type="password" placeholder="Current Password" value={curPw} onChange={(e) => setCurPw(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <input required type="password" minLength={10} placeholder="New Password (min 10 chars)" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-transparent text-sm" />
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#00BFA6] text-[#081525] font-semibold text-sm cursor-pointer">Update Password</button>
      </form>

      <div className="rounded-xl p-5 border border-[var(--border-color)] bg-[var(--bg-card)] space-y-2">
        <h2 className="font-semibold font-heading text-base">My Recent Activity</h2>
        {activity.slice(0, 15).map((a) => (
          <div key={a.id} className="text-xs border-t border-[var(--border-color)] pt-2 flex justify-between">
            <span><strong>{a.action}</strong> ({a.resource_type} {a.resource_id})</span>
            <span className="text-[var(--text-muted)]">{a.created_at}</span>
          </div>
        ))}
      </div>
    </div>
  );
};


const EmailControlCenter: React.FC = () => {
  const [status, setStatus] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = async () => {
    try {
      const [config, records] = await Promise.all([
        apiFetch<any>('/api/admin/email/status'),
        apiFetch<any[]>('/api/admin/email/history')
      ]);
      setStatus(config);
      setHistory(records);
    } catch (e: any) {
      setMessage(e.message);
    }
  };

  useEffect(() => { void load(); }, []);

  const sendTest = async () => {
    setBusy(true);
    setMessage('');
    try {
      await apiFetch('/api/admin/email/test', {
        method: 'POST'
      });
      setMessage('Test email accepted by SMTP.');
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
      await load();
    }
  };

  return (
    <section className="rounded-xl overflow-hidden border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="bg-[#590014] text-[#FFF8E7] p-5">
        <div className="text-xs tracking-widest text-[#FFD700]">
          K A V A L  A I
        </div>
        <h2 className="text-xl font-bold mt-2">
          Email Control Center
        </h2>
        <p className="text-xs mt-1">
          Secure notification management
        </p>
      </div>

      <div className="p-5 space-y-4">
        {status && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>Provider: {status.provider}</div>
            <div>Port: {status.port}</div>
            <div>
              SMTP: {status.configured ? 'Configured' : 'Not configured'}
            </div>
            <div>
              Scheduled emails: {status.scheduled_emails ? 'Enabled' : 'Disabled'}
            </div>
            <div className="col-span-2 break-all">
              Test recipient: {status.administrator_email || 'Not registered'}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            disabled={busy || !status?.configured || !status?.administrator_email}
            onClick={sendTest}
            className="px-4 py-2 rounded-lg bg-[#A50021] text-white font-semibold disabled:opacity-50">
            {busy ? 'Sending...' : 'Send Test Email'}
          </button>
          <button
            onClick={() => void load()}
            className="px-4 py-2 rounded-lg bg-[#FFD700] text-[#100B0D] font-semibold">
            Refresh Status
          </button>
        </div>

        {message && (
          <p role="status" className="text-sm">{message}</p>
        )}

        
        <div className="rounded-lg border border-[var(--border-color)] p-4 space-y-3">
          <h3 className="font-semibold">Notification Scheduling</h3>

          <p className="text-xs opacity-75">
            Changes take effect after restarting KAVAL AI.
          </p>

          <div className="flex flex-wrap gap-3">
            {[true, false].map((enabled) => (
              <button
                key={String(enabled)}
                disabled={busy}
                className={enabled
                  ? 'rounded-lg bg-[#A50021] px-4 py-2 text-white'
                  : 'rounded-lg border border-[#A50021] px-4 py-2'}
                onClick={async () => {
                  if (!window.confirm(
                    enabled
                      ? 'Enable scheduled emails after restart?'
                      : 'Disable scheduled emails after restart?'
                  )) return;

                  setBusy(true);

                  try {
                    await apiFetch('/api/admin/email/schedule', {
                      method: 'PUT',
                      body: JSON.stringify({ enabled })
                    });

                    setMessage(
                      'Scheduling preference saved. Restart KAVAL AI.'
                    );
                  } catch (e: any) {
                    setMessage(e.message || 'Configuration update failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {enabled ? 'Enable Scheduling' : 'Disable Scheduling'}
              </button>
            ))}
          </div>
        </div>

<h3 className="font-semibold">Recent Email Activity</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-color)]">
                <th className="p-2">Date</th>
                <th className="p-2">Event</th>
                <th className="p-2">User</th>
              </tr>
            </thead>
            <tbody>
              {history.map((row) => (
                <tr key={row.id} className="border-b border-[var(--border-color)]">
                  <td className="p-2">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                  <td className="p-2">
                    {String(row.action).replace(/_/g, ' ')}
                  </td>
                  <td className="p-2">{row.username}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!history.length && (
            <p className="text-sm p-3">No email activity recorded.</p>
          )}
        </div>
      </div>
    </section>
  );
};


function EmailDeliveryStatistics() {
  const [stats, setStats] = useState<any>(null);
  const [notice, setNotice] = useState('');
  const [working, setWorking] = useState(false);

  const refresh = async () => {
    try {
      setStats(await apiFetch('/api/admin/email/statistics'));
      setNotice('');
    } catch (e: any) {
      setNotice(e.message || 'Unable to load statistics.');
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const cleanup = async () => {
    if (!window.confirm(
      'Remove recovery records older than 30 days?'
    )) return;

    setWorking(true);

    try {
      const result = await apiFetch(
        '/api/admin/email/cleanup-recovery',
        { method: 'POST' }
      );

      setNotice(
        'Removed ' + result.expired_tokens_removed +
        ' expired tokens and ' +
        result.old_attempts_removed + ' old attempts.'
      );
    } catch (e: any) {
      setNotice(e.message || 'Cleanup failed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <section className="my-5 rounded-xl border border-[#590014] p-5 space-y-4">
      <h2 className="text-xl font-bold">
        Email Delivery Analytics
      </h2>

      <p className="text-sm opacity-70">
        Last 30 days - SMTP acceptance statistics
      </p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ['Attempted', stats?.attempted],
          ['SMTP Accepted', stats?.accepted_by_smtp],
          ['Failed', stats?.failed],
          ['Acceptance Rate',
            stats?.acceptance_rate == null
              ? '-'
              : stats.acceptance_rate + '%']
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-lg border border-[#590014] p-4"
          >
            <p className="text-sm opacity-75">
              {label}
            </p>
            <p className="text-2xl font-bold text-[#A50021]">
              {value ?? '-'}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          className="rounded-lg bg-[#590014] px-4 py-2 text-[#FFD700]"
          onClick={() => void refresh()}
        >
          Refresh Statistics
        </button>

        <button
          disabled={working}
          className="rounded-lg border border-[#A50021] px-4 py-2"
          onClick={() => void cleanup()}
        >
          Clean Expired Recovery Records
        </button>
      </div>

      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
