import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  IndianRupee,
  AlertCircle,
  Activity,
  Lock,
  Armchair,
  Download,
  RefreshCw,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { dashboardService } from '../services/api';
import { useRealtimeTable } from '../hooks/useRealtimeTable';
import StatCard from '../components/StatCard';
import { LoadingState, ErrorState } from '../components/DataState';
import { formatCurrency, formatDate, formatDateTime, getStatusBadgeClass } from '../lib/formatters';
import { exportToExcel } from '../lib/exports';

const PIE_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#E11D48', '#8B5CF6'];

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setError('');
      const resp = await dashboardService.getOverview();
      setData(resp);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useRealtimeTable('attendance_logs', loadDashboard);
  useRealtimeTable('seats', loadDashboard);

  if (loading) return <LoadingState label="Synthesizing live library telemetry..." />;
  if (error) return <ErrorState message={error} onRetry={loadDashboard} />;

  const kpis = data?.kpis || {};

  const handleExportSnapshot = () => {
    exportToExcel(
      (data?.recentPayments || []).map((p: any) => ({
        Receipt: p.receipt_no,
        Member: p.members?.full_name || '',
        Type: p.payment_type,
        Method: p.payment_method,
        Amount: p.amount,
        Status: p.status,
        Date: p.paid_at,
      })),
      'RecentTransactions',
      '24seven-kpi-snapshot'
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
            24Seven<span className="text-amber-400">Library</span> Command Center
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            100% live PostgreSQL metrics — collections, occupancy, dues & expiry tracking
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={loadDashboard} className="btn-secondary">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button onClick={handleExportSnapshot} className="btn-primary">
            <Download className="w-4 h-4" /> Export Snapshot
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Members"
          value={kpis.activeMembers ?? 0}
          subtext={`${kpis.totalMembers ?? 0} total registered profiles`}
          icon={Users}
          accent="amber"
          delay={0.04}
        />
        <StatCard
          label="Net Collections"
          value={formatCurrency(kpis.netCollections)}
          subtext={`Gross ${formatCurrency(kpis.totalRevenue)} • Refunds ${formatCurrency(kpis.totalRefunds)}`}
          icon={IndianRupee}
          accent="emerald"
          delay={0.1}
        />
        <StatCard
          label="Outstanding Dues"
          value={formatCurrency(kpis.totalDues)}
          subtext={`${kpis.expiringSoonCount ?? 0} memberships expiring in 7d`}
          icon={AlertCircle}
          accent="red"
          delay={0.16}
        />
        <StatCard
          label="Live Floor Occupancy"
          value={`${kpis.activeCheckIns ?? 0} Inside`}
          subtext={`Seats ${kpis.occupiedSeats ?? 0}/${kpis.totalSeats ?? 0} • Lockers ${kpis.occupiedLockers ?? 0}/${kpis.totalLockers ?? 0}`}
          icon={Activity}
          accent="cyan"
          delay={0.22}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card-erp p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Monthly Collections vs Refunds</h2>
              <p className="text-xs text-slate-400">Aggregated directly from verified payments ledger</p>
            </div>
            <Link to="/payments" className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1">
              Open Ledger <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="h-72">
            {data?.revenueTrend?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.revenueTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1222',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#f1f5f9',
                    }}
                  />
                  <Bar dataKey="collections" name="Collections (₹)" fill="#10B981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="refunds" name="Refunds (₹)" fill="#EF4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No payment records available yet
              </div>
            )}
          </div>
        </div>

        <div className="card-erp p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-100">Plan Enrollment Breakdown</h2>
          <p className="text-xs text-slate-400 mb-3">Active & historical plan distribution</p>
          <div className="h-56 flex-1">
            {data?.planDistribution?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.planDistribution}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={4}
                  >
                    {data.planDistribution.map((_: any, idx: number) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1222',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#f1f5f9',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">No memberships yet</div>
            )}
          </div>
          <div className="space-y-1.5 mt-2">
            {(data?.planDistribution || []).map((p: any, idx: number) => (
              <div key={p.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-300 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  {p.name}
                </span>
                <span className="font-mono font-semibold text-slate-100">{p.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Zone Seat Occupancy */}
        <div className="card-erp p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Armchair className="w-4 h-4 text-cyan-400" /> Zone Capacity
            </h2>
            <Link to="/lockers-seats" className="text-xs text-cyan-400 hover:text-cyan-300">
              Manage
            </Link>
          </div>
          <div className="space-y-4">
            {(data?.zoneOccupancy || []).map((z: any) => {
              const pct = z.total ? Math.round((z.occupied / z.total) * 100) : 0;
              return (
                <div key={z.zone}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-200 font-medium">{z.zone}</span>
                    <span className="font-mono text-slate-400">
                      {z.occupied}/{z.total} occupied ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 via-teal-500 to-emerald-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Checked-In Visitors */}
        <div className="card-erp p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Currently Checked-In
            </h2>
            <Link to="/attendance" className="text-xs text-cyan-400 hover:text-cyan-300">
              Live Desk
            </Link>
          </div>
          <div className="space-y-2.5">
            {(data?.activeVisitors || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No active check-ins right now</p>
            ) : (
              data.activeVisitors.map((a: any) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-100">{a.members?.full_name}</p>
                    <p className="text-[11px] text-slate-400">
                      In: {formatDateTime(a.check_in_at)}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    {a.seats?.seat_number || 'Open'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Expiring Soon & Recent Transactions */}
        <div className="card-erp p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Lock className="w-4 h-4 text-red-400" /> Expiring Within 7 Days
            </h2>
            <Link to="/memberships" className="text-xs text-cyan-400 hover:text-cyan-300">
              Renewals
            </Link>
          </div>
          <div className="space-y-2.5">
            {(data?.expiringMemberships || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No imminent expirations</p>
            ) : (
              data.expiringMemberships.map((ms: any) => (
                <div
                  key={ms.id}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-red-950/15 border border-red-500/20"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      {ms.membership_plans?.name || `Plan #${ms.plan_id}`}
                    </p>
                    <p className="text-[11px] text-slate-400">Ends {formatDate(ms.end_date)}</p>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${getStatusBadgeClass('expiring_soon')}`}>
                    Due {formatCurrency(ms.due_amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Ledger Activity */}
      <div className="card-erp overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Latest Financial Transactions</h2>
          <Link to="/payments" className="text-xs text-cyan-400 hover:text-cyan-300">
            View All Transactions
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/60 text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3">Receipt</th>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Method</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {(data?.recentPayments || []).map((p: any) => (
                <tr key={p.id} className="hover:bg-slate-900/40">
                  <td className="px-5 py-3 font-mono text-cyan-300">{p.receipt_no}</td>
                  <td className="px-5 py-3 text-slate-200">{p.members?.full_name}</td>
                  <td className="px-5 py-3">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase ${getStatusBadgeClass(p.payment_type)}`}>
                      {p.payment_type}
                    </span>
                  </td>
                  <td className="px-5 py-3 uppercase text-slate-400">{p.payment_method}</td>
                  <td className="px-5 py-3 font-mono font-semibold text-slate-100">
                    {p.payment_type === 'refund' ? `-${formatCurrency(p.amount)}` : formatCurrency(p.amount)}
                  </td>
                  <td className="px-5 py-3 text-slate-400">{formatDateTime(p.paid_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
