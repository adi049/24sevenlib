import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  QrCode,
  Search,
  CheckCircle2,
  LogIn,
  LogOut,
  Users,
  Clock,
  ArrowLeft,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { formatDateTime } from '../lib/formatters';

interface QrStudent {
  id: number;
  member_code: string;
  full_name: string;
  seat_number: string;
  zone: string;
  is_checked_in: boolean;
  check_in_at: string | null;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export default function QrCheckinPage() {
  const [students, setStudents] = useState<QrStudent[]>([]);
  const [insideCount, setInsideCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<QrStudent | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<any>(null);

  const loadStudents = useCallback(async () => {
    try {
      setError('');
      const res = await fetch(`${API_BASE}/api/qr-checkin`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load student directory');
      setStudents(data.students || []);
      setInsideCount(data.inside_count || 0);
    } catch (err: any) {
      setError(err.message || 'Unable to connect to attendance server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const handleMarkAttendance = async () => {
    if (!selected) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/qr-checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ member_id: selected.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not mark attendance');
      setConfirmation(data);
      setSelected(null);
      loadStudents();
    } catch (err: any) {
      setError(err.message || 'Failed to mark attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    return (
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.member_code.toLowerCase().includes(q) ||
      s.seat_number.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#080D18] text-slate-100 flex flex-col items-center p-4 sm:p-6">
      <div className="w-full max-w-xl space-y-5">
        {/* Top Kiosk Header */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl border border-amber-500/40 bg-white overflow-hidden shrink-0 shadow-md">
              <img src="/logo.jpg" alt="24 Seven Library" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-100">
                24Seven<span className="text-amber-400">Library</span> QR Check-In
              </h1>
              <p className="text-[11px] text-slate-400">Select your name to mark attendance</p>
            </div>
          </div>
          <Link to="/attendance" className="btn-secondary text-xs py-1.5 px-3">
            <ArrowLeft className="w-3.5 h-3.5" /> ERP Desk
          </Link>
        </div>

        {/* Live Counter Pill */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#0D1526] border border-slate-800 p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Inside Now</p>
              <p className="text-lg font-bold font-mono text-white">{insideCount}</p>
            </div>
          </div>
          <div className="rounded-2xl bg-[#0D1526] border border-slate-800 p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/25">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Registered Students</p>
              <p className="text-lg font-bold font-mono text-white">{students.length}</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          {confirmation ? (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="card-erp p-6 text-center space-y-4 border-emerald-500/40"
            >
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9 text-emerald-400" />
              </div>
              <div>
                <span className="font-mono text-xs px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  ID: {confirmation.member?.member_code}
                </span>
                <h2 className="text-xl font-bold text-white mt-3">{confirmation.member?.full_name}</h2>
                <p className="text-sm text-emerald-300 font-medium mt-1">{confirmation.message}</p>
                <p className="text-xs text-slate-400 mt-2">
                  Seat: {confirmation.member?.seats?.seat_number || 'Flexi'} •{' '}
                  {formatDateTime(
                    confirmation.action === 'checked_in'
                      ? confirmation.log?.check_in_at
                      : confirmation.log?.check_out_at
                  )}
                </p>
              </div>
              <button
                onClick={() => setConfirmation(null)}
                className="btn-primary w-full py-3"
              >
                <Sparkles className="w-4 h-4" /> Done / Mark Another Student
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="list"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="card-erp p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <QrCode className="w-4 h-4 text-amber-400" />
                Step 1: Find & Tap Your Name
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search your name or ID (e.g. 24SL-1001)..."
                  className="input-erp pl-10"
                />
              </div>

              {loading ? (
                <div className="py-12 flex flex-col items-center gap-2 text-slate-400 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                  Loading student list...
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                  {filtered.length === 0 ? (
                    <p className="text-center text-xs text-slate-500 py-8">No matching student found</p>
                  ) : (
                    filtered.map((s) => {
                      const isSel = selected?.id === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelected(s)}
                          className={`w-full text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                            isSel
                              ? 'bg-blue-600/20 border-blue-500 shadow-md shadow-blue-950/40'
                              : 'bg-[#080E1B] border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-100 truncate">{s.full_name}</p>
                            <p className="text-[11px] font-mono text-amber-400 mt-0.5">
                              {s.member_code} • Seat {s.seat_number}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-[10px] font-semibold uppercase px-2.5 py-1 rounded-full border ${
                              s.is_checked_in
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                : 'bg-slate-800 text-slate-400 border-slate-700'
                            }`}
                          >
                            {s.is_checked_in ? 'Inside' : 'Outside'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {/* Step 2 Action Bar */}
              <div className="pt-3 border-t border-slate-800">
                {selected ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs bg-slate-900/90 px-3.5 py-2.5 rounded-xl border border-slate-800">
                      <span className="text-slate-300">
                        Selected: <strong className="text-white">{selected.full_name}</strong>
                      </span>
                      <span className="font-mono text-amber-400">{selected.member_code}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleMarkAttendance}
                      disabled={submitting}
                      className={selected.is_checked_in ? 'btn-crimson w-full py-3.5' : 'btn-primary w-full py-3.5'}
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : selected.is_checked_in ? (
                        <LogOut className="w-4 h-4" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      {submitting
                        ? 'Updating Attendance...'
                        : selected.is_checked_in
                        ? 'Mark Check-Out (Leaving Library)'
                        : 'Mark Check-In (Entering Library)'}
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-xs text-slate-500 py-1">
                    Tap any student name above to mark Check-In or Check-Out
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
