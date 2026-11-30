export function formatCurrency(val: number | string | null | undefined): string {
  const num = Number(val || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes) return 'Active';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'active':
    case 'completed':
    case 'delivered':
    case 'available':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'expiring_soon':
    case 'pending_config':
    case 'reserved':
    case 'partial_refund':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'occupied':
    case 'in_app':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    case 'expired':
    case 'failed':
    case 'suspended':
    case 'refunded':
    case 'refund':
    case 'maintenance':
    case 'cancelled':
      return 'bg-red-500/15 text-red-300 border-red-500/30';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
  }
}
