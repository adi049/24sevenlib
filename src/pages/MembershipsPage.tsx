import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { IdCard, Plus, RefreshCw, Sparkles, CalendarClock } from 'lucide-react';
import { memberService, membershipService, planService } from '../services/api';
import { enrollMembershipSchema, membershipPlanSchema } from '../lib/validators';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import Modal from '../components/Modal';
import { LoadingState, ErrorState, EmptyState } from '../components/DataState';
import { formatCurrency, formatDate, getStatusBadgeClass } from '../lib/formatters';

export default function MembershipsPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [plans, setPlans] = useState<any[]>([]);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [isRenewalMode, setIsRenewalMode] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);

  const canWrite = ['admin', 'manager', 'staff'].includes(role);
  const canManagePlans = ['admin', 'manager'].includes(role);

  const enrollForm = useForm({
    resolver: zodResolver(enrollMembershipSchema),
    defaultValues: {
      member_id: 0,
      plan_id: 0,
      start_date: new Date().toISOString().slice(0, 10),
      discount_amount: 0,
      initial_payment: 0,
      payment_method: 'upi' as const,
      transaction_ref: '',
      auto_renew: false,
      notes: '',
    },
  });

  const planForm = useForm({
    resolver: zodResolver(membershipPlanSchema),
    defaultValues: {
      name: '',
      code: '',
      duration_days: 30,
      price: 1500,
      shift_type: '24x7' as const,
      locker_included: false,
      description: '',
    },
  });

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [p, ms, m] = await Promise.all([planService.list(), membershipService.list(), memberService.list()]);
      setPlans(p || []);
      setMemberships(ms || []);
      setMembers(m || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load memberships');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const watchPlanId = enrollForm.watch('plan_id');
  const watchDiscount = enrollForm.watch('discount_amount');
  const watchInitialPay = enrollForm.watch('initial_payment');
  const selectedPlan = plans.find((p) => p.id === Number(watchPlanId));
  const netPayable = Math.max(0, Number(selectedPlan?.price || 0) - Number(watchDiscount || 0));
  const projectedDue = Math.max(0, netPayable - Number(watchInitialPay || 0));

  const openEnroll = (memberId?: number, renewal = false) => {
    setIsRenewalMode(renewal);
    const defaultPlan = plans[0];
    enrollForm.reset({
      member_id: memberId || members[0]?.id || 0,
      plan_id: defaultPlan?.id || 0,
      start_date: new Date().toISOString().slice(0, 10),
      discount_amount: 0,
      initial_payment: Number(defaultPlan?.price || 0),
      payment_method: 'upi',
      transaction_ref: '',
      auto_renew: false,
      notes: renewal ? 'Membership renewal' : '',
    });
    setEnrollOpen(true);
  };

  const onEnrollSubmit = async (values: any) => {
    try {
      await membershipService.enrollOrRenew({ ...values, is_renewal: isRenewalMode });
      showToast(isRenewalMode ? 'Membership renewed & receipt issued' : 'Membership activated', 'success');
      setEnrollOpen(false);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Membership action failed', 'error');
    }
  };

  const onCreatePlan = async (values: any) => {
    try {
      await planService.create(values);
      showToast('New membership plan created', 'success');
      setPlanModalOpen(false);
      planForm.reset();
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Failed to create plan', 'error');
    }
  };

  const filtered = memberships.filter((ms) => statusFilter === 'all' || ms.status === statusFilter);

  if (loading) return <LoadingState label="Loading membership plans & enrollments..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Membership Plans & Renewals</h1>
          <p className="text-xs text-slate-400 mt-1">
            Authoritative plan pricing, automatic expiry calculation, and instant due tracking
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {canManagePlans && (
            <button onClick={() => setPlanModalOpen(true)} className="btn-secondary">
              <Plus className="w-4 h-4" /> New Plan
            </button>
          )}
          {canWrite && (
            <button onClick={() => openEnroll(undefined, false)} className="btn-primary">
              <IdCard className="w-4 h-4" /> Enroll Member
            </button>
          )}
        </div>
      </div>

      {/* Plans Catalog */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((p) => (
          <div key={p.id} className="card-erp p-4 flex flex-col justify-between border-slate-800 hover:border-cyan-500/40 transition-all">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-300 border border-blue-500/30">
                  {p.code}
                </span>
                <span className="text-[11px] uppercase text-cyan-400 font-semibold">{p.shift_type}</span>
              </div>
              <h3 className="text-base font-bold text-slate-100 mt-2.5">{p.name}</h3>
              <p className="text-xs text-slate-400 mt-1">{p.description || `${p.duration_days} days validity`}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-baseline justify-between">
              <span className="text-xl font-bold font-mono text-slate-100">{formatCurrency(p.price)}</span>
              <span className="text-xs text-slate-400">{p.duration_days} days</span>
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {['all', 'active', 'expiring_soon', 'expired', 'cancelled'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
              statusFilter === st
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {st.replace('_', ' ').toUpperCase()}
          </button>
        ))}
      </div>

      {/* Enrollments Table */}
      {filtered.length === 0 ? (
        <EmptyState title="No memberships found" subtitle="Enroll a member in a plan to start tracking validity and dues." />
      ) : (
        <div className="card-erp overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-5 py-3.5">Plan</th>
                  <th className="px-5 py-3.5">Validity</th>
                  <th className="px-5 py-3.5">Net Fee</th>
                  <th className="px-5 py-3.5">Paid</th>
                  <th className="px-5 py-3.5">Due</th>
                  <th className="px-5 py-3.5">Status</th>
                  {canWrite && <th className="px-5 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((ms) => (
                  <tr key={ms.id} className="hover:bg-slate-900/40">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-100">{ms.members?.full_name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{ms.members?.member_code}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-200 font-medium">{ms.membership_plans?.name}</p>
                      <p className="text-[11px] text-slate-400 uppercase">{ms.membership_plans?.shift_type}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5 text-cyan-400" />
                        {formatDate(ms.start_date)} → {formatDate(ms.end_date)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-slate-200">{formatCurrency(ms.net_amount)}</td>
                    <td className="px-5 py-3.5 font-mono text-emerald-300">{formatCurrency(ms.paid_amount)}</td>
                    <td className="px-5 py-3.5 font-mono">
                      <span className={Number(ms.due_amount) > 0 ? 'text-red-400 font-bold' : 'text-slate-400'}>
                        {formatCurrency(ms.due_amount)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(ms.status)}`}>
                        {ms.status.replace('_', ' ')}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="px-5 py-3.5 text-right">
                        <button
                          onClick={() => openEnroll(ms.member_id, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-medium"
                        >
                          <RefreshCw className="w-3 h-3" /> Renew
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Enroll / Renew Modal */}
      <Modal
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        title={isRenewalMode ? 'Renew Membership Plan' : 'Enroll Member in Plan'}
        subtitle="Creates membership & automatically allocates initial receipt"
      >
        <form onSubmit={enrollForm.handleSubmit(onEnrollSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Member *</label>
              <select {...enrollForm.register('member_id')} className="input-erp">
                <option value={0}>Select Member...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Plan *</label>
              <select {...enrollForm.register('plan_id')} className="input-erp">
                <option value={0}>Select Plan...</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatCurrency(p.price)} ({p.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Start Date *</label>
              <input type="date" {...enrollForm.register('start_date')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Discount (₹)</label>
              <input type="number" step="0.01" {...enrollForm.register('discount_amount')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Initial Payment (₹)</label>
              <input type="number" step="0.01" {...enrollForm.register('initial_payment')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Payment Method</label>
              <select {...enrollForm.register('payment_method')} className="input-erp">
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          {/* Live Financial Summary */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-cyan-500/30 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-[11px] text-slate-400">Net Payable</p>
              <p className="text-sm font-bold font-mono text-slate-100">{formatCurrency(netPayable)}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Paying Now</p>
              <p className="text-sm font-bold font-mono text-emerald-400">{formatCurrency(Number(watchInitialPay || 0))}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Remaining Due</p>
              <p className="text-sm font-bold font-mono text-red-400">{formatCurrency(projectedDue)}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
            <input {...enrollForm.register('notes')} className="input-erp" placeholder="Optional reference or notes" />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setEnrollOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={enrollForm.formState.isSubmitting} className="btn-primary">
              <Sparkles className="w-4 h-4" />
              {enrollForm.formState.isSubmitting ? 'Processing...' : isRenewalMode ? 'Confirm Renewal' : 'Activate Membership'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Plan Modal */}
      <Modal open={planModalOpen} onClose={() => setPlanModalOpen(false)} title="Create Membership Plan">
        <form onSubmit={planForm.handleSubmit(onCreatePlan)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Plan Name *</label>
              <input {...planForm.register('name')} className="input-erp" placeholder="24x7 Platinum Desk" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Code *</label>
              <input {...planForm.register('code')} className="input-erp" placeholder="PLAT-30" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Duration (Days) *</label>
              <input type="number" {...planForm.register('duration_days')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Price (₹) *</label>
              <input type="number" step="0.01" {...planForm.register('price')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Shift Type *</label>
              <select {...planForm.register('shift_type')} className="input-erp">
                <option value="24x7">24x7 Full Access</option>
                <option value="day">Day Shift</option>
                <option value="night">Night Shift</option>
                <option value="weekend">Weekend Pass</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
            <input {...planForm.register('description')} className="input-erp" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setPlanModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Plan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
