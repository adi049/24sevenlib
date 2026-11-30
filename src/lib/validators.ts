import { z } from 'zod';

export const memberSchema = z.object({
  full_name: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Valid email address is required'),
  phone: z.string().min(8, 'Phone number must be at least 8 digits'),
  whatsapp_opt_in: z.boolean().default(true),
  id_proof_type: z.string().min(2, 'ID Proof type is required'),
  address: z.string().optional().default(''),
  emergency_contact: z.string().optional().default(''),
  assigned_seat_id: z.string().optional().default(''),
  status: z.enum(['active', 'inactive', 'suspended']).default('active'),
});

export const membershipPlanSchema = z.object({
  name: z.string().min(2, 'Plan name is required'),
  code: z.string().min(2, 'Code is required').max(20),
  duration_days: z.coerce.number().int().min(1, 'Duration must be at least 1 day'),
  price: z.coerce.number().min(0, 'Price cannot be negative'),
  shift_type: z.enum(['24x7', 'day', 'night', 'weekend']),
  locker_included: z.boolean().default(false),
  description: z.string().optional().default(''),
});

export const enrollMembershipSchema = z.object({
  member_id: z.coerce.number().int().positive('Select a valid member'),
  plan_id: z.coerce.number().int().positive('Select a membership plan'),
  start_date: z.string().min(1, 'Start date is required'),
  discount_amount: z.coerce.number().min(0, 'Discount cannot be negative').default(0),
  initial_payment: z.coerce.number().min(0, 'Payment cannot be negative').default(0),
  payment_method: z.enum(['upi', 'card', 'cash', 'bank_transfer']).default('upi'),
  transaction_ref: z.string().optional().default(''),
  auto_renew: z.boolean().default(false),
  notes: z.string().optional().default(''),
});

export const paymentSchema = z.object({
  member_id: z.coerce.number().int().positive('Select a member'),
  payment_type: z.enum(['membership', 'locker', 'fine', 'deposit']),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_method: z.enum(['upi', 'card', 'cash', 'bank_transfer']),
  membership_id: z.string().optional().default(''),
  locker_allocation_id: z.string().optional().default(''),
  auto_allocate: z.boolean().default(true),
  transaction_ref: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

export const refundSchema = z.object({
  member_id: z.coerce.number().int().positive(),
  reference_payment_id: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive('Refund amount must be positive'),
  payment_method: z.enum(['upi', 'card', 'cash', 'bank_transfer']),
  notes: z.string().min(3, 'Provide a reason for this refund'),
});

export const lockerAllocateSchema = z.object({
  locker_id: z.coerce.number().int().positive('Select a locker'),
  member_id: z.coerce.number().int().positive('Select a member'),
  months: z.coerce.number().int().min(1).max(24),
  deposit_amount: z.coerce.number().min(0).default(0),
  paid_amount: z.coerce.number().min(0).default(0),
  payment_method: z.enum(['upi', 'card', 'cash', 'bank_transfer']).default('upi'),
});

export const notificationSchema = z.object({
  member_id: z.string().optional().default(''),
  title: z.string().min(3, 'Title is required'),
  message: z.string().min(5, 'Message must be at least 5 characters'),
  channels: z.array(z.enum(['in_app', 'email', 'whatsapp'])).min(1, 'Select at least one channel'),
});
