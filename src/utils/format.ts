import type {
  BookingStatus,
  LocationFreshness,
  PickupZoneStatus,
  TripStatus,
} from '../types/mvp';

export function formatNairaFromMinor(minor: number, currency = 'NGN'): string {
  const major = Math.round(minor) / 100;
  if (currency !== 'NGN') {
    return `${currency} ${major.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
  }
  return `₦${major.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-NG', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatFreshnessLabel(freshness: LocationFreshness): string {
  if (freshness === 'fresh') return 'Fresh GPS (<2m)';
  if (freshness === 'stale') return 'Stale GPS (>2m)';
  return 'Location unavailable';
}

export function formatPickupZoneLabel(status: PickupZoneStatus): string {
  switch (status) {
    case 'inside_zone':
      return 'Within 150m of stop pin';
    case 'outside_zone':
      return 'Outside stop zone — move to approved bay';
    case 'stop_coords_missing':
      return 'Stop coordinates not yet surveyed';
    default:
      return 'Location not shared';
  }
}

export function formatBookingStatusLabel(status: BookingStatus): string {
  switch (status) {
    case 'requested':
      return 'Awaiting driver';
    case 'driver_accepted':
      return 'Driver accepted';
    case 'boarded':
      return 'Boarded';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'no_show':
      return 'No-show';
  }
}

export function formatTripStatusLabel(status: TripStatus): string {
  switch (status) {
    case 'scheduled':
      return 'Scheduled';
    case 'boarding':
      return 'Boarding';
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}
