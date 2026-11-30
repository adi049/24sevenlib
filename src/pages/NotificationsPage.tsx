import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, Send, AlertTriangle, CheckCheck, Mail, MessageSquare } from 'lucide-react';
import { memberService, notificationService, settingsService } from '../services/api';
import { notificationSchema } from '../lib/validators';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useRealtimeTable } from '../hooks/useRealtimeTable';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatDateTime, getStatusBadgeClass } from '../lib/formatters';

export default function NotificationsPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [notifications, setNotifications] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [envStatus, setEnvStatus] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningBatch, setRunningBatch] = useState(false);

  const canSend = ['admin', 'manager', 'staff'].includes(role);

  const form = useForm({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      member_id: '',
      title: '',
      message: '',
      channels: ['in_app'] as ('in_app' | 'email' | 'whatsapp')[],
    },
  });

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [nList, mList, sData] = await Promise.all([
        notificationService.list(),
        memberService.list(),
        settingsService.getAll(),
      ]);
      setNotifications(nList || []);
      setMembers(mList || []);
      setEnvStatus(sData?.envStatus || {});
    } catch (err: any) {
      setError(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeTable('notifications', loadAll);

  const selectedChannels = form.watch('channels');

  const toggleChannel = (ch: 'in_app' | 'email' | 'whatsapp') => {
    const next = selectedChannels.includes(ch)
      ? selectedChannels.filter((c) => c !== ch)
      : [...selectedChannels, ch];
    form.setValue('channels', next, { shouldValidate: true });
  };

  const onSubmit = async (values: any) => {
    try {
      const res = await notificationService.send({
        member_id: values.member_id ? Number(values.member_id) : null,
        title: values.title,
        message: values.message,
        channels: values.channels,
      });
      const pending = (res.notifications || []).some((n: any) => n.status === 'pending_config');
      showToast(
        pending
          ? 'In-app delivered. External channels marked pending_config (credentials missing).'
          : 'Notification dispatched successfully',
        pending ? 'info' : 'success'
      );
      form.reset({ member_id: '', title: '', message: '', channels: ['in_app'] });
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Dispatch failed', 'error');
    }
  };

  const handleRunDueReminders = async () => {
    setRunningBatch(true);
    try {
      const res = await notificationService.runDueReminders(['in_app', 'email', 'whatsapp']);
      showToast(`Processed ${res.count} due reminder dispatches`, 'info');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Batch reminder failed', 'error');
    } finally {
      setRunningBatch(false);
    }
  };

  if (loading) return <LoadingState label="Loading notification engine..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Automated Notifications Center</h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time in-app alerts plus verified Resend Email & Meta WhatsApp Cloud API integration
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={async () => {
              await notificationService.markAllRead();
              loadAll();
            }}
            className="btn-secondary"
          >
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
          {canSend && (
            <button onClick={handleRunDueReminders} disabled={runningBatch} className="btn-crimson">
              <Bell className="w-4 h-4" /> {runningBatch ? 'Running...' : 'Run Due Reminders'}
            </button>
          )}
        </div>
      </div>

      {/* Honest Credential Status Banner */}
      {(!envStatus.resendEmailConfigured || !envStatus.whatsappCloudConfigured) && (
        <div className="p-4 rounded-2xl bg-amber-950/25 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-amber-200">External Delivery Credentials Notice</p>
              <p className="text-amber-300/80 mt-0.5">
                In-App Realtime notifications are 100% live.{' '}
                {!envStatus.resendEmailConfigured && 'RESEND_API_KEY is unconfigured. '}
                {!envStatus.whatsappCloudConfigured && 'WHATSAPP_ACCESS_TOKEN is unconfigured. '}
                Unconfigured external channels are honestly recorded as <span className="font-mono">pending_config</span> — never simulated.
              </p>
            </div>
          </div>
          <Link to="/settings" className="btn-secondary text-xs shrink-0">
            Configure Setup
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Composer */}
        {canSend && (
          <form onSubmit={form.handleSubmit(onSubmit)} className="card-erp p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-100">Dispatch Alert</h2>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Target Member (Optional)</label>
              <select {...form.register('member_id')} className="input-erp">
                <option value="">Broadcast / System Operators</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Title *</label>
              <input {...form.register('title')} className="input-erp" placeholder="Library Holiday / Shift Update" />
              {form.formState.errors.title && (
                <p className="text-xs text-red-400 mt-1">{String(form.formState.errors.title.message)}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Message *</label>
              <textarea rows={3} {...form.register('message')} className="input-erp" placeholder="Write notification..." />
              {form.formState.errors.message && (
                <p className="text-xs text-red-400 mt-1">{String(form.formState.errors.message.message)}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Delivery Channels</label>
              <div className="flex flex-wrap gap-2">
                {(['in_app', 'email', 'whatsapp'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 ${
                      selectedChannels.includes(ch)
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {ch === 'in_app' && <Bell className="w-3.5 h-3.5" />}
                    {ch === 'email' && <Mail className="w-3.5 h-3.5" />}
                    {ch === 'whatsapp' && <MessageSquare className="w-3.5 h-3.5" />}
                    {ch.replace('_', ' ').toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" disabled={form.formState.isSubmitting} className="btn-primary w-full">
              <Send className="w-4 h-4" /> Send Notification
            </button>
          </form>
        )}

        {/* Delivery Log */}
        <div className={`${canSend ? 'lg:col-span-2' : 'lg:col-span-3'} card-erp overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Notification Audit & Delivery Log</h2>
            <span className="text-xs text-slate-400">{notifications.length} records</span>
          </div>
          <div className="divide-y divide-slate-800/70 max-h-[620px] overflow-y-auto">
            {notifications.map((n) => (
              <div key={n.id} className={`p-4 ${!n.is_read ? 'bg-cyan-950/15' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(n.channel)}`}>
                      {n.channel}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(n.status)}`}>
                      {n.status}
                    </span>
                    <h3 className="text-xs font-semibold text-slate-100">{n.title}</h3>
                  </div>
                  <span className="text-[11px] text-slate-500">{formatDateTime(n.created_at)}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1.5">{n.message}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    {n.members ? `Member: ${n.members.full_name} (${n.members.member_code})` : 'System Broadcast'}
                    {n.recipient ? ` • To: ${n.recipient}` : ''}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{n.provider_response}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
