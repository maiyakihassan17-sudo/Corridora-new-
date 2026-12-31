import dotenv from 'dotenv';
dotenv.config();

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

import { db, pool } from './src/db/index.ts';
import {
  auditEvents,
  bookings,
  driverProfiles,
  incidents,
  notifications,
  stops,
  trips,
  users,
  vehicleLocations,
  vehicles,
} from './src/db/schema.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { ensureSeedData } from './src/server/seed.ts';
import { getOrCreateUserFromToken, updateUserProfile } from './src/server/users.ts';
import {
  computePinDigest,
  generateBoardingPin,
  PIN_MAX_ATTEMPTS,
  PIN_REISSUE_COOLDOWN_MS,
  verifyPinDigest,
} from './src/server/domain/crypto.ts';
import {
  evaluatePickupZone,
  getLocationFreshness,
  haversineDistanceKm,
  isValidCoordinate,
} from './src/server/domain/geo.ts';
import {
  ACTIVE_BOOKING_STATUSES,
  ACTIVE_TRIP_STATUSES,
  allocateLowestFreeSeat,
  canCancelBooking,
  canTransitionTripStatus,
  isStopPairAllowedForBooking,
  isStopWithinTripBounds,
  nairaToMinor,
} from './src/server/domain/rules.ts';
import type { AppUser, NearbyTripDTO, UserRole } from './src/types/mvp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] ?? 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

function isDemoMode(): boolean {
  return process.env['DEMO_MODE'] !== 'false';
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const uuidSchema = z.string().uuid('Invalid identifier format.');

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  phoneE164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'Enter phone in international format, e.g. +2348012345678.')
    .nullable()
    .optional(),
});

const createBookingSchema = z.object({
  tripId: uuidSchema,
  pickupStopId: uuidSchema,
  destinationStopId: uuidSchema,
  riderLatitude: z.number().min(-90).max(90).optional(),
  riderLongitude: z.number().min(-180).max(180).optional(),
});

const locationUpdateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(10000).optional(),
});

const boardSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits.'),
});

const tripStatusSchema = z.object({
  status: z.enum(['boarding', 'in_progress', 'completed']),
});

const createTripSchema = z.object({
  vehicleId: uuidSchema,
  driverUserId: uuidSchema,
  originStopId: uuidSchema,
  destinationStopId: uuidSchema,
  departureAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
  fareNaira: z.number().int().min(100).max(100_000),
});

const stopApprovalSchema = z.object({
  hubType: z.enum(['terminal', 'feeder', 'restricted']),
  terminalApproved: z.boolean(),
  boardingAllowed: z.boolean(),
  alightingAllowed: z.boolean(),
  approvalNote: z
    .string()
    .trim()
    .min(10, 'Provide a clear approval note (at least 10 characters).')
    .max(500),
});

const incidentSchema = z.object({
  tripId: uuidSchema,
  bookingId: uuidSchema.optional(),
  incidentType: z.enum([
    'service_issue',
    'vehicle_issue',
    'stop_access',
    'safety_concern',
    'other',
  ]),
  description: z.string().trim().min(5).max(1000),
});

const demoRoleSchema = z.object({
  role: z.enum(['passenger', 'driver', 'dispatcher']),
});

function firstIssueMessage(err: z.ZodError): string {
  return err.issues[0]?.message ?? 'Invalid request data.';
}

function handleRouteError(res: Response, error: unknown, fallback: string): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
}

async function resolveCurrentUser(req: AuthRequest): Promise<AppUser> {
  const token = req.authToken;
  if (!token) {
    throw new HttpError(401, 'Authentication required.');
  }
  const { organizationId } = await ensureSeedData();
  return getOrCreateUserFromToken({
    uid: token.uid,
    email: token.email,
    name: typeof token['name'] === 'string' ? token['name'] : undefined,
    defaultOrganizationId: organizationId,
  });
}

function requireRole(user: AppUser, allowed: readonly UserRole[]): void {
  if (!allowed.includes(user.role)) {
    throw new HttpError(403, 'You do not have permission for this action.');
  }
}

async function writeAuditEvent(params: {
  tx?: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
  actorUserId: string;
  organizationId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  idempotencyKey?: string | null;
  metadataJson?: Record<string, unknown>;
}): Promise<void> {
  const executor = params.tx ?? db;
  await executor.insert(auditEvents).values({
    actorUserId: params.actorUserId,
    organizationId: params.organizationId,
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    idempotencyKey: params.idempotencyKey ?? null,
    metadataJson: params.metadataJson ?? {},
  });
}

async function buildApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      contentSecurityPolicy: IS_PROD
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'", 'https://apis.google.com'],
              connectSrc: [
                "'self'",
                'https://identitytoolkit.googleapis.com',
                'https://securetoken.googleapis.com',
                'https://*.tile.openstreetmap.org',
              ],
              imgSrc: [
                "'self'",
                'data:',
                'blob:',
                'https://*.tile.openstreetmap.org',
                'https://lh3.googleusercontent.com',
              ],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              frameSrc: [
                "'self'",
                'https://*.firebaseapp.com',
                'https://accounts.google.com',
              ],
            },
          }
        : false,
    })
  );

  // Strict CORS allowlist for API requests
  const allowedOrigins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  const appUrl = process.env['APP_URL'];
  if (appUrl && appUrl.startsWith('http')) {
    try {
      allowedOrigins.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.has(origin) || origin.endsWith('.run.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization,Content-Type,Idempotency-Key'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: { error: 'Too many requests. Please slow down.' },
  });
  const sensitiveWriteLimiter = rateLimit({
    windowMs: 60_000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: { error: 'Rate limit exceeded for sensitive action. Try again shortly.' },
  });
  app.use('/api', apiLimiter);

  // Health check (only probes DB when explicitly hit, never at boot)
  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, database: 'connected', demoMode: isDemoMode() });
    } catch (error) {
      console.error('Health check database failure:', error);
      res.status(503).json({ ok: false, database: 'unavailable', demoMode: isDemoMode() });
    }
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json({
      demoMode: isDemoMode(),
      paymentDisclaimer:
        'Pay operator directly — Corridora does not process payments in this MVP.',
      emergencyDisclaimer:
        'Incident reports create an internal record only and do not contact emergency services.',
    });
  });

  // Identity
  app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveCurrentUser(req);
      res.json({ user, demoMode: isDemoMode() });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load your account.');
    }
  });

  app.post('/api/me/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = profileUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new HttpError(400, firstIssueMessage(parsed.error));
      }
      const user = await resolveCurrentUser(req);
      const updated = await updateUserProfile(user.id, parsed.data);
      res.json({ user: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update your profile.');
    }
  });

  // DEMO_MODE-only role switcher so a single tester can walk through Commuter, Driver, and Dispatch
  app.post(
    '/api/demo/switch-role',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        if (!isDemoMode()) {
          throw new HttpError(403, 'Demo role switching is disabled in live mode.');
        }
        const parsed = demoRoleSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new HttpError(400, firstIssueMessage(parsed.error));
        }
        const { organizationId } = await ensureSeedData();
        const currentUser = await resolveCurrentUser(req);
        const targetRole = parsed.data.role;

        const [updated] = await db
          .update(users)
          .set({ role: targetRole, organizationId })
          .where(eq(users.id, currentUser.id))
          .returning();

        // When entering Driver demo mode, ensure this user has a verified driver profile
        // and owns an active demo trip so Driver workflows are immediately testable.
        if (targetRole === 'driver') {
          await db
            .insert(driverProfiles)
            .values({
              userId: currentUser.id,
              licenseLast6: 'DEMO01',
              verificationStatus: 'verified',
              verifiedAt: new Date(),
            })
            .onConflictDoNothing({ target: driverProfiles.userId });

          const assigned = await db
            .select({ id: trips.id })
            .from(trips)
            .where(
              and(
                eq(trips.driverUserId, currentUser.id),
                inArray(trips.status, [...ACTIVE_TRIP_STATUSES])
              )
            )
            .limit(1);

          if (assigned.length === 0) {
            const [firstActiveTrip] = await db
              .select({ id: trips.id })
              .from(trips)
              .where(
                and(
                  eq(trips.organizationId, organizationId),
                  inArray(trips.status, ['scheduled', 'boarding'])
                )
              )
              .orderBy(trips.departureAt)
              .limit(1);

            if (firstActiveTrip) {
              await db
                .update(trips)
                .set({ driverUserId: currentUser.id })
                .where(eq(trips.id, firstActiveTrip.id));
            }
          }
        }

        await writeAuditEvent({
          actorUserId: currentUser.id,
          organizationId,
          entityType: 'user',
          entityId: currentUser.id,
          action: 'demo_role_switched',
          metadataJson: { fromRole: currentUser.role, toRole: targetRole },
        });

        res.json({
          user: {
            id: updated.id,
            email: updated.email,
            phoneE164: updated.phoneE164,
            displayName: updated.displayName,
            role: updated.role,
            organizationId: updated.organizationId,
            active: updated.active,
          },
          demoMode: true,
        });
      } catch (error) {
        handleRouteError(res, error, 'Unable to switch demo role.');
      }
    }
  );

  // Stops registry
  app.get('/api/stops', requireAuth, async (_req: AuthRequest, res: Response) => {
    try {
      const { corridorId } = await ensureSeedData();
      const rows = await db
        .select()
        .from(stops)
        .where(and(eq(stops.corridorId, corridorId), eq(stops.active, true)))
        .orderBy(stops.sequenceNo);
      res.json({ stops: rows, demoMode: isDemoMode() });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load corridor stops.');
    }
  });

  // Nearby trips discovery (max 3 returned)
  app.get('/api/trips/nearby', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const pickupStopIdRaw = String(req.query['pickupStopId'] ?? '');
      const destStopIdRaw = String(req.query['destinationStopId'] ?? '');
      const latRaw = req.query['lat'];
      const lngRaw = req.query['lng'];

      const pickupParse = uuidSchema.safeParse(pickupStopIdRaw);
      const destParse = uuidSchema.safeParse(destStopIdRaw);
      if (!pickupParse.success || !destParse.success) {
        throw new HttpError(400, 'Select both pickup and destination stops.');
      }

      const riderLat = latRaw !== undefined && latRaw !== '' ? Number(latRaw) : null;
      const riderLng = lngRaw !== undefined && lngRaw !== '' ? Number(lngRaw) : null;
      const hasValidRiderCoords =
        riderLat !== null && riderLng !== null && isValidCoordinate(riderLat, riderLng);

      const { corridorId } = await ensureSeedData();
      const demo = isDemoMode();

      const allStops = await db
        .select()
        .from(stops)
        .where(eq(stops.corridorId, corridorId));
      const stopMap = new Map(allStops.map((s) => [s.id, s]));

      const pickupStop = stopMap.get(pickupParse.data);
      const destStop = stopMap.get(destParse.data);
      if (!pickupStop || !destStop) {
        throw new HttpError(404, 'Selected stop not found on Corridor 1.');
      }
      if (pickupStop.sequenceNo >= destStop.sequenceNo) {
        throw new HttpError(400, 'Pickup stop must come before destination stop.');
      }

      const stopApprovalCheck = isStopPairAllowedForBooking({
        demoMode: demo,
        pickup: pickupStop,
        destination: destStop,
      });

      const candidateTrips = await db
        .select({
          trip: trips,
          vehicle: vehicles,
          driver: users,
          loc: vehicleLocations,
        })
        .from(trips)
        .innerJoin(vehicles, eq(trips.vehicleId, vehicles.id))
        .innerJoin(users, eq(trips.driverUserId, users.id))
        .leftJoin(vehicleLocations, eq(vehicleLocations.vehicleId, vehicles.id))
        .where(
          and(
            eq(trips.corridorId, corridorId),
            eq(trips.published, true),
            inArray(trips.status, ['scheduled', 'boarding'])
          )
        )
        .orderBy(trips.departureAt);

      if (candidateTrips.length === 0) {
        res.json({ trips: [], demoMode: demo });
        return;
      }

      const tripIds = candidateTrips.map((row) => row.trip.id);
      const activeCountsRows = await db
        .select({
          tripId: bookings.tripId,
          count: sql<number>`count(*)::int`,
        })
        .from(bookings)
        .where(
          and(
            inArray(bookings.tripId, tripIds),
            inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES])
          )
        )
        .groupBy(bookings.tripId);

      const takenByTrip = new Map(activeCountsRows.map((r) => [r.tripId, r.count]));
      const nowMs = Date.now();

      const results: NearbyTripDTO[] = [];
      for (const row of candidateTrips) {
        const originStop = stopMap.get(row.trip.originStopId);
        const endStop = stopMap.get(row.trip.destinationStopId);
        if (!originStop || !endStop) continue;

        const boundsCheck = isStopWithinTripBounds({
          pickupSeq: pickupStop.sequenceNo,
          destinationSeq: destStop.sequenceNo,
          tripOriginSeq: originStop.sequenceNo,
          tripDestinationSeq: endStop.sequenceNo,
        });
        if (!boundsCheck.ok) continue;

        const taken = takenByTrip.get(row.trip.id) ?? 0;
        const seatsAvailable = Math.max(0, row.vehicle.capacity - taken);
        const freshness = getLocationFreshness(row.loc?.recordedAt, nowMs);

        let distanceKm: number | null = null;
        let distanceBasis: NearbyTripDTO['distanceBasis'] = 'unavailable';

        if (hasValidRiderCoords && riderLat !== null && riderLng !== null) {
          if (freshness === 'fresh' && row.loc) {
            distanceKm = Number(
              haversineDistanceKm(
                riderLat,
                riderLng,
                row.loc.latitude,
                row.loc.longitude
              ).toFixed(2)
            );
            distanceBasis = 'fresh_vehicle_gps';
          } else if (pickupStop.latitude !== null && pickupStop.longitude !== null) {
            distanceKm = Number(
              haversineDistanceKm(
                riderLat,
                riderLng,
                pickupStop.latitude,
                pickupStop.longitude
              ).toFixed(2)
            );
            distanceBasis = 'stop_pin';
          }
        }

        let bookable = true;
        let unavailableReason: string | null = null;
        if (!stopApprovalCheck.ok) {
          bookable = false;
          unavailableReason = stopApprovalCheck.reason;
        } else if (seatsAvailable <= 0) {
          bookable = false;
          unavailableReason = 'No seats remaining on this departure.';
        }

        results.push({
          id: row.trip.id,
          departureAt: row.trip.departureAt.toISOString(),
          status: row.trip.status,
          fareMinor: row.trip.fareMinor,
          currency: row.trip.currency,
          originStopId: originStop.id,
          originStopName: originStop.name,
          destinationStopId: endStop.id,
          destinationStopName: endStop.name,
          vehicleLabel: row.vehicle.publicLabel,
          plateNumber: row.vehicle.registrationNumber,
          makeModel: row.vehicle.makeModel,
          capacity: row.vehicle.capacity,
          seatsAvailable,
          driverName: row.driver.displayName,
          distanceKm,
          distanceBasis,
          locationFreshness: freshness,
          vehicleLocation: row.loc
            ? {
                latitude: row.loc.latitude,
                longitude: row.loc.longitude,
                accuracyM: row.loc.accuracyM,
                recordedAt: row.loc.recordedAt.toISOString(),
              }
            : null,
          bookable,
          unavailableReason,
        });
      }

      results.sort((a, b) => {
        if (a.distanceBasis === 'fresh_vehicle_gps' && b.distanceBasis !== 'fresh_vehicle_gps') {
          return -1;
        }
        if (b.distanceBasis === 'fresh_vehicle_gps' && a.distanceBasis !== 'fresh_vehicle_gps') {
          return 1;
        }
        if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
          return a.distanceKm - b.distanceKm;
        }
        return Date.parse(a.departureAt) - Date.parse(b.departureAt);
      });

      res.json({ trips: results.slice(0, 3), demoMode: demo });
    } catch (error) {
      handleRouteError(res, error, 'Unable to search departures right now.');
    }
  });

  // Create booking (transactional seat lock + idempotency + HMAC PIN)
  app.post(
    '/api/bookings',
    sensitiveWriteLimiter,
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const idempotencyKeyRaw = req.header('Idempotency-Key')?.trim() ?? '';
        const idemParse = z.string().min(8).max(128).safeParse(idempotencyKeyRaw);
        if (!idemParse.success) {
          throw new HttpError(400, 'A valid Idempotency-Key header is required.');
        }
        const idempotencyKey = idemParse.data;

        const parsed = createBookingSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new HttpError(400, firstIssueMessage(parsed.error));
        }

        const user = await resolveCurrentUser(req);
        const demo = isDemoMode();
        const { tripId, pickupStopId, destinationStopId, riderLatitude, riderLongitude } =
          parsed.data;

        if (
          (riderLatitude !== undefined && riderLongitude === undefined) ||
          (riderLatitude === undefined && riderLongitude !== undefined)
        ) {
          throw new HttpError(400, 'Provide both latitude and longitude when sharing location.');
        }

        const result = await db.transaction(async (tx) => {
          // 1. Check passenger + idempotency key
          const [existing] = await tx
            .select()
            .from(bookings)
            .where(
              and(
                eq(bookings.passengerUserId, user.id),
                eq(bookings.idempotencyKey, idempotencyKey)
              )
            )
            .limit(1);

          if (existing) {
            return { booking: existing, created: false, rawPin: undefined as string | undefined };
          }

          // 2. Lock trip row FOR UPDATE
          const [trip] = await tx
            .select()
            .from(trips)
            .where(eq(trips.id, tripId))
            .for('update')
            .limit(1);

          if (!trip || !trip.published) {
            throw new HttpError(404, 'Selected departure is no longer available.');
          }
          if (trip.status !== 'scheduled' && trip.status !== 'boarding') {
            throw new HttpError(409, 'This departure is no longer accepting bookings.');
          }

          const [vehicle] = await tx
            .select()
            .from(vehicles)
            .where(eq(vehicles.id, trip.vehicleId))
            .limit(1);
          if (!vehicle || vehicle.status !== 'active') {
            throw new HttpError(409, 'Assigned vehicle is not currently active.');
          }

          // 3. Validate stops & permissions
          const stopRows = await tx
            .select()
            .from(stops)
            .where(eq(stops.corridorId, trip.corridorId));
          const stopMap = new Map(stopRows.map((s) => [s.id, s]));

          const originStop = stopMap.get(trip.originStopId);
          const tripEndStop = stopMap.get(trip.destinationStopId);
          const pickupStop = stopMap.get(pickupStopId);
          const destStop = stopMap.get(destinationStopId);

          if (!originStop || !tripEndStop || !pickupStop || !destStop) {
            throw new HttpError(400, 'Invalid corridor stop selection.');
          }

          const boundsCheck = isStopWithinTripBounds({
            pickupSeq: pickupStop.sequenceNo,
            destinationSeq: destStop.sequenceNo,
            tripOriginSeq: originStop.sequenceNo,
            tripDestinationSeq: tripEndStop.sequenceNo,
          });
          if (!boundsCheck.ok) {
            throw new HttpError(400, boundsCheck.reason);
          }

          const stopApproval = isStopPairAllowedForBooking({
            demoMode: demo,
            pickup: pickupStop,
            destination: destStop,
          });
          if (!stopApproval.ok) {
            throw new HttpError(403, stopApproval.reason);
          }

          // 4. Allocate lowest free seat
          const occupiedRows = await tx
            .select({ seatNumber: bookings.seatNumber })
            .from(bookings)
            .where(
              and(
                eq(bookings.tripId, trip.id),
                inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES])
              )
            );
          const seatNumber = allocateLowestFreeSeat(
            vehicle.capacity,
            occupiedRows.map((r) => r.seatNumber)
          );
          if (seatNumber === null) {
            throw new HttpError(409, 'This departure is now full.');
          }

          // 5. Evaluate optional consented pickup location
          const zoneStatus = evaluatePickupZone(
            riderLatitude,
            riderLongitude,
            pickupStop.latitude,
            pickupStop.longitude
          );

          // 6. Insert booking with temporary placeholder digest, then bind real HMAC to booking.id
          const rawPin = generateBoardingPin();
          const [inserted] = await tx
            .insert(bookings)
            .values({
              tripId: trip.id,
              passengerUserId: user.id,
              idempotencyKey,
              seatNumber,
              pickupStopId: pickupStop.id,
              destinationStopId: destStop.id,
              riderLatitude: riderLatitude ?? null,
              riderLongitude: riderLongitude ?? null,
              locationSharedAt: riderLatitude !== undefined ? new Date() : null,
              pickupZoneStatus: zoneStatus,
              pinDigest: 'pending',
              status: 'requested',
              fareMinorSnapshot: trip.fareMinor,
              currency: trip.currency,
            })
            .returning();

          const pinDigest = computePinDigest(inserted.id, rawPin);
          const [booking] = await tx
            .update(bookings)
            .set({ pinDigest })
            .where(eq(bookings.id, inserted.id))
            .returning();

          // 7. Notify assigned driver
          await tx.insert(notifications).values({
            recipientUserId: trip.driverUserId,
            bookingId: booking.id,
            eventType: 'booking_requested',
            title: `New pickup request · Seat ${seatNumber}`,
            body: `${user.displayName} requested pickup at ${pickupStop.name} to ${destStop.name}.`,
          });

          // 8. Audit event
          await writeAuditEvent({
            tx,
            actorUserId: user.id,
            organizationId: trip.organizationId,
            entityType: 'booking',
            entityId: booking.id,
            action: 'booking_created',
            idempotencyKey,
            metadataJson: {
              tripId: trip.id,
              seatNumber,
              pickupStopId: pickupStop.id,
              destinationStopId: destStop.id,
              pickupZoneStatus: zoneStatus,
              demoMode: demo,
            },
          });

          return { booking, created: true, rawPin };
        });

        const formatted = await hydratePassengerBooking(result.booking.id);
        res.status(result.created ? 201 : 200).json({
          booking: {
            ...formatted,
            boardingPin: result.created ? result.rawPin : undefined,
            pinRecoveryRequired: !result.created,
          },
          idempotentReplay: !result.created,
        });
      } catch (error) {
        handleRouteError(res, error, 'Unable to reserve a seat right now.');
      }
    }
  );

  async function hydratePassengerBooking(bookingId: string) {
    const [row] = await db
      .select({
        b: bookings,
        t: trips,
        v: vehicles,
        d: users,
      })
      .from(bookings)
      .innerJoin(trips, eq(bookings.tripId, trips.id))
      .innerJoin(vehicles, eq(trips.vehicleId, vehicles.id))
      .innerJoin(users, eq(trips.driverUserId, users.id))
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!row) {
      throw new HttpError(404, 'Booking not found.');
    }

    const stopRows = await db
      .select({ id: stops.id, name: stops.name })
      .from(stops)
      .where(inArray(stops.id, [row.b.pickupStopId, row.b.destinationStopId]));
    const stopName = new Map(stopRows.map((s) => [s.id, s.name]));

    return {
      id: row.b.id,
      tripId: row.b.tripId,
      seatNumber: row.b.seatNumber,
      status: row.b.status,
      fareMinorSnapshot: row.b.fareMinorSnapshot,
      currency: row.b.currency,
      pickupStopId: row.b.pickupStopId,
      pickupStopName: stopName.get(row.b.pickupStopId) ?? 'Unknown stop',
      destinationStopId: row.b.destinationStopId,
      destinationStopName: stopName.get(row.b.destinationStopId) ?? 'Unknown stop',
      departureAt: row.t.departureAt.toISOString(),
      tripStatus: row.t.status,
      vehicleLabel: row.v.publicLabel,
      plateNumber: row.v.registrationNumber,
      driverName: row.d.displayName,
      riderLatitude: row.b.riderLatitude,
      riderLongitude: row.b.riderLongitude,
      locationSharedAt: row.b.locationSharedAt?.toISOString() ?? null,
      pickupZoneStatus: row.b.pickupZoneStatus,
      pinFailedAttempts: row.b.pinFailedAttempts,
      pinLockedAt: row.b.pinLockedAt?.toISOString() ?? null,
      pinReissuedAt: row.b.pinReissuedAt?.toISOString() ?? null,
      acceptedAt: row.b.acceptedAt?.toISOString() ?? null,
      boardedAt: row.b.boardedAt?.toISOString() ?? null,
      completedAt: row.b.completedAt?.toISOString() ?? null,
      cancelledAt: row.b.cancelledAt?.toISOString() ?? null,
      createdAt: row.b.createdAt.toISOString(),
    };
  }

  app.get('/api/bookings/mine', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveCurrentUser(req);
      const rows = await db
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.passengerUserId, user.id),
            inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES])
          )
        )
        .orderBy(desc(bookings.createdAt))
        .limit(10);

      const hydrated = await Promise.all(rows.map((r) => hydratePassengerBooking(r.id)));
      res.json({ bookings: hydrated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load your bookings.');
    }
  });

  app.post(
    '/api/bookings/:id/location',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bookingIdParse = uuidSchema.safeParse(req.params['id']);
        const bodyParse = locationUpdateSchema.safeParse(req.body);
        if (!bookingIdParse.success) throw new HttpError(400, 'Invalid booking ID.');
        if (!bodyParse.success) throw new HttpError(400, firstIssueMessage(bodyParse.error));

        const user = await resolveCurrentUser(req);
        const [booking] = await db
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.id, bookingIdParse.data),
              eq(bookings.passengerUserId, user.id)
            )
          )
          .limit(1);

        if (!booking) throw new HttpError(404, 'Booking not found.');
        if (booking.status !== 'requested' && booking.status !== 'driver_accepted') {
          throw new HttpError(409, 'Location can only be updated before boarding.');
        }

        const [pickupStop] = await db
          .select()
          .from(stops)
          .where(eq(stops.id, booking.pickupStopId))
          .limit(1);

        const zoneStatus = evaluatePickupZone(
          bodyParse.data.latitude,
          bodyParse.data.longitude,
          pickupStop?.latitude,
          pickupStop?.longitude
        );

        await db
          .update(bookings)
          .set({
            riderLatitude: bodyParse.data.latitude,
            riderLongitude: bodyParse.data.longitude,
            locationSharedAt: new Date(),
            pickupZoneStatus: zoneStatus,
            updatedAt: new Date(),
          })
          .where(eq(bookings.id, booking.id));

        const hydrated = await hydratePassengerBooking(booking.id);
        res.json({ booking: hydrated });
      } catch (error) {
        handleRouteError(res, error, 'Unable to share pickup location.');
      }
    }
  );

  app.post(
    '/api/bookings/:id/cancel',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bookingIdParse = uuidSchema.safeParse(req.params['id']);
        if (!bookingIdParse.success) throw new HttpError(400, 'Invalid booking ID.');

        const user = await resolveCurrentUser(req);

        await db.transaction(async (tx) => {
          const [booking] = await tx
            .select()
            .from(bookings)
            .where(
              and(
                eq(bookings.id, bookingIdParse.data),
                eq(bookings.passengerUserId, user.id)
              )
            )
            .for('update')
            .limit(1);

          if (!booking) throw new HttpError(404, 'Booking not found.');
          if (!canCancelBooking(booking.status)) {
            throw new HttpError(409, 'This booking can no longer be cancelled.');
          }

          await tx
            .update(bookings)
            .set({ status: 'cancelled', cancelledAt: new Date(), updatedAt: new Date() })
            .where(eq(bookings.id, booking.id));

          const [trip] = await tx
            .select()
            .from(trips)
            .where(eq(trips.id, booking.tripId))
            .limit(1);

          if (trip) {
            await tx.insert(notifications).values({
              recipientUserId: trip.driverUserId,
              bookingId: booking.id,
              eventType: 'booking_cancelled',
              title: `Pickup cancelled · Seat ${booking.seatNumber}`,
              body: `${user.displayName} cancelled their reservation. Seat ${booking.seatNumber} is open again.`,
            });

            await writeAuditEvent({
              tx,
              actorUserId: user.id,
              organizationId: trip.organizationId,
              entityType: 'booking',
              entityId: booking.id,
              action: 'booking_cancelled',
              metadataJson: { seatNumber: booking.seatNumber, previousStatus: booking.status },
            });
          }
        });

        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Unable to cancel booking.');
      }
    }
  );

  app.post(
    '/api/bookings/:id/reissue-pin',
    sensitiveWriteLimiter,
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bookingIdParse = uuidSchema.safeParse(req.params['id']);
        if (!bookingIdParse.success) throw new HttpError(400, 'Invalid booking ID.');

        const user = await resolveCurrentUser(req);

        const issued = await db.transaction(async (tx) => {
          const [booking] = await tx
            .select()
            .from(bookings)
            .where(
              and(
                eq(bookings.id, bookingIdParse.data),
                eq(bookings.passengerUserId, user.id)
              )
            )
            .for('update')
            .limit(1);

          if (!booking) throw new HttpError(404, 'Booking not found.');
          if (booking.status !== 'requested' && booking.status !== 'driver_accepted') {
            throw new HttpError(409, 'PIN can only be reissued before boarding.');
          }
          if (booking.pinLockedAt) {
            throw new HttpError(
              423,
              'This PIN is locked after repeated failed attempts. Contact dispatch.'
            );
          }

          if (booking.pinReissuedAt) {
            const elapsed = Date.now() - booking.pinReissuedAt.getTime();
            if (elapsed < PIN_REISSUE_COOLDOWN_MS) {
              const waitSec = Math.ceil((PIN_REISSUE_COOLDOWN_MS - elapsed) / 1000);
              throw new HttpError(429, `Wait ${waitSec}s before reissuing your PIN.`);
            }
          }

          const rawPin = generateBoardingPin();
          const pinDigest = computePinDigest(booking.id, rawPin);

          await tx
            .update(bookings)
            .set({
              pinDigest,
              pinFailedAttempts: 0,
              pinReissuedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(bookings.id, booking.id));

          const [trip] = await tx
            .select({ organizationId: trips.organizationId })
            .from(trips)
            .where(eq(trips.id, booking.tripId))
            .limit(1);

          await writeAuditEvent({
            tx,
            actorUserId: user.id,
            organizationId: trip?.organizationId ?? null,
            entityType: 'booking',
            entityId: booking.id,
            action: 'pin_reissued',
          });

          return { rawPin, bookingId: booking.id };
        });

        const hydrated = await hydratePassengerBooking(issued.bookingId);
        res.json({
          booking: { ...hydrated, boardingPin: issued.rawPin },
        });
      } catch (error) {
        handleRouteError(res, error, 'Unable to reissue PIN right now.');
      }
    }
  );

  // Driver endpoints
  app.get(
    '/api/driver/assignments',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const user = await resolveCurrentUser(req);
        requireRole(user, ['driver']);

        const tripRows = await db
          .select({
            trip: trips,
            vehicle: vehicles,
            loc: vehicleLocations,
          })
          .from(trips)
          .innerJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .leftJoin(vehicleLocations, eq(vehicleLocations.vehicleId, vehicles.id))
          .where(
            and(
              eq(trips.driverUserId, user.id),
              inArray(trips.status, [...ACTIVE_TRIP_STATUSES])
            )
          )
          .orderBy(trips.departureAt);

        if (tripRows.length === 0) {
          res.json({ trips: [] });
          return;
        }

        const allStops = await db.select().from(stops);
        const stopName = new Map(allStops.map((s) => [s.id, s.name]));
        const tripIds = tripRows.map((r) => r.trip.id);

        const bookingRows = await db
          .select({
            b: bookings,
            passenger: users,
          })
          .from(bookings)
          .innerJoin(users, eq(bookings.passengerUserId, users.id))
          .where(
            and(
              inArray(bookings.tripId, tripIds),
              inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES])
            )
          )
          .orderBy(bookings.seatNumber);

        const bookingsByTrip = new Map<string, typeof bookingRows>();
        for (const br of bookingRows) {
          const list = bookingsByTrip.get(br.b.tripId) ?? [];
          list.push(br);
          bookingsByTrip.set(br.b.tripId, list);
        }

        const result = tripRows.map((r) => ({
          id: r.trip.id,
          originStopId: r.trip.originStopId,
          originStopName: stopName.get(r.trip.originStopId) ?? 'Origin',
          destinationStopId: r.trip.destinationStopId,
          destinationStopName: stopName.get(r.trip.destinationStopId) ?? 'Destination',
          departureAt: r.trip.departureAt.toISOString(),
          status: r.trip.status,
          fareMinor: r.trip.fareMinor,
          currency: r.trip.currency,
          vehicleId: r.vehicle.id,
          vehicleLabel: r.vehicle.publicLabel,
          plateNumber: r.vehicle.registrationNumber,
          capacity: r.vehicle.capacity,
          latestLocation: r.loc
            ? {
                latitude: r.loc.latitude,
                longitude: r.loc.longitude,
                accuracyM: r.loc.accuracyM,
                recordedAt: r.loc.recordedAt.toISOString(),
                freshness: getLocationFreshness(r.loc.recordedAt),
              }
            : null,
          bookings: (bookingsByTrip.get(r.trip.id) ?? []).map(({ b, passenger }) => ({
            id: b.id,
            tripId: b.tripId,
            passengerName: passenger.displayName,
            seatNumber: b.seatNumber,
            status: b.status,
            pickupStopId: b.pickupStopId,
            pickupStopName: stopName.get(b.pickupStopId) ?? 'Stop',
            destinationStopId: b.destinationStopId,
            destinationStopName: stopName.get(b.destinationStopId) ?? 'Stop',
            riderLatitude: b.riderLatitude,
            riderLongitude: b.riderLongitude,
            locationSharedAt: b.locationSharedAt?.toISOString() ?? null,
            pickupZoneStatus: b.pickupZoneStatus,
            pinFailedAttempts: b.pinFailedAttempts,
            pinLockedAt: b.pinLockedAt?.toISOString() ?? null,
            acceptedAt: b.acceptedAt?.toISOString() ?? null,
            boardedAt: b.boardedAt?.toISOString() ?? null,
            createdAt: b.createdAt.toISOString(),
          })),
        }));

        res.json({ trips: result });
      } catch (error) {
        handleRouteError(res, error, 'Unable to load driver assignments.');
      }
    }
  );

  app.post(
    '/api/driver/bookings/:id/accept',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bookingIdParse = uuidSchema.safeParse(req.params['id']);
        if (!bookingIdParse.success) throw new HttpError(400, 'Invalid booking ID.');

        const user = await resolveCurrentUser(req);
        requireRole(user, ['driver']);

        await db.transaction(async (tx) => {
          const [row] = await tx
            .select({ b: bookings, t: trips })
            .from(bookings)
            .innerJoin(trips, eq(bookings.tripId, trips.id))
            .where(eq(bookings.id, bookingIdParse.data))
            .for('update')
            .limit(1);

          if (!row || row.t.driverUserId !== user.id) {
            throw new HttpError(403, 'Pickup request not assigned to you.');
          }
          if (row.b.status !== 'requested') {
            throw new HttpError(409, 'This pickup request is not waiting for acceptance.');
          }

          await tx
            .update(bookings)
            .set({ status: 'driver_accepted', acceptedAt: new Date(), updatedAt: new Date() })
            .where(eq(bookings.id, row.b.id));

          await tx.insert(notifications).values({
            recipientUserId: row.b.passengerUserId,
            bookingId: row.b.id,
            eventType: 'pickup_accepted',
            title: 'Driver accepted your pickup',
            body: `${user.displayName} accepted your Seat ${row.b.seatNumber} request. Proceed to your approved stop with your 4-digit PIN.`,
          });

          await writeAuditEvent({
            tx,
            actorUserId: user.id,
            organizationId: row.t.organizationId,
            entityType: 'booking',
            entityId: row.b.id,
            action: 'driver_accepted_pickup',
          });
        });

        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Unable to accept pickup request.');
      }
    }
  );

  app.post(
    '/api/driver/bookings/:id/board',
    sensitiveWriteLimiter,
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bookingIdParse = uuidSchema.safeParse(req.params['id']);
        const bodyParse = boardSchema.safeParse(req.body);
        if (!bookingIdParse.success) throw new HttpError(400, 'Invalid booking ID.');
        if (!bodyParse.success) throw new HttpError(400, firstIssueMessage(bodyParse.error));

        const user = await resolveCurrentUser(req);
        requireRole(user, ['driver']);

        const outcome = await db.transaction(async (tx) => {
          const [row] = await tx
            .select({ b: bookings, t: trips })
            .from(bookings)
            .innerJoin(trips, eq(bookings.tripId, trips.id))
            .where(eq(bookings.id, bookingIdParse.data))
            .for('update')
            .limit(1);

          if (!row || row.t.driverUserId !== user.id) {
            throw new HttpError(403, 'Booking not assigned to you.');
          }
          if (row.b.status !== 'driver_accepted') {
            throw new HttpError(409, 'Accept the pickup request before verifying the PIN.');
          }
          if (row.b.pinLockedAt) {
            throw new HttpError(
              423,
              'PIN is locked after 5 failed attempts. Contact dispatch for support.'
            );
          }

          const matches = verifyPinDigest(row.b.id, bodyParse.data.pin, row.b.pinDigest);
          if (!matches) {
            const nextAttempts = row.b.pinFailedAttempts + 1;
            const lockedAt = nextAttempts >= PIN_MAX_ATTEMPTS ? new Date() : null;
            await tx
              .update(bookings)
              .set({
                pinFailedAttempts: nextAttempts,
                pinLockedAt: lockedAt,
                updatedAt: new Date(),
              })
              .where(eq(bookings.id, row.b.id));

            await writeAuditEvent({
              tx,
              actorUserId: user.id,
              organizationId: row.t.organizationId,
              entityType: 'booking',
              entityId: row.b.id,
              action: lockedAt ? 'pin_locked' : 'pin_verification_failed',
              metadataJson: { attempts: nextAttempts },
            });

            return {
              ok: false as const,
              locked: Boolean(lockedAt),
              remaining: Math.max(0, PIN_MAX_ATTEMPTS - nextAttempts),
            };
          }

          await tx
            .update(bookings)
            .set({
              status: 'boarded',
              boardedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(bookings.id, row.b.id));

          await tx.insert(notifications).values({
            recipientUserId: row.b.passengerUserId,
            bookingId: row.b.id,
            eventType: 'passenger_boarded',
            title: 'PIN verified · Boarded',
            body: `You are checked in for Seat ${row.b.seatNumber}. Pay the operator directly as agreed.`,
          });

          await writeAuditEvent({
            tx,
            actorUserId: user.id,
            organizationId: row.t.organizationId,
            entityType: 'booking',
            entityId: row.b.id,
            action: 'passenger_boarded',
          });

          return { ok: true as const };
        });

        if (!outcome.ok) {
          res.status(outcome.locked ? 423 : 400).json({
            error: outcome.locked
              ? 'PIN locked after 5 incorrect attempts. Contact dispatch.'
              : `Incorrect PIN. ${outcome.remaining} attempt(s) remaining.`,
          });
          return;
        }

        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Unable to verify boarding PIN.');
      }
    }
  );

  app.post(
    '/api/driver/location',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const bodyParse = locationUpdateSchema.safeParse(req.body);
        if (!bodyParse.success) throw new HttpError(400, firstIssueMessage(bodyParse.error));

        const user = await resolveCurrentUser(req);
        requireRole(user, ['driver']);

        const [activeTrip] = await db
          .select()
          .from(trips)
          .where(
            and(
              eq(trips.driverUserId, user.id),
              inArray(trips.status, [...ACTIVE_TRIP_STATUSES])
            )
          )
          .orderBy(trips.departureAt)
          .limit(1);

        if (!activeTrip) {
          throw new HttpError(409, 'No active assigned trip found.');
        }

        const now = new Date();
        await db
          .insert(vehicleLocations)
          .values({
            vehicleId: activeTrip.vehicleId,
            tripId: activeTrip.id,
            latitude: bodyParse.data.latitude,
            longitude: bodyParse.data.longitude,
            accuracyM: bodyParse.data.accuracyM ?? null,
            recordedAt: now,
          })
          .onConflictDoUpdate({
            target: vehicleLocations.vehicleId,
            set: {
              tripId: activeTrip.id,
              latitude: bodyParse.data.latitude,
              longitude: bodyParse.data.longitude,
              accuracyM: bodyParse.data.accuracyM ?? null,
              recordedAt: now,
            },
          });

        res.json({ ok: true, recordedAt: now.toISOString(), freshness: 'fresh' });
      } catch (error) {
        handleRouteError(res, error, 'Unable to update vehicle location.');
      }
    }
  );

  app.post(
    '/api/driver/trips/:id/status',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const tripIdParse = uuidSchema.safeParse(req.params['id']);
        const bodyParse = tripStatusSchema.safeParse(req.body);
        if (!tripIdParse.success) throw new HttpError(400, 'Invalid trip ID.');
        if (!bodyParse.success) throw new HttpError(400, firstIssueMessage(bodyParse.error));

        const user = await resolveCurrentUser(req);
        requireRole(user, ['driver']);

        await db.transaction(async (tx) => {
          const [trip] = await tx
            .select()
            .from(trips)
            .where(eq(trips.id, tripIdParse.data))
            .for('update')
            .limit(1);

          if (!trip || trip.driverUserId !== user.id) {
            throw new HttpError(403, 'Trip not assigned to you.');
          }
          if (!canTransitionTripStatus(trip.status, bodyParse.data.status)) {
            throw new HttpError(
              409,
              `Cannot move trip from ${trip.status} to ${bodyParse.data.status}.`
            );
          }

          await tx
            .update(trips)
            .set({ status: bodyParse.data.status })
            .where(eq(trips.id, trip.id));

          if (bodyParse.data.status === 'completed') {
            const boardedRows = await tx
              .update(bookings)
              .set({
                status: 'completed',
                completedAt: new Date(),
                updatedAt: new Date(),
              })
              .where(
                and(eq(bookings.tripId, trip.id), eq(bookings.status, 'boarded'))
              )
              .returning({ id: bookings.id, passengerUserId: bookings.passengerUserId });

            for (const b of boardedRows) {
              await tx.insert(notifications).values({
                recipientUserId: b.passengerUserId,
                bookingId: b.id,
                eventType: 'trip_completed',
                title: 'Trip completed',
                body: 'Your trip has been completed. Your active pass is cleared.',
              });
            }
          }

          await writeAuditEvent({
            tx,
            actorUserId: user.id,
            organizationId: trip.organizationId,
            entityType: 'trip',
            entityId: trip.id,
            action: `trip_status_${bodyParse.data.status}`,
            metadataJson: { from: trip.status, to: bodyParse.data.status },
          });
        });

        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Unable to update trip status.');
      }
    }
  );

  // Dispatch endpoints
  app.get(
    '/api/dispatch/overview',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const user = await resolveCurrentUser(req);
        requireRole(user, ['dispatcher', 'operator_admin']);
        if (!user.organizationId) {
          throw new HttpError(403, 'No operator organization assigned.');
        }
        const { corridorId } = await ensureSeedData();

        const stopRows = await db
          .select()
          .from(stops)
          .where(eq(stops.corridorId, corridorId))
          .orderBy(stops.sequenceNo);
        const stopName = new Map(stopRows.map((s) => [s.id, s.name]));

        const tripRows = await db
          .select({ trip: trips, vehicle: vehicles, driver: users })
          .from(trips)
          .innerJoin(vehicles, eq(trips.vehicleId, vehicles.id))
          .innerJoin(users, eq(trips.driverUserId, users.id))
          .where(eq(trips.organizationId, user.organizationId))
          .orderBy(desc(trips.departureAt))
          .limit(30);

        const orgTripIds = tripRows.map((r) => r.trip.id);

        const bookingRows =
          orgTripIds.length > 0
            ? await db
                .select({ b: bookings, passenger: users })
                .from(bookings)
                .innerJoin(users, eq(bookings.passengerUserId, users.id))
                .where(inArray(bookings.tripId, orgTripIds))
                .orderBy(desc(bookings.createdAt))
                .limit(50)
            : [];

        const activeCount = new Map<string, number>();
        const boardedCount = new Map<string, number>();
        for (const { b } of bookingRows) {
          if (ACTIVE_BOOKING_STATUSES.includes(b.status)) {
            activeCount.set(b.tripId, (activeCount.get(b.tripId) ?? 0) + 1);
          }
          if (b.status === 'boarded' || b.status === 'completed') {
            boardedCount.set(b.tripId, (boardedCount.get(b.tripId) ?? 0) + 1);
          }
        }

        const incidentRows =
          orgTripIds.length > 0
            ? await db
                .select({ inc: incidents, reporter: users })
                .from(incidents)
                .innerJoin(users, eq(incidents.reporterUserId, users.id))
                .where(inArray(incidents.tripId, orgTripIds))
                .orderBy(desc(incidents.createdAt))
                .limit(30)
            : [];

        const auditRows = await db
          .select()
          .from(auditEvents)
          .where(eq(auditEvents.organizationId, user.organizationId))
          .orderBy(desc(auditEvents.createdAt))
          .limit(30);

        res.json({
          demoMode: isDemoMode(),
          trips: tripRows.map((r) => ({
            id: r.trip.id,
            originStopName: stopName.get(r.trip.originStopId) ?? 'Origin',
            destinationStopName: stopName.get(r.trip.destinationStopId) ?? 'Destination',
            departureAt: r.trip.departureAt.toISOString(),
            status: r.trip.status,
            fareMinor: r.trip.fareMinor,
            currency: r.trip.currency,
            published: r.trip.published,
            vehicleLabel: r.vehicle.publicLabel,
            plateNumber: r.vehicle.registrationNumber,
            capacity: r.vehicle.capacity,
            driverName: r.driver.displayName,
            activeBookings: activeCount.get(r.trip.id) ?? 0,
            boardedCount: boardedCount.get(r.trip.id) ?? 0,
          })),
          bookings: bookingRows.map(({ b, passenger }) => ({
            id: b.id,
            tripId: b.tripId,
            passengerName: passenger.displayName,
            seatNumber: b.seatNumber,
            pickupStopName: stopName.get(b.pickupStopId) ?? 'Stop',
            destinationStopName: stopName.get(b.destinationStopId) ?? 'Stop',
            status: b.status,
            pickupZoneStatus: b.pickupZoneStatus,
            fareMinorSnapshot: b.fareMinorSnapshot,
            currency: b.currency,
            createdAt: b.createdAt.toISOString(),
          })),
          stops: stopRows,
          incidents: incidentRows.map(({ inc, reporter }) => ({
            id: inc.id,
            tripId: inc.tripId,
            bookingId: inc.bookingId,
            incidentType: inc.incidentType,
            description: inc.description,
            status: inc.status,
            reporterName: reporter.displayName,
            createdAt: inc.createdAt.toISOString(),
          })),
          auditEvents: auditRows.map((a) => ({
            id: a.id,
            entityType: a.entityType,
            entityId: a.entityId,
            action: a.action,
            metadataJson: a.metadataJson,
            createdAt: a.createdAt.toISOString(),
          })),
        });
      } catch (error) {
        handleRouteError(res, error, 'Unable to load dispatch overview.');
      }
    }
  );

  app.get(
    '/api/dispatch/drivers-and-vehicles',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const user = await resolveCurrentUser(req);
        requireRole(user, ['dispatcher', 'operator_admin']);
        if (!user.organizationId) {
          throw new HttpError(403, 'No operator organization assigned.');
        }

        const vehicleRows = await db
          .select()
          .from(vehicles)
          .where(
            and(
              eq(vehicles.organizationId, user.organizationId),
              eq(vehicles.status, 'active')
            )
          );

        const driverRows = await db
          .select({ u: users, dp: driverProfiles })
          .from(users)
          .leftJoin(driverProfiles, eq(driverProfiles.userId, users.id))
          .where(
            and(
              eq(users.organizationId, user.organizationId),
              eq(users.role, 'driver'),
              eq(users.active, true)
            )
          );

        res.json({
          vehicles: vehicleRows.map((v) => ({
            id: v.id,
            registrationNumber: v.registrationNumber,
            publicLabel: v.publicLabel,
            makeModel: v.makeModel,
            capacity: v.capacity,
            status: v.status,
            verifiedAt: v.verifiedAt?.toISOString() ?? null,
          })),
          drivers: driverRows.map(({ u, dp }) => ({
            id: u.id,
            displayName: u.displayName,
            email: u.email,
            verificationStatus: dp?.verificationStatus ?? 'pending',
            verifiedAt: dp?.verifiedAt?.toISOString() ?? null,
          })),
        });
      } catch (error) {
        handleRouteError(res, error, 'Unable to load drivers and vehicles.');
      }
    }
  );

  app.post(
    '/api/dispatch/trips',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const parsed = createTripSchema.safeParse(req.body);
        if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));

        const user = await resolveCurrentUser(req);
        requireRole(user, ['dispatcher', 'operator_admin']);
        if (!user.organizationId) {
          throw new HttpError(403, 'No operator organization assigned.');
        }

        const { corridorId } = await ensureSeedData();
        const demo = isDemoMode();
        const departureDate = new Date(parsed.data.departureAt);
        if (Number.isNaN(departureDate.getTime())) {
          throw new HttpError(400, 'Enter a valid departure date and time.');
        }

        const [vehicle] = await db
          .select()
          .from(vehicles)
          .where(
            and(
              eq(vehicles.id, parsed.data.vehicleId),
              eq(vehicles.organizationId, user.organizationId)
            )
          )
          .limit(1);
        if (!vehicle || vehicle.status !== 'active') {
          throw new HttpError(400, 'Selected vehicle is not active for your operator.');
        }

        const [driverRow] = await db
          .select({ u: users, dp: driverProfiles })
          .from(users)
          .leftJoin(driverProfiles, eq(driverProfiles.userId, users.id))
          .where(
            and(
              eq(users.id, parsed.data.driverUserId),
              eq(users.organizationId, user.organizationId),
              eq(users.role, 'driver')
            )
          )
          .limit(1);
        if (!driverRow) {
          throw new HttpError(400, 'Selected driver does not belong to your operator.');
        }

        const stopRows = await db
          .select()
          .from(stops)
          .where(
            and(
              eq(stops.corridorId, corridorId),
              inArray(stops.id, [parsed.data.originStopId, parsed.data.destinationStopId])
            )
          );
        const stopMap = new Map(stopRows.map((s) => [s.id, s]));
        const origin = stopMap.get(parsed.data.originStopId);
        const dest = stopMap.get(parsed.data.destinationStopId);
        if (!origin || !dest || origin.sequenceNo >= dest.sequenceNo) {
          throw new HttpError(400, 'Origin stop must precede destination stop.');
        }

        if (!demo) {
          if (!vehicle.verifiedAt || driverRow.dp?.verificationStatus !== 'verified') {
            throw new HttpError(
              403,
              'Live trips require manually verified vehicle and driver records.'
            );
          }
          const check = isStopPairAllowedForBooking({
            demoMode: false,
            pickup: origin,
            destination: dest,
          });
          if (!check.ok) throw new HttpError(403, check.reason);
        }

        const [created] = await db
          .insert(trips)
          .values({
            corridorId,
            organizationId: user.organizationId,
            vehicleId: vehicle.id,
            driverUserId: driverRow.u.id,
            originStopId: origin.id,
            destinationStopId: dest.id,
            departureAt: departureDate,
            status: 'scheduled',
            fareMinor: nairaToMinor(parsed.data.fareNaira),
            currency: 'NGN',
            published: true,
          })
          .returning();

        await writeAuditEvent({
          actorUserId: user.id,
          organizationId: user.organizationId,
          entityType: 'trip',
          entityId: created.id,
          action: 'trip_published',
          metadataJson: {
            vehicleLabel: vehicle.publicLabel,
            originStop: origin.name,
            destinationStop: dest.name,
            fareMinor: created.fareMinor,
          },
        });

        res.status(201).json({ tripId: created.id });
      } catch (error) {
        handleRouteError(res, error, 'Unable to publish departure.');
      }
    }
  );

  app.post(
    '/api/dispatch/stops/:id/approval',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const stopIdParse = uuidSchema.safeParse(req.params['id']);
        const bodyParse = stopApprovalSchema.safeParse(req.body);
        if (!stopIdParse.success) throw new HttpError(400, 'Invalid stop ID.');
        if (!bodyParse.success) throw new HttpError(400, firstIssueMessage(bodyParse.error));

        const user = await resolveCurrentUser(req);
        requireRole(user, ['dispatcher', 'operator_admin']);

        const [updated] = await db
          .update(stops)
          .set({
            hubType: bodyParse.data.hubType,
            terminalApproved: bodyParse.data.terminalApproved,
            boardingAllowed: bodyParse.data.boardingAllowed,
            alightingAllowed: bodyParse.data.alightingAllowed,
            approvalNote: bodyParse.data.approvalNote,
          })
          .where(eq(stops.id, stopIdParse.data))
          .returning();

        if (!updated) throw new HttpError(404, 'Stop not found.');

        await writeAuditEvent({
          actorUserId: user.id,
          organizationId: user.organizationId,
          entityType: 'stop',
          entityId: updated.id,
          action: 'stop_policy_updated',
          metadataJson: {
            stopName: updated.name,
            hubType: updated.hubType,
            terminalApproved: updated.terminalApproved,
            boardingAllowed: updated.boardingAllowed,
            alightingAllowed: updated.alightingAllowed,
            approvalNote: updated.approvalNote,
          },
        });

        res.json({ stop: updated });
      } catch (error) {
        handleRouteError(res, error, 'Unable to update stop approval.');
      }
    }
  );

  // Incidents (creates record only — never emergency dispatch)
  app.post('/api/incidents', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const parsed = incidentSchema.safeParse(req.body);
      if (!parsed.success) throw new HttpError(400, firstIssueMessage(parsed.error));

      const user = await resolveCurrentUser(req);
      const [trip] = await db
        .select()
        .from(trips)
        .where(eq(trips.id, parsed.data.tripId))
        .limit(1);
      if (!trip) throw new HttpError(404, 'Trip not found.');

      const isDriver = trip.driverUserId === user.id;
      const isDispatcher =
        (user.role === 'dispatcher' || user.role === 'operator_admin') &&
        user.organizationId === trip.organizationId;

      let isPassengerOnTrip = false;
      if (!isDriver && !isDispatcher) {
        const [ownBooking] = await db
          .select({ id: bookings.id })
          .from(bookings)
          .where(
            and(
              eq(bookings.tripId, trip.id),
              eq(bookings.passengerUserId, user.id)
            )
          )
          .limit(1);
        isPassengerOnTrip = Boolean(ownBooking);
      }

      if (!isDriver && !isDispatcher && !isPassengerOnTrip) {
        throw new HttpError(403, 'You can only report an incident for a trip you are part of.');
      }

      const [incident] = await db
        .insert(incidents)
        .values({
          tripId: trip.id,
          bookingId: parsed.data.bookingId ?? null,
          reporterUserId: user.id,
          incidentType: parsed.data.incidentType,
          description: parsed.data.description,
          status: 'open',
        })
        .returning();

      await writeAuditEvent({
        actorUserId: user.id,
        organizationId: trip.organizationId,
        entityType: 'incident',
        entityId: incident.id,
        action: 'incident_reported',
        metadataJson: { incidentType: incident.incidentType, tripId: trip.id },
      });

      res.status(201).json({
        incidentId: incident.id,
        notice:
          'Incident recorded for operator review only. This does not contact emergency services.',
      });
    } catch (error) {
      handleRouteError(res, error, 'Unable to submit incident report.');
    }
  });

  // Notifications
  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveCurrentUser(req);
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.recipientUserId, user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(30);

      res.json({
        notifications: rows.map((n) => ({
          id: n.id,
          bookingId: n.bookingId,
          eventType: n.eventType,
          title: n.title,
          body: n.body,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
      });
    } catch (error) {
      handleRouteError(res, error, 'Unable to load notifications.');
    }
  });

  app.post(
    '/api/notifications/:id/read',
    requireAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const idParse = uuidSchema.safeParse(req.params['id']);
        if (!idParse.success) throw new HttpError(400, 'Invalid notification ID.');

        const user = await resolveCurrentUser(req);
        await db
          .update(notifications)
          .set({ readAt: new Date() })
          .where(
            and(
              eq(notifications.id, idParse.data),
              eq(notifications.recipientUserId, user.id)
            )
          );
        res.json({ ok: true });
      } catch (error) {
        handleRouteError(res, error, 'Unable to mark notification read.');
      }
    }
  );

  // Unknown API routes return JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend serving
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

buildApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Corridora MVP server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start Corridora server:', err);
    process.exit(1);
  });
