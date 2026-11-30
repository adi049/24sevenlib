import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, LogOut, Clock, Download, Radio, QrCode, ExternalLink } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { attendanceService, memberService, seatService } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useRealtimeTable } from '../hooks/useRealtimeTable';
import Modal from '../components/Modal';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatDateTime, formatDuration } from '../lib/formatters';
import { exportToExcel } from '../lib/exports';

export default function AttendancePage() {
  const { role } = useAuth();
  const { showToast } = useToast();
  const qrCanvasRef = useRef<HTMLDivElement>(null);

  const [logs, setLogs] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [seats, setSeats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedSeatId, setSelectedSeatId] = useState('');
  const [method, setMethod] = useState('desk');
  const [submitting, setSubmitting] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const canOperateDesk = ['admin', 'manager', 'staff'].includes(role);
  const qrUrl = `${window.location.origin}/#/qr-checkin`;

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [aList, mList, sList] = await Promise.all([
        attendanceService.list(),
        memberService.list(),
        seatService.list(),
      ]);
      setLogs(aList || []);
      setMembers(mList || []);
      setSeats(sList || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeTable('attendance_logs', loadAll);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return showToast('Select a student to check in', 'error');
    setSubmitting(true);
    try {
      await attendanceService.checkIn({
        member_id: Number(selectedMemberId),
        seat_id: selectedSeatId ? Number(selectedSeatId) : null,
        method,
      });
      showToast('Student checked in & seat marked occupied', 'success');
      setSelectedMemberId('');
      setSelectedSeatId('');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Check-in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async (logId: number) => {
    try {
      await attendanceService.checkOut(logId);
      showToast('Checked out & seat released', 'info');
      loadAll();
    } catch (err: any) {
      showToast(err.message || 'Check-out failed', 'error');
    }
  };

  const handleDownloadQr = () => {
    const canvas = qrCanvasRef.current?.querySelector('canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = '24sevenlibrary-entrance-qr.png';
    a.click();
  };

  const activeLogs = logs.filter((l) => !l.check_out_at);
  const completedLogs = logs.filter((l) => Boolean(l.check_out_at));

  if (loading) return <LoadingState label="Syncing live check-in stream..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-100 flex flex-wrap items-center gap-2.5">
            <span>Live Attendance & Floor Desk</span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <Radio className="w-3 h-3 animate-pulse" /> Realtime
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Desk check-in, scannable student QR standee, and real-time seat occupancy sync
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={() => setQrModalOpen(true)} className="btn-primary">
            <QrCode className="w-4 h-4" /> Entrance QR Code
          </button>
          <button
            onClick={() =>
              exportToExcel(
                logs.map((l) => ({
                  StudentID: l.members?.member_code,
                  Member: l.members?.full_name,
                  Seat: l.seats?.seat_number || 'Open',
                  CheckIn: l.check_in_at,
                  CheckOut: l.check_out_at || 'Active',
                  DurationMins: l.duration_minutes || 0,
                  Method: l.method,
                })),
                'Attendance',
                '24seven-attendance'
              )
            }
            className="btn-secondary"
          >
            <Download className="w-4 h-4" /> Export XLSX
          </button>
        </div>
      </div>

      {/* Quick Check-In Desk */}
      {canOperateDesk && (
        <form onSubmit={handleCheckIn} className="card-erp p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Select Student *</label>
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="input-erp"
            >
              <option value="">Choose student...</option>
              {members
                .filter((m) => m.status === 'active')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.member_code} — {m.full_name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Seat Override (Optional)</label>
            <select
              value={selectedSeatId}
              onChange={(e) => setSelectedSeatId(e.target.value)}
              className="input-erp"
            >
              <option value="">Use Student's Assigned Seat</option>
              {seats
                .filter((s) => s.status === 'available' || s.status === 'reserved')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.seat_number} — {s.zone}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Entry Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="input-erp">
              <option value="desk">Front Desk</option>
              <option value="qr">QR Scan</option>
              <option value="biometric">Biometric</option>
            </select>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary h-[42px]">
            <LogIn className="w-4 h-4" /> {submitting ? 'Checking In...' : 'Check In Now'}
          </button>
        </form>
      )}

      {/* Active Visitors */}
      <div className="card-erp p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-400" /> Active Students Inside ({activeLogs.length})
        </h2>
        {activeLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No students currently checked in</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeLogs.map((l) => (
              <div
                key={l.id}
                className="p-4 rounded-xl bg-slate-900/80 border border-blue-500/30 flex items-center justify-between gap-3 min-w-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-100 truncate">{l.members?.full_name}</p>
                  <p className="text-[11px] font-mono text-amber-400 truncate">
                    {l.members?.member_code} • Seat {l.seats?.seat_number || 'Flexi'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 truncate">In: {formatDateTime(l.check_in_at)}</p>
                </div>
                {canOperateDesk && (
                  <button
                    onClick={() => handleCheckOut(l.id)}
                    className="btn-crimson py-1.5 px-3 text-xs shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Out
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* History Log */}
      <div className="card-erp overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800">
          <h2 className="text-sm font-semibold text-slate-100">Completed Attendance Sessions</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-5 py-3">Seat</th>
                <th className="px-5 py-3">Check-In</th>
                <th className="px-5 py-3">Check-Out</th>
                <th className="px-5 py-3">Duration</th>
                <th className="px-5 py-3">Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {completedLogs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-900/40">
                  <td className="px-5 py-3 text-slate-100 font-medium">
                    {l.members?.full_name} <span className="text-amber-400 font-mono">({l.members?.member_code})</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-blue-300">{l.seats?.seat_number || 'Flexi'}</td>
                  <td className="px-5 py-3 text-slate-300">{formatDateTime(l.check_in_at)}</td>
                  <td className="px-5 py-3 text-slate-300">{formatDateTime(l.check_out_at)}</td>
                  <td className="px-5 py-3 font-mono text-emerald-300">{formatDuration(l.duration_minutes)}</td>
                  <td className="px-5 py-3 uppercase text-slate-400">{l.method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scannable Entrance QR Code Modal */}
      <Modal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        title="24SevenLibrary Entrance QR Check-In"
        subtitle="Any student scanning this QR gets the live student list to mark Check-In or Check-Out"
      >
        <div className="flex flex-col items-center text-center space-y-4">
          <div ref={qrCanvasRef} className="p-4 rounded-2xl bg-white shadow-xl border-4 border-amber-500/40">
            <QRCodeCanvas value={qrUrl} size={210} level="H" includeMargin />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-200">Scan with any phone camera at the library desk</p>
            <p className="text-[11px] font-mono text-slate-400 break-all">{qrUrl}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 w-full pt-2">
            <button onClick={handleDownloadQr} className="btn-secondary">
              <Download className="w-4 h-4" /> Download QR PNG
            </button>
            <Link
              to="/qr-checkin"
              onClick={() => setQrModalOpen(false)}
              className="btn-primary"
            >
              <ExternalLink className="w-4 h-4" /> Open QR Kiosk Now
            </Link>
          </div>
        </div>
      </Modal>
    </div>
  );
}
