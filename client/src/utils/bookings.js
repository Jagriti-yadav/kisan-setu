export const bookingStatusLabels = {
  booked: 'Confirmed',
  in_queue: 'Arrived',
  called: 'In Progress',
  procured: 'Completed',
  cancelled: 'Cancelled',
  weighing: 'Weighing',
  quality_check: 'Quality Check',
  rejected: 'Rejected',
};

export const bookingStatusOptions = [
  { value: 'in_queue', label: bookingStatusLabels.in_queue },
  { value: 'called', label: bookingStatusLabels.called },
  { value: 'procured', label: bookingStatusLabels.procured },
  { value: 'cancelled', label: bookingStatusLabels.cancelled },
];

export const bookingStatusTransitions = {
  booked: ['in_queue', 'cancelled'],
  in_queue: ['called', 'cancelled'],
  called: ['procured', 'cancelled'],
};

export function relationId(value) {
  return value?._id || value || '';
}

export function decimalString(value) {
  return value?.$numberDecimal ?? value ?? '';
}

export function dateKey(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : '';
}

export function formatBookingDate(value, locale = 'en-IN') {
  return value
    ? new Date(value).toLocaleDateString(locale, { timeZone: 'UTC', dateStyle: 'medium' })
    : '—';
}

export function formatWaitTime(minutes, units = {
  minute: 'minute',
  minutes: 'minutes',
  hour: 'hour',
  hours: 'hours',
}) {
  if (minutes == null) return '—';
  const totalMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  if (!hours) return `${totalMinutes} ${totalMinutes === 1 ? units.minute : units.minutes}`;
  if (!remainingMinutes) return `${hours} ${hours === 1 ? units.hour : units.hours}`;
  return `${hours} ${hours === 1 ? units.hour : units.hours} ${remainingMinutes} ${remainingMinutes === 1 ? units.minute : units.minutes}`;
}

export function bookingPrefill(searchParams) {
  return {
    centreId: searchParams.get('centreId') || '',
    cropId: searchParams.get('cropId') || '',
    estimatedQuantity: searchParams.get('quantity') || '',
  };
}

export function recommendationBookingUrl({ centreId, cropId, quantity }) {
  const searchParams = new URLSearchParams({ centreId, cropId, quantity: String(quantity) });
  return `/dashboard/farmer/book?${searchParams.toString()}`;
}
