import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Plug, History, CheckCircle2, XCircle, BookOpen } from 'lucide-react';
import { settingsService } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatDateTime } from '../lib/formatters';

export default function SettingsPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isAdmin = role === 'admin';
  const canManage = ['admin', 'manager'].includes(role);

  const loadSettings = useCallback(async () => {
    try {
      setError('');
      const resp = await settingsService.getAll();
      setData(resp);
    } catch (err: any) {
      setError(err.message || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleRoleChange = async (profileId: string, newRole: string) => {
    try {
      await settingsService.updateUserRole({ profile_id: profileId, role: newRole });
      showToast(`User role updated to ${newRole}`, 'success');
      loadSettings();
    } catch (err: any) {
      showToast(err.message || 'Failed to update role', 'error');
    }
  };

  const handleToggleIntegration = async (setting: any) => {
    try {
      await settingsService.updateIntegration({
        provider: setting.provider,
        is_enabled: !setting.is_enabled,
        config_json: setting.config_json,
      });
      showToast(`${setting.display_name} preference updated`, 'success');
      loadSettings();
    } catch (err: any) {
      showToast(err.message || 'Failed to update integration', 'error');
    }
  };

  if (loading) return <LoadingState label="Loading ERP configuration & audit trail..." />;
  if (error) return <ErrorState message={error} onRetry={loadSettings} />;

  const env = data?.envStatus || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">ERP Settings, Integrations & Security</h1>
        <p className="text-xs text-slate-400 mt-1">
          Live server environment diagnostics, role-based access control, and audit logs
        </p>
      </div>

      {/* Live Environment Diagnostics */}
      <div className="card-erp p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <Plug className="w-4 h-4 text-cyan-400" /> Server Integration Status (Read-Only Credential Check)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Supabase DB & Auth</span>
              {env.supabaseConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-red-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {env.supabaseConfigured ? 'Connected with Service Role & Realtime' : 'Missing Supabase env vars'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Resend Email API</span>
              {env.resendEmailConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {env.resendEmailConfigured
                ? `Active (${env.resendFromEmail || 'default sender'})`
                : 'Unconfigured — add RESEND_API_KEY & RESEND_FROM_EMAIL in Vercel/Supabase secrets'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Meta WhatsApp Cloud API</span>
              {env.whatsappCloudConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {env.whatsappCloudConfigured
                ? 'Active & ready for WhatsApp alerts'
                : 'Unconfigured — add WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID'}
            </p>
          </div>
        </div>

        {/* Integration Settings Rows */}
        {canManage && (
          <div className="divide-y divide-slate-800 pt-2">
            {(data?.settings || []).map((s: any) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-200">{s.display_name}</p>
                  <p className="text-[11px] text-slate-400 font-mono">{JSON.stringify(s.config_json)}</p>
                </div>
                <button
                  onClick={() => handleToggleIntegration(s)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    s.is_enabled
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-900 text-slate-400 border-slate-700'
                  }`}
                >
                  {s.is_enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* RBAC User Management */}
      {canManage && (
        <div className="card-erp overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-red-400" /> Operator & Member Roles (RBAC)
            </h2>
            {!isAdmin && <span className="text-[11px] text-slate-400">Only Admin can modify roles</span>}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Branch</th>
                  <th className="px-5 py-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(data?.profiles || []).map((p: any) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-semibold text-slate-100">{p.full_name}</td>
                    <td className="px-5 py-3 text-slate-300">{p.email}</td>
                    <td className="px-5 py-3 text-slate-400">{p.branch_name}</td>
                    <td className="px-5 py-3">
                      {isAdmin ? (
                        <select
                          value={p.role}
                          onChange={(e) => handleRoleChange(p.id, e.target.value)}
                          className="input-erp py-1.5 w-36 text-xs"
                        >
                          <option value="admin">admin</option>
                          <option value="manager">manager</option>
                          <option value="staff">staff</option>
                          <option value="member">member</option>
                        </select>
                      ) : (
                        <span className="uppercase font-mono text-cyan-300">{p.role}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Setup Documentation Card */}
      <div className="card-erp p-5 space-y-2">
        <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-cyan-400" /> Repository Deliverables & Migrations
        </h2>
        <p className="text-xs text-slate-400 leading-relaxed">
          Complete PostgreSQL migrations (<code className="text-cyan-300">supabase/migrations/001_initial_schema.sql</code>,{' '}
          <code className="text-cyan-300">002_rls_and_functions.sql</code>), Deno Edge Function (
          <code className="text-cyan-300">supabase/functions/dispatch-notifications/index.ts</code>),{' '}
          <code className="text-cyan-300">.env.example</code>, and architecture docs (<code className="text-cyan-300">docs/ARCHITECTURE.md</code>,{' '}
          <code className="text-cyan-300">docs/SETUP.md</code>) are included in the project codebase.
        </p>
      </div>

      {/* Audit Trail */}
      {canManage && (
        <div className="card-erp overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-100">Immutable ERP Audit Trail</h2>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
            {(data?.auditLogs || []).map((log: any) => (
              <div key={log.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono text-cyan-300">{log.action}</span>{' '}
                  <span className="text-slate-400">on</span>{' '}
                  <span className="text-slate-200">{log.entity_type}#{log.entity_id}</span>
                  <p className="text-[11px] text-slate-500">
                    By {log.actor_email} ({log.actor_role})
                  </p>
                </div>
                <span className="text-[11px] text-slate-500">{formatDateTime(log.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
