import type { BookingStatus, TripStatus } from '../../types/mvp.ts';

export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = [
  'requested',
  'driver_accepted',
  'boarded',
];

export const ACTIVE_TRIP_STATUSES: readonly TripStatus[] = [
  'scheduled',
  'boarding',
  'in_progress',
];

export function allocateLowestFreeSeat(
  capacity: number,
  takenSeats: Iterable<number>
): number | null {
  if (!Number.isInteger(capacity) || capacity <= 0) return null;
  const occupied = new Set<number>(takenSeats);
  for (let seat = 1; seat <= capacity; seat += 1) {
    if (!occupied.has(seat)) {
      return seat;
    }
  }
  return null;
}

const ALLOWED_TRIP_TRANSITIONS: Record<TripStatus, readonly TripStatus[]> = {
  scheduled: ['boarding'],
  boarding: ['in_progress'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};

export function canTransitionTripStatus(
  current: TripStatus,
  next: TripStatus
): boolean {
  return ALLOWED_TRIP_TRANSITIONS[current].includes(next);
}

export function canCancelBooking(status: BookingStatus): boolean {
  return status === 'requested' || status === 'driver_accepted';
}

export function isStopWithinTripBounds(params: {
  pickupSeq: number;
  destinationSeq: number;
  tripOriginSeq: number;
  tripDestinationSeq: number;
}): { ok: true } | { ok: false; reason: string } {
  const { pickupSeq, destinationSeq, tripOriginSeq, tripDestinationSeq } = params;
  if (pickupSeq >= destinationSeq) {
    return { ok: false, reason: 'Pickup stop must come before destination stop.' };
  }
  if (pickupSeq < tripOriginSeq || destinationSeq > tripDestinationSeq) {
    return {
      ok: false,
      reason: 'Selected stops fall outside this trip route.',
    };
  }
  return { ok: true };
}

export function isStopPairAllowedForBooking(params: {
  demoMode: boolean;
  pickup: { name: string; boardingAllowed: boolean; terminalApproved: boolean; active: boolean };
  destination: { name: string; alightingAllowed: boolean; terminalApproved: boolean; active: boolean };
}): { ok: true } | { ok: false; reason: string } {
  const { demoMode, pickup, destination } = params;
  if (!pickup.active || !destination.active) {
    return { ok: false, reason: 'One of the selected stops is inactive.' };
  }
  if (!demoMode) {
    if (!pickup.terminalApproved || !pickup.boardingAllowed) {
      return {
        ok: false,
        reason: `${pickup.name} is not approved for live boarding.`,
      };
    }
    if (!destination.terminalApproved || !destination.alightingAllowed) {
      return {
        ok: false,
        reason: `${destination.name} is not approved for live alighting.`,
      };
    }
  }
  return { ok: true };
}

export function nairaToMinor(fareNaira: number): number {
  return Math.round(fareNaira * 100);
}
