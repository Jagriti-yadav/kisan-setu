export const USER_ROLES = ['farmer', 'operator', 'super_admin'];

export const BOOKING_STATUSES = [
  'booked',
  'in_queue',
  'called',
  'weighing',
  'quality_check',
  'procured',
  'rejected',
  'cancelled',
];

export const BOOKING_STATUS_LABELS = {
  booked: 'Booked',
  in_queue: 'In Queue',
  called: 'Called',
  weighing: 'Weighing',
  quality_check: 'Quality Check',
  procured: 'Procured',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const ACTIVE_BOOKING_STATUSES = [
  'booked',
  'in_queue',
  'called',
  'weighing',
  'quality_check',
  'procured',
];

export const PAYMENT_STATUSES = ['pending', 'processing', 'paid', 'failed', 'reconciled'];

export const PAYMENT_METHODS = ['offline', 'cash', 'upi', 'neft'];

export const ASSIGNMENT_STATUSES = ['active', 'inactive'];

export const SLOT_STATUSES = ['open', 'full', 'closed', 'cancelled'];

export const PROFILE_COMPLETION_STATUSES = ['incomplete', 'partial', 'complete'];

export const CROP_UNITS = ['quintal', 'kilogram'];

export const QUALITY_GRADES = ['A', 'B', 'C', 'rejected'];

export const RATE_APPROVAL_STATUSES = ['pending', 'approved', 'rejected'];

export const NOTIFICATION_TYPES = ['booking', 'payment', 'complaint', 'system'];

export const IN_APP_STATUSES = ['unread', 'read'];

export const DELIVERY_STATUSES = ['pending', 'sent', 'failed', 'skipped'];

export const COMPLAINT_CATEGORIES = ['payment', 'weighment', 'quality', 'scheduling', 'staff', 'other'];

export const COMPLAINT_STATUSES = ['open', 'in_review', 'resolved', 'closed'];

export const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

export const CODE_PATTERN = /^[A-Z0-9-]{4,40}$/;
