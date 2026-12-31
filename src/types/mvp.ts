export type UserRole = 'passenger' | 'driver' | 'dispatcher' | 'operator_admin';

export type HubType = 'terminal' | 'feeder' | 'restricted';

export type TripStatus =
  | 'scheduled'
  | 'boarding'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type BookingStatus =
  | 'requested'
  | 'driver_accepted'
  | 'boarded'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type PickupZoneStatus =
  | 'not_shared'
  | 'inside_zone'
  | 'outside_zone'
  | 'stop_coords_missing';

export type LocationFreshness = 'fresh' | 'stale' | 'unavailable';

export interface AppUser {
  id: string;
  email: string;
  phoneE164: string | null;
  displayName: string;
  role: UserRole;
  organizationId: string | null;
  active: boolean;
}

export interface CorridorStopDTO {
  id: string;
  corridorId: string;
  stopCode: string;
  name: string;
  sequenceNo: number;
  latitude: number | null;
  longitude: number | null;
  hubType: HubType;
  terminalApproved: boolean;
  boardingAllowed: boolean;
  alightingAllowed: boolean;
  approvalNote: string;
  active: boolean;
}

export interface NearbyTripDTO {
  id: string;
  departureAt: string;
  status: TripStatus;
  fareMinor: number;
  currency: string;
  originStopId: string;
  originStopName: string;
  destinationStopId: string;
  destinationStopName: string;
  vehicleLabel: string;
  plateNumber: string;
  makeModel: string;
  capacity: number;
  seatsAvailable: number;
  driverName: string;
  distanceKm: number | null;
  distanceBasis: 'fresh_vehicle_gps' | 'stop_pin' | 'unavailable';
  locationFreshness: LocationFreshness;
  vehicleLocation: {
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    recordedAt: string;
  } | null;
  bookable: boolean;
  unavailableReason: string | null;
}

export interface BookingDTO {
  id: string;
  tripId: string;
  seatNumber: number;
  status: BookingStatus;
  fareMinorSnapshot: number;
  currency: string;
  pickupStopId: string;
  pickupStopName: string;
  destinationStopId: string;
  destinationStopName: string;
  departureAt: string;
  tripStatus: TripStatus;
  vehicleLabel: string;
  plateNumber: string;
  driverName: string;
  riderLatitude: number | null;
  riderLongitude: number | null;
  locationSharedAt: string | null;
  pickupZoneStatus: PickupZoneStatus;
  pinFailedAttempts: number;
  pinLockedAt: string | null;
  pinReissuedAt: string | null;
  acceptedAt: string | null;
  boardedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  boardingPin?: string;
  pinRecoveryRequired?: boolean;
}

export interface DriverBookingDTO {
  id: string;
  tripId: string;
  passengerName: string;
  seatNumber: number;
  status: BookingStatus;
  pickupStopId: string;
  pickupStopName: string;
  destinationStopId: string;
  destinationStopName: string;
  riderLatitude: number | null;
  riderLongitude: number | null;
  locationSharedAt: string | null;
  pickupZoneStatus: PickupZoneStatus;
  pinFailedAttempts: number;
  pinLockedAt: string | null;
  acceptedAt: string | null;
  boardedAt: string | null;
  createdAt: string;
}

export interface DriverTripDTO {
  id: string;
  originStopId: string;
  originStopName: string;
  destinationStopId: string;
  destinationStopName: string;
  departureAt: string;
  status: TripStatus;
  fareMinor: number;
  currency: string;
  vehicleId: string;
  vehicleLabel: string;
  plateNumber: string;
  capacity: number;
  latestLocation: {
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    recordedAt: string;
    freshness: LocationFreshness;
  } | null;
  bookings: DriverBookingDTO[];
}

export interface DispatchTripRow {
  id: string;
  originStopName: string;
  destinationStopName: string;
  departureAt: string;
  status: TripStatus;
  fareMinor: number;
  currency: string;
  published: boolean;
  vehicleLabel: string;
  plateNumber: string;
  capacity: number;
  driverName: string;
  activeBookings: number;
  boardedCount: number;
}

export interface DispatchBookingRow {
  id: string;
  tripId: string;
  passengerName: string;
  seatNumber: number;
  pickupStopName: string;
  destinationStopName: string;
  status: BookingStatus;
  pickupZoneStatus: PickupZoneStatus;
  fareMinorSnapshot: number;
  currency: string;
  createdAt: string;
}

export interface IncidentDTO {
  id: string;
  tripId: string;
  bookingId: string | null;
  incidentType: string;
  description: string;
  status: 'open' | 'reviewing' | 'resolved';
  reporterName: string;
  createdAt: string;
}

export interface AuditEventDTO {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export interface DispatchOverviewDTO {
  demoMode: boolean;
  trips: DispatchTripRow[];
  bookings: DispatchBookingRow[];
  stops: CorridorStopDTO[];
  incidents: IncidentDTO[];
  auditEvents: AuditEventDTO[];
}

export interface DispatchFleetDTO {
  vehicles: Array<{
    id: string;
    registrationNumber: string;
    publicLabel: string;
    makeModel: string;
    capacity: number;
    status: string;
    verifiedAt: string | null;
  }>;
  drivers: Array<{
    id: string;
    displayName: string;
    email: string;
    verificationStatus: string;
    verifiedAt: string | null;
  }>;
}

export interface NotificationDTO {
  id: string;
  bookingId: string | null;
  eventType: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}
