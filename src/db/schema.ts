import { sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const orgTypeEnum = pgEnum('org_type', [
  'platform',
  'operator',
  'terminal_partner',
]);

export const userRoleEnum = pgEnum('user_role', [
  'passenger',
  'driver',
  'dispatcher',
  'operator_admin',
]);

export const hubTypeEnum = pgEnum('hub_type', [
  'terminal',
  'feeder',
  'restricted',
]);

export const vehicleStatusEnum = pgEnum('vehicle_status', [
  'active',
  'maintenance',
  'suspended',
]);

export const verificationStatusEnum = pgEnum('verification_status', [
  'pending',
  'verified',
  'suspended',
]);

export const tripStatusEnum = pgEnum('trip_status', [
  'scheduled',
  'boarding',
  'in_progress',
  'completed',
  'cancelled',
]);

export const bookingStatusEnum = pgEnum('booking_status', [
  'requested',
  'driver_accepted',
  'boarded',
  'completed',
  'cancelled',
  'no_show',
]);

export const pickupZoneStatusEnum = pgEnum('pickup_zone_status', [
  'not_shared',
  'inside_zone',
  'outside_zone',
  'stop_coords_missing',
]);

export const incidentStatusEnum = pgEnum('incident_status', [
  'open',
  'reviewing',
  'resolved',
]);

export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  orgType: orgTypeEnum('org_type').notNull().default('operator'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    organizationId: uuid('organization_id').references(() => organizations.id),
    email: text('email').notNull().default(''),
    phoneE164: text('phone_e164'),
    displayName: text('display_name').notNull().default('Commuter'),
    role: userRoleEnum('role').notNull().default('passenger'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_uid_uniq').on(table.uid),
    index('users_org_role_idx').on(table.organizationId, table.role),
  ]
);

export const corridors = pgTable(
  'corridors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    countryCode: text('country_code').notNull().default('NG'),
    active: boolean('active').notNull().default(true),
  },
  (table) => [uniqueIndex('corridors_slug_uniq').on(table.slug)]
);

export const stops = pgTable(
  'stops',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    corridorId: uuid('corridor_id')
      .notNull()
      .references(() => corridors.id),
    stopCode: text('stop_code').notNull(),
    name: text('name').notNull(),
    sequenceNo: integer('sequence_no').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    hubType: hubTypeEnum('hub_type').notNull().default('feeder'),
    terminalApproved: boolean('terminal_approved').notNull().default(false),
    boardingAllowed: boolean('boarding_allowed').notNull().default(false),
    alightingAllowed: boolean('alighting_allowed').notNull().default(false),
    approvalNote: text('approval_note').notNull().default(''),
    active: boolean('active').notNull().default(true),
  },
  (table) => [
    uniqueIndex('stops_corridor_code_uniq').on(table.corridorId, table.stopCode),
    index('stops_corridor_seq_idx').on(table.corridorId, table.sequenceNo),
  ]
);

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    registrationNumber: text('registration_number').notNull(),
    publicLabel: text('public_label').notNull(),
    makeModel: text('make_model').notNull(),
    capacity: integer('capacity').notNull(),
    status: vehicleStatusEnum('status').notNull().default('active'),
    vinLast6: text('vin_last6').notNull().default(''),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('vehicles_org_reg_uniq').on(
      table.organizationId,
      table.registrationNumber
    ),
  ]
);

export const driverProfiles = pgTable('driver_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  licenseLast6: text('license_last6').notNull().default(''),
  verificationStatus: verificationStatusEnum('verification_status')
    .notNull()
    .default('pending'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
});

export const trips = pgTable(
  'trips',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    corridorId: uuid('corridor_id')
      .notNull()
      .references(() => corridors.id),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id),
    driverUserId: uuid('driver_user_id')
      .notNull()
      .references(() => users.id),
    originStopId: uuid('origin_stop_id')
      .notNull()
      .references(() => stops.id),
    destinationStopId: uuid('destination_stop_id')
      .notNull()
      .references(() => stops.id),
    departureAt: timestamp('departure_at', { withTimezone: true }).notNull(),
    status: tripStatusEnum('status').notNull().default('scheduled'),
    fareMinor: integer('fare_minor').notNull(),
    currency: text('currency').notNull().default('NGN'),
    published: boolean('published').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('trips_corridor_dep_idx').on(table.corridorId, table.departureAt),
    index('trips_driver_status_idx').on(table.driverUserId, table.status),
  ]
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    passengerUserId: uuid('passenger_user_id')
      .notNull()
      .references(() => users.id),
    idempotencyKey: text('idempotency_key').notNull(),
    seatNumber: integer('seat_number').notNull(),
    pickupStopId: uuid('pickup_stop_id')
      .notNull()
      .references(() => stops.id),
    destinationStopId: uuid('destination_stop_id')
      .notNull()
      .references(() => stops.id),
    riderLatitude: doublePrecision('rider_latitude'),
    riderLongitude: doublePrecision('rider_longitude'),
    locationSharedAt: timestamp('location_shared_at', { withTimezone: true }),
    pickupZoneStatus: pickupZoneStatusEnum('pickup_zone_status')
      .notNull()
      .default('not_shared'),
    pinDigest: text('pin_digest').notNull(),
    pinFailedAttempts: integer('pin_failed_attempts').notNull().default(0),
    pinLockedAt: timestamp('pin_locked_at', { withTimezone: true }),
    pinReissuedAt: timestamp('pin_reissued_at', { withTimezone: true }),
    status: bookingStatusEnum('status').notNull().default('requested'),
    fareMinorSnapshot: integer('fare_minor_snapshot').notNull(),
    currency: text('currency').notNull().default('NGN'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    boardedAt: timestamp('boarded_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('bookings_passenger_idempotency_uniq').on(
      table.passengerUserId,
      table.idempotencyKey
    ),
    uniqueIndex('bookings_active_seat_uniq')
      .on(table.tripId, table.seatNumber)
      .where(sql`${table.status} IN ('requested', 'driver_accepted', 'boarded')`),
    index('bookings_trip_status_idx').on(table.tripId, table.status),
    index('bookings_passenger_status_idx').on(table.passengerUserId, table.status),
  ]
);

export const vehicleLocations = pgTable('vehicle_locations', {
  vehicleId: uuid('vehicle_id')
    .primaryKey()
    .references(() => vehicles.id),
  tripId: uuid('trip_id').references(() => trips.id),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  accuracyM: doublePrecision('accuracy_m'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id),
    bookingId: uuid('booking_id').references(() => bookings.id),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('notifications_recipient_created_idx').on(
      table.recipientUserId,
      table.createdAt
    ),
  ]
);

export const incidents = pgTable(
  'incidents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tripId: uuid('trip_id')
      .notNull()
      .references(() => trips.id),
    bookingId: uuid('booking_id').references(() => bookings.id),
    reporterUserId: uuid('reporter_user_id')
      .notNull()
      .references(() => users.id),
    incidentType: text('incident_type').notNull(),
    description: text('description').notNull(),
    status: incidentStatusEnum('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('incidents_trip_created_idx').on(table.tripId, table.createdAt)]
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    organizationId: uuid('organization_id').references(() => organizations.id),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    idempotencyKey: text('idempotency_key'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_events_org_created_idx').on(table.organizationId, table.createdAt),
    index('audit_events_entity_idx').on(table.entityType, table.entityId),
  ]
);
