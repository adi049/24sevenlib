import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreditCard,
  RotateCcw,
  FileText,
  Download,
  IndianRupee,
  AlertTriangle,
} from 'lucide-react';
import { memberService, membershipService, paymentService } from '../services/api';
import { paymentSchema, refundSchema } from '../lib/validators';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import Modal from '../components/Modal';
import StatCard from '../components/StatCard';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../lib/formatters';
import { exportLedgerPDF, exportPaymentReceiptPDF, exportToExcel } from '../lib/exports';

export default function PaymentsPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [payments, setPayments] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [memberships, setMemberships] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [selectedPaymentForRefund, setSelectedPaymentForRefund] = useState<any>(null);

  const canCollect = ['admin', 'manager', 'staff'].includes(role);
  const canRefund = ['admin', 'manager'].includes(role);

  const payForm = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      member_id: 0,
      payment_type: 'membership' as const,
      amount: 0,
      payment_method: 'upi' as const,
      membership_id: '',
      locker_allocation_id: '',
      auto_allocate: true,
      transaction_ref: '',
      notes: '',
    },
  });

  const refundForm = useForm({
    resolver: zodResolver(refundSchema),
    defaultValues: {
      member_id: 0,
      reference_payment_id: 0,
      amount: 0,
      payment_method: 'upi' as const,
      notes: '',
    },
  });

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [payData, mData, msData] = await Promise.all([
        paymentService.list(),
        memberService.list(),
        membershipService.list(),
      ]);
      setPayments(payData || []);
      setMembers(mData || []);
      setMemberships(msData || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load financial ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCollectModal = (prefillMemberId?: number, prefillMembershipId?: number, prefillDue?: number) => {
    payForm.reset({
      member_id: prefillMemberId || members[0]?.id || 0,
      payment_type: 'membership',
      amount: prefillDue || 0,
      payment_method: 'upi',
      membership_id: prefillMembershipId ? String(prefillMembershipId) : '',
      locker_allocation_id: '',
      auto_allocate: !prefillMembershipId,
      transaction_ref: '',
      notes: '',
    });
    setPayModalOpen(true);
  };

  const openRefundModal = (p: any) => {
    setSelectedPaymentForRefund(p);
    refundForm.reset({
      member_id: p.member_id,
      reference_payment_id: p.id,
      amount: Number(p.amount),
      payment_method: p.payment_method,
      notes: `Refund for ${p.receipt_no}`,
    });
    setRefundModalOpen(true);
  };

  const onCollectSubmit = async (values: any) => {
    try {
      const res = await paymentService.record({
        ...values,
        membership_id: values.membership_id ? Number(values.membership_id) : null,
      });
      showToast(`Receipt ${res.payment?.receipt_no} recorded`, 'success');
      setPayModalOpen(false);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Payment recording failed', 'error');
    }
  };

  const onRefundSubmit = async (values: any) => {
    try {
      await paymentService.record({
        ...values,
        payment_type: 'refund',
      });
      showToast('Refund processed and membership due ledger updated', 'info');
      setRefundModalOpen(false);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Refund failed', 'error');
    }
  };

  const openDues = memberships.filter((ms) => Number(ms.due_amount) > 0 && ms.status !== 'cancelled');
  const totalCollected = payments
    .filter((p) => p.payment_type !== 'refund')
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const totalRefunded = payments
    .filter((p) => p.payment_type === 'refund')
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);
  const totalOutstanding = openDues.reduce((acc, ms) => acc + Number(ms.due_amount || 0), 0);

  if (loading) return <LoadingState label="Loading financial ledger..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Payments, Dues & Refunds Ledger</h1>
          <p className="text-xs text-slate-400 mt-1">
            Transactional payment allocation, FIFO due clearance, PDF receipts & verified refund reversals
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={() => exportLedgerPDF(payments)} className="btn-secondary">
            <FileText className="w-4 h-4" /> Export PDF
          </button>
          <button
            onClick={() =>
              exportToExcel(
                payments.map((p) => ({
                  Receipt: p.receipt_no,
                  Member: p.members?.full_name,
                  Type: p.payment_type,
                  Method: p.payment_method,
                  Amount: p.amount,
                  Status: p.status,
                  Date: p.paid_at,
                })),
                'Ledger',
                '24seven-payments-ledger'
              )
            }
            className="btn-secondary"
          >
            <Download className="w-4 h-4" /> Export XLSX
          </button>
          {canCollect && (
            <button onClick={() => openCollectModal()} className="btn-primary">
              <CreditCard className="w-4 h-4" /> Collect Payment
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Gross Collections" value={formatCurrency(totalCollected)} icon={IndianRupee} accent="emerald" />
        <StatCard label="Open Member Dues" value={formatCurrency(totalOutstanding)} subtext={`${openDues.length} pending invoices`} icon={AlertTriangle} accent="red" />
        <StatCard label="Verified Refunds" value={formatCurrency(totalRefunded)} icon={RotateCcw} accent="silver" />
      </div>

      {/* Outstanding Dues Queue */}
      {openDues.length > 0 && (
        <div className="card-erp p-5 border-red-500/30">
          <h2 className="text-sm font-semibold text-red-300 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Outstanding Dues Queue ({openDues.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {openDues.map((ms) => (
              <div
                key={ms.id}
                className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-100">{ms.members?.full_name}</p>
                  <p className="text-[11px] text-slate-400">{ms.membership_plans?.name}</p>
                  <p className="text-xs font-mono font-bold text-red-400 mt-1">Due: {formatCurrency(ms.due_amount)}</p>
                </div>
                {canCollect && (
                  <button
                    onClick={() => openCollectModal(ms.member_id, ms.id, Number(ms.due_amount))}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-semibold"
                  >
                    Pay Due
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Ledger Table */}
      <div className="card-erp overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Receipt No</th>
                <th className="px-5 py-3.5">Member</th>
                <th className="px-5 py-3.5">Type</th>
                <th className="px-5 py-3.5">Method</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Timestamp</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-900/40">
                  <td className="px-5 py-3.5 font-mono text-cyan-300">{p.receipt_no}</td>
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-slate-100">{p.members?.full_name}</p>
                    <p className="text-[11px] text-slate-400">{p.notes || p.transaction_ref || '—'}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(p.payment_type)}`}>
                      {p.payment_type}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 uppercase text-slate-300">{p.payment_method}</td>
                  <td className="px-5 py-3.5 font-mono font-bold text-slate-100">
                    {p.payment_type === 'refund' ? `-${formatCurrency(p.amount)}` : formatCurrency(p.amount)}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(p.status)}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-400">{formatDateTime(p.paid_at)}</td>
                  <td className="px-5 py-3.5 text-right space-x-2">
                    <button
                      onClick={() => exportPaymentReceiptPDF(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                      title="Download PDF Receipt"
                    >
                      <FileText className="w-3 h-3" /> PDF
                    </button>
                    {canRefund && p.payment_type !== 'refund' && p.status === 'completed' && (
                      <button
                        onClick={() => openRefundModal(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300"
                      >
                        <RotateCcw className="w-3 h-3" /> Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collect Payment Modal */}
      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Record & Allocate Payment"
        subtitle="Automatically recalculates membership & locker dues"
      >
        <form onSubmit={payForm.handleSubmit(onCollectSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Member *</label>
              <select {...payForm.register('member_id')} className="input-erp">
                <option value={0}>Select Member...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.member_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Payment Type</label>
              <select {...payForm.register('payment_type')} className="input-erp">
                <option value="membership">Membership Fee</option>
                <option value="locker">Locker Fee</option>
                <option value="fine">Late / Damage Fine</option>
                <option value="deposit">Security Deposit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Amount (₹) *</label>
              <input type="number" step="0.01" {...payForm.register('amount')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Payment Method</label>
              <select {...payForm.register('payment_method')} className="input-erp">
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Transaction Reference</label>
            <input {...payForm.register('transaction_ref')} className="input-erp" placeholder="UPI Ref / UTR / Card Auth" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
            <input {...payForm.register('notes')} className="input-erp" />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" {...payForm.register('auto_allocate')} />
            Auto-allocate across oldest pending membership / locker dues (FIFO)
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setPayModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={payForm.formState.isSubmitting} className="btn-primary">
              {payForm.formState.isSubmitting ? 'Processing...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal
        open={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        title={`Issue Refund — ${selectedPaymentForRefund?.receipt_no || ''}`}
        subtitle="Reverses payment ledger & restores any linked membership due balance"
      >
        <form onSubmit={refundForm.handleSubmit(onRefundSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Refund Amount (Max ₹{selectedPaymentForRefund?.amount})</label>
            <input type="number" step="0.01" {...refundForm.register('amount')} className="input-erp" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Refund Mode</label>
            <select {...refundForm.register('payment_method')} className="input-erp">
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cash">Cash</option>
              <option value="card">Card Reversal</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Audit Reason *</label>
            <input {...refundForm.register('notes')} className="input-erp" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setRefundModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-crimson">
              Confirm Refund
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
