import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  UserPlus,
  Search,
  Edit3,
  Trash2,
  Upload,
  FileCheck2,
  Download,
  Phone,
  Mail,
} from 'lucide-react';
import { memberService, seatService, uploadService } from '../services/api';
import { memberSchema } from '../lib/validators';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import Modal from '../components/Modal';
import { LoadingState, ErrorState, EmptyState } from '../components/DataState';
import { formatCurrency, formatDate, getStatusBadgeClass } from '../lib/formatters';
import { exportToExcel } from '../lib/exports';

export default function MembersPage() {
  const { role } = useAuth();
  const { showToast } = useToast();

  const [members, setMembers] = useState<any[]>([]);
  const [seats, setSeats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<any>(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [idProofUrl, setIdProofUrl] = useState('');
  const [uploadingField, setUploadingField] = useState<'photo' | 'id' | null>(null);

  const canWrite = ['admin', 'manager', 'staff'].includes(role);
  const canDelete = ['admin', 'manager'].includes(role);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(memberSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      whatsapp_opt_in: true,
      id_proof_type: 'Aadhaar / National ID',
      address: '',
      emergency_contact: '',
      assigned_seat_id: '',
      status: 'active' as const,
    },
  });

  const loadData = useCallback(async () => {
    try {
      setError('');
      const [mList, sList] = await Promise.all([memberService.list(), seatService.list()]);
      setMembers(mList || []);
      setSeats(sList || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingMember(null);
    setPhotoUrl('');
    setIdProofUrl('');
    reset({
      full_name: '',
      email: '',
      phone: '',
      whatsapp_opt_in: true,
      id_proof_type: 'Aadhaar / National ID',
      address: '',
      emergency_contact: '',
      assigned_seat_id: '',
      status: 'active',
    });
    setModalOpen(true);
  };

  const openEditModal = (m: any) => {
    setEditingMember(m);
    setPhotoUrl(m.photo_url || '');
    setIdProofUrl(m.id_proof_url || '');
    reset({
      full_name: m.full_name || '',
      email: m.email || '',
      phone: m.phone || '',
      whatsapp_opt_in: Boolean(m.whatsapp_opt_in),
      id_proof_type: m.id_proof_type || 'Aadhaar / National ID',
      address: m.address || '',
      emergency_contact: m.emergency_contact || '',
      assigned_seat_id: m.assigned_seat_id ? String(m.assigned_seat_id) : '',
      status: m.status || 'active',
    });
    setModalOpen(true);
  };

  const handleFileUpload = async (file: File | undefined, kind: 'photo' | 'id') => {
    if (!file) return;
    setUploadingField(kind);
    try {
      const { url } = await uploadService.uploadFile(file, kind === 'photo' ? 'photos' : 'id-proofs');
      if (kind === 'photo') setPhotoUrl(url);
      else setIdProofUrl(url);
      showToast(`${kind === 'photo' ? 'Photo' : 'ID Proof'} uploaded to Supabase Storage`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploadingField(null);
    }
  };

  const onSubmit = async (values: any) => {
    try {
      const payload = {
        ...values,
        assigned_seat_id: values.assigned_seat_id ? Number(values.assigned_seat_id) : null,
        photo_url: photoUrl || null,
        id_proof_url: idProofUrl || null,
      };
      if (editingMember) {
        await memberService.update({ id: editingMember.id, ...payload });
        showToast('Member profile updated', 'success');
      } else {
        await memberService.create(payload);
        showToast('New member registered', 'success');
      }
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Save failed', 'error');
    }
  };

  const handleDelete = async (m: any) => {
    if (!window.confirm(`Delete member ${m.full_name} (${m.member_code})? This removes related records.`)) return;
    try {
      await memberService.remove(m.id);
      showToast('Member deleted', 'info');
      loadData();
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    }
  };

  const filtered = members.filter((m) => {
    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    const q = search.toLowerCase();
    const matchesQuery =
      !q ||
      m.full_name?.toLowerCase().includes(q) ||
      m.member_code?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q) ||
      m.phone?.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const handleExport = () => {
    exportToExcel(
      filtered.map((m) => ({
        Code: m.member_code,
        Name: m.full_name,
        Email: m.email,
        Phone: m.phone,
        Seat: m.seats?.seat_number || 'Unassigned',
        Status: m.status,
        Joined: m.joined_at,
      })),
      'Members',
      '24seven-members'
    );
  };

  if (loading) return <LoadingState label="Loading members directory..." />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Members Directory</h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage KYC documents, dedicated study seats, and active membership status
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button onClick={handleExport} className="btn-secondary">
            <Download className="w-4 h-4" /> Export XLSX
          </button>
          {canWrite && (
            <button onClick={openCreateModal} className="btn-primary">
              <UserPlus className="w-4 h-4" /> Register Member
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card-erp p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, email, or phone..."
            className="input-erp pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-erp sm:w-44"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState title="No members match your filter" subtitle="Register a new library member or clear filters." />
      ) : (
        <div className="card-erp overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/70 text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">Seat</th>
                  <th className="px-5 py-3.5">Latest Plan & Due</th>
                  <th className="px-5 py-3.5">KYC Docs</th>
                  <th className="px-5 py-3.5">Status</th>
                  {canWrite && <th className="px-5 py-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((m) => {
                  const latestMs = (m.memberships || [])[0];
                  return (
                    <tr key={m.id} className="hover:bg-slate-900/40">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {m.photo_url ? (
                            <img src={m.photo_url} alt={m.full_name} className="w-9 h-9 rounded-xl object-cover border border-slate-700" />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600/30 to-cyan-500/30 border border-cyan-500/30 flex items-center justify-center font-bold text-cyan-300">
                              {m.full_name?.[0]}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-slate-100 text-sm">{m.full_name}</p>
                            <p className="font-mono text-[11px] text-cyan-400">{m.member_code} • Joined {formatDate(m.joined_at)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-300 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-slate-500" /> {m.phone}
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-400">
                          <Mail className="w-3 h-3 text-slate-500" /> {m.email}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {m.seats ? (
                          <span className="font-mono px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            {m.seats.seat_number} ({m.seats.zone})
                          </span>
                        ) : (
                          <span className="text-slate-500">Flexi / Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {latestMs ? (
                          <div>
                            <p className="text-slate-200 font-medium">{latestMs.membership_plans?.name}</p>
                            <p className="text-[11px] text-slate-400">
                              Due:{' '}
                              <span className={Number(latestMs.due_amount) > 0 ? 'text-red-400 font-semibold' : 'text-emerald-400'}>
                                {formatCurrency(latestMs.due_amount)}
                              </span>
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-500">No active plan</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {m.id_proof_url ? (
                          <a
                            href={m.id_proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" /> Verified
                          </a>
                        ) : (
                          <span className="text-slate-500">{m.id_proof_type || 'Pending'}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`px-2.5 py-0.5 rounded-full border text-[11px] uppercase ${getStatusBadgeClass(m.status)}`}>
                          {m.status}
                        </span>
                      </td>
                      {canWrite && (
                        <td className="px-5 py-3.5 text-right space-x-2">
                          <button
                            onClick={() => openEditModal(m)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                            title="Edit Member"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(m)}
                              className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900 text-red-300"
                              title="Delete Member"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingMember ? `Edit Member — ${editingMember.member_code}` : 'Register New Member'}
        subtitle="Validated with Zod & backed by Supabase Storage"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Full Name *</label>
              <input {...register('full_name')} className="input-erp" placeholder="Rohan Verma" />
              {errors.full_name && <p className="text-xs text-red-400 mt-1">{String(errors.full_name.message)}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Email Address *</label>
              <input {...register('email')} type="email" className="input-erp" placeholder="rohan@example.com" />
              {errors.email && <p className="text-xs text-red-400 mt-1">{String(errors.email.message)}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Phone / WhatsApp *</label>
              <input {...register('phone')} className="input-erp" placeholder="+91 9876543210" />
              {errors.phone && <p className="text-xs text-red-400 mt-1">{String(errors.phone.message)}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Dedicated Seat (Optional)</label>
              <select {...register('assigned_seat_id')} className="input-erp">
                <option value="">Flexi / No Dedicated Seat</option>
                {seats
                  .filter((s) => s.status === 'available' || s.id === editingMember?.assigned_seat_id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.seat_number} — {s.zone} ({s.floor})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">ID Proof Type</label>
              <input {...register('id_proof_type')} className="input-erp" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
              <select {...register('status')} className="input-erp">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Emergency Contact</label>
              <input {...register('emergency_contact')} className="input-erp" placeholder="Guardian phone" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Address</label>
              <input {...register('address')} className="input-erp" placeholder="City / Sector" />
            </div>
          </div>

          {/* File Uploads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
              <label className="block text-xs font-medium text-slate-300 mb-2">Profile Photo (Storage)</label>
              <label className="btn-secondary w-full text-xs">
                <Upload className="w-3.5 h-3.5" />
                {uploadingField === 'photo' ? 'Uploading...' : photoUrl ? 'Change Photo' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'photo')}
                />
              </label>
              {photoUrl && <p className="text-[11px] text-emerald-400 mt-1.5 truncate">Uploaded ready</p>}
            </div>

            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
              <label className="block text-xs font-medium text-slate-300 mb-2">ID Proof Scan (Storage)</label>
              <label className="btn-secondary w-full text-xs">
                <Upload className="w-3.5 h-3.5" />
                {uploadingField === 'id' ? 'Uploading...' : idProofUrl ? 'Replace ID Proof' : 'Upload ID Proof'}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files?.[0], 'id')}
                />
              </label>
              {idProofUrl && <p className="text-[11px] text-emerald-400 mt-1.5 truncate">ID uploaded ready</p>}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" {...register('whatsapp_opt_in')} className="rounded border-slate-600" />
            Opt-in for WhatsApp & Email membership alerts
          </label>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? 'Saving...' : editingMember ? 'Save Changes' : 'Register Member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
