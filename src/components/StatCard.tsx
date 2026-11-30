import type { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';

export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'cyan',
  delay = 0,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  accent?: 'cyan' | 'red' | 'emerald' | 'magenta' | 'amber' | 'silver';
  delay?: number;
}) {
  const accentMap = {
    cyan: 'border-slate-800 hover:border-blue-500/40 border-l-4 border-l-blue-500 bg-[#0D1526]',
    red: 'border-slate-800 hover:border-rose-500/40 border-l-4 border-l-rose-500 bg-[#0D1526]',
    emerald: 'border-slate-800 hover:border-emerald-500/40 border-l-4 border-l-emerald-500 bg-[#0D1526]',
    magenta: 'border-slate-800 hover:border-violet-500/40 border-l-4 border-l-violet-500 bg-[#0D1526]',
    amber: 'border-slate-800 hover:border-amber-500/40 border-l-4 border-l-amber-500 bg-[#0D1526]',
    silver: 'border-slate-800 hover:border-slate-500/50 border-l-4 border-l-slate-400 bg-[#0D1526]',
  };

  const iconBgMap = {
    cyan: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    red: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    emerald: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    magenta: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
    amber: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    silver: 'bg-slate-500/15 text-slate-300 border-slate-500/25',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -3 }}
      className={`rounded-2xl border p-5 shadow-lg shadow-black/25 transition-colors ${accentMap[accent]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="text-2xl font-bold text-slate-50 mt-1.5 font-mono tracking-tight">{value}</p>
          {subtext && <p className="text-xs text-slate-400 mt-1.5">{subtext}</p>}
        </div>
        <motion.div
          whileHover={{ scale: 1.08 }}
          className={`p-2.5 rounded-xl border ${iconBgMap[accent]}`}
        >
          <Icon className="w-5 h-5" />
        </motion.div>
      </div>
    </motion.div>
  );
}
