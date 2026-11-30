import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Armchair, Plus, KeyRound, Unlock, Wrench } from 'lucide-react';
import { lockerService, memberService, seatService } from '../services/api';
import { lockerAllocateSchema } from '../lib/validators';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useRealtimeTable } from '../hooks/useRealtimeTable';
import Modal from '../components/Modal';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatCurrency, formatDate, getStatusBadgeClass } from '../lib/formatters';

export default function LockersSeatsPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'lockers' | 'seats'>('lockers');
  const [lockers, setLockers] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [seats, setSeats] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [selectedLocker, setSelectedLocker] = useState<any>(null);

  const canWrite = ['admin', 'manager', 'staff'].includes(role);
  const canCreateAsset = ['admin', 'manager'].includes(role);

  const allocForm = useForm({
    resolver: zodResolver(lockerAllocateSchema),
    defaultValues: {
      locker_id: 0,
      member_id: 0,
      months: 1,
      deposit_amount: 500,
      paid_amount: 0,
      payment_method: 'upi' as const,
    },
  });

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [lData, sData, mData] = await Promise.all([
        lockerService.list(),
        seatService.list(),
        memberService.list(),
      ]);
      setLockers(lData.lockers || []);
      setAllocations(lData.allocations || []);
      setSeats(sData || []);
      setMembers(mData || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load lockers & seats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeTable('lockers', loadAll);
  useRealtimeTable('seats', loadAll);

  const openAllocate = (locker: any) => {
    setSelectedLocker(locker);
    allocForm.reset({
      locker_id: locker.id,
      member_id: members[0]?.id || 0,
      months: 1,
      deposit_amount: 500,
      paid_amount: Number(locker.monthly_fee) + 500,
      payment_method: 'upi',
    });
    setAllocModalOpen(true);
  };

  const onAllocateSubmit = async (values: any) => {
    try {
      await lockerService.allocate(values);
      showToast(`Locker ${selectedLocker?.locker_number} allocated`, 'success');
      setAllocModalOpen(false);
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Locker allocation failed', 'error');
    }
  };

  const handleRelease = async (allocationId: number) => {
    try {
      await lockerService.release(allocationId);
      showToast('Locker released back to available pool', 'info');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Release failed', 'error');
    }
  };

  const handleSeatToggle = async (seat: any) => {
    if (!canWrite) return;
    const next = seat.status === 'maintenance' ? 'available' : 'maintenance';
    try {
      await seatService.setStatus(seat.id, next);
      showToast(`Seat ${seat.seat_number} marked ${next}`, 'info');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Failed to update seat', 'error');
    }
  };

  const handleAddSeat = async () => {
    const seat_number = window.prompt('Enter new seat number (e.g. D-05):');
    if (!seat_number) return;
    const zone = window.prompt('Zone (Silent Focus / AC Cabin / 24x7 Cubicle):', '24x7 Cubicle') || '24x7 Cubicle';
    try {
      await seatService.create({ seat_number, zone, floor: 'Floor 1', has_power: true });
      showToast(`Seat ${seat_number.toUpperCase()} added`, 'success');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Failed to add seat', 'error');
    }
  };

  const handleAddLocker = async () => {
    const locker_number = window.prompt('Enter locker number (e.g. L-115):');
    if (!locker_number) return;
    try {
      await lockerService.createLocker({
        locker_number,
        zone: 'Silent Wing',
        size: 'standard',
        monthly_fee: 300,
      });
      showToast(`Locker ${locker_number.toUpperCase()} added`, 'success');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Failed to add locker', 'error');
    }
  };

  if (loading) return <LoadingState label="Loading floor matrix..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Lockers & Study Seats Matrix</h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time floor asset allocation synced across Attendance & Billing
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('lockers')}
            className={tab === 'lockers' ? 'btn-primary' : 'btn-secondary'}
          >
            <Lock className="w-4 h-4" /> Lockers ({lockers.length})
          </button>
          <button
            onClick={() => setTab('seats')}
            className={tab === 'seats' ? 'btn-primary' : 'btn-secondary'}
          >
            <Armchair className="w-4 h-4" /> Study Seats ({seats.length})
          </button>
        </div>
      </div>

      {tab === 'lockers' ? (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <p className="text-xs text-slate-400">
              {lockers.filter((l) => l.status === 'available').length} available •{' '}
              {lockers.filter((l) => l.status === 'occupied').length} occupied
            </p>
            {canCreateAsset && (
              <button onClick={handleAddLocker} className="btn-secondary text-xs">
                <Plus className="w-3.5 h-3.5" /> Add Locker
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {lockers.map((locker) => {
              const activeAlloc = allocations.find((a) => a.locker_id === locker.id && a.status === 'active');
              return (
                <div key={locker.id} className="card-erp p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-bold text-slate-100">{locker.locker_number}</span>
                      <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full border ${getStatusBadgeClass(locker.status)}`}>
                        {locker.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {locker.zone} • <span className="capitalize">{locker.size}</span>
                    </p>
                    <p className="text-sm font-mono font-semibold text-cyan-300 mt-2">
                      {formatCurrency(locker.monthly_fee)} / mo
                    </p>
                    {activeAlloc && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                        <p className="font-semibold text-slate-200">{activeAlloc.members?.full_name}</p>
                        <p className="text-[11px] text-slate-400">Until {formatDate(activeAlloc.end_date)}</p>
                      </div>
                    )}
                  </div>

                  {canWrite && (
                    <div className="pt-2 border-t border-slate-800/80 flex gap-2">
                      {locker.status === 'available' && (
                        <button onClick={() => openAllocate(locker)} className="btn-primary flex-1 py-1.5 text-xs">
                          <KeyRound className="w-3.5 h-3.5" /> Assign
                        </button>
                      )}
                      {locker.status === 'occupied' && activeAlloc && (
                        <button
                          onClick={() => handleRelease(activeAlloc.id)}
                          className="btn-secondary flex-1 py-1.5 text-xs text-red-300 border-red-500/30"
                        >
                          <Unlock className="w-3.5 h-3.5" /> Release
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-xs text-slate-400">
              {seats.filter((s) => s.status === 'available').length} available •{' '}
              {seats.filter((s) => s.status === 'occupied').length} occupied •{' '}
              {seats.filter((s) => s.status === 'reserved').length} reserved
            </p>
            {canCreateAsset && (
              <button onClick={handleAddSeat} className="btn-secondary text-xs">
                <Plus className="w-3.5 h-3.5" /> Add Seat
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {seats.map((seat) => (
              <div
                key={seat.id}
                className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2 min-w-0 ${
                  seat.status === 'occupied'
                    ? 'bg-cyan-950/25 border-cyan-500/40'
                    : seat.status === 'reserved'
                    ? 'bg-amber-950/20 border-amber-500/30'
                    : seat.status === 'maintenance'
                    ? 'bg-red-950/20 border-red-500/30'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <span className="font-mono font-bold text-sm text-slate-100">{seat.seat_number}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded border uppercase shrink-0 ${getStatusBadgeClass(seat.status)}`}>
                    {seat.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate">{seat.zone}</p>
                {canWrite && seat.status !== 'occupied' && (
                  <button
                    onClick={() => handleSeatToggle(seat)}
                    className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 mt-1"
                  >
                    <Wrench className="w-3 h-3" /> {seat.status === 'maintenance' ? 'Set Available' : 'Maintenance'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Allocate Locker Modal */}
      <Modal
        open={allocModalOpen}
        onClose={() => setAllocModalOpen(false)}
        title={`Assign Locker ${selectedLocker?.locker_number || ''}`}
      >
        <form onSubmit={allocForm.handleSubmit(onAllocateSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Member *</label>
            <select {...allocForm.register('member_id')} className="input-erp">
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.member_code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Months</label>
              <input type="number" {...allocForm.register('months')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Security Deposit (₹)</label>
              <input type="number" {...allocForm.register('deposit_amount')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Paid Now (₹)</label>
              <input type="number" {...allocForm.register('paid_amount')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Method</label>
              <select {...allocForm.register('payment_method')} className="input-erp">
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setAllocModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Confirm Assignment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
