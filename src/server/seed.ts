import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  corridors,
  driverProfiles,
  organizations,
  stops,
  trips,
  users,
  vehicles,
} from '../db/schema.ts';

export const DEMO_ORG_NAME = 'Corridora Pilot Operator (Demo)';
export const CORRIDOR_1_SLUG = 'corridor-1-abuja';

const LEGACY_NOTE =
  'Legacy coordinate carried forward from earlier prototype; not independently field-surveyed.';

export const CORRIDOR_1_SEED_STOPS = [
  {
    stopCode: 'jikwoyi',
    name: 'Jikwoyi',
    sequenceNo: 0,
    latitude: 9.0005,
    longitude: 7.5675,
    hubType: 'feeder' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'kugbo_terminal',
    name: 'Kugbo Bus Terminal',
    sequenceNo: 1,
    latitude: null,
    longitude: null,
    hubType: 'terminal' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote:
      'Public Dec 2026 announcement noted. Coordinates, bay access, and operator permissions remain unverified on site.',
  },
  {
    stopCode: 'nyanya',
    name: 'Nyanya',
    sequenceNo: 2,
    latitude: 9.0268,
    longitude: 7.567,
    hubType: 'restricted' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'cbn_junction',
    name: 'CBN Junction',
    sequenceNo: 3,
    latitude: 9.0315,
    longitude: 7.5562,
    hubType: 'feeder' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'customs',
    name: 'Customs',
    sequenceNo: 4,
    latitude: 9.0332,
    longitude: 7.5435,
    hubType: 'feeder' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'karu_roundabout',
    name: 'Karu Roundabout',
    sequenceNo: 5,
    latitude: 9.0342,
    longitude: 7.5305,
    hubType: 'restricted' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'blooming_chicken',
    name: 'Blooming Chicken',
    sequenceNo: 6,
    latitude: 9.0365,
    longitude: 7.5168,
    hubType: 'feeder' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'aya',
    name: 'AYA',
    sequenceNo: 7,
    latitude: 9.0412,
    longitude: 7.503,
    hubType: 'terminal' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'area_1',
    name: 'Area 1',
    sequenceNo: 8,
    latitude: 9.0292,
    longitude: 7.4755,
    hubType: 'terminal' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'berger',
    name: 'Berger',
    sequenceNo: 9,
    latitude: 9.0638,
    longitude: 7.4565,
    hubType: 'terminal' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
  {
    stopCode: 'life_camp',
    name: 'Life Camp',
    sequenceNo: 10,
    latitude: 9.0762,
    longitude: 7.4198,
    hubType: 'terminal' as const,
    terminalApproved: false,
    boardingAllowed: false,
    alightingAllowed: false,
    approvalNote: LEGACY_NOTE,
  },
];

let seedCompleted = false;

export async function ensureSeedData(force = false): Promise<{
  organizationId: string;
  corridorId: string;
}> {
  if (seedCompleted && !force) {
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.name, DEMO_ORG_NAME))
      .limit(1);
    const [cor] = await db
      .select()
      .from(corridors)
      .where(eq(corridors.slug, CORRIDOR_1_SLUG))
      .limit(1);
    if (org && cor) {
      return { organizationId: org.id, corridorId: cor.id };
    }
  }

  let [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.name, DEMO_ORG_NAME))
    .limit(1);

  if (!org) {
    [org] = await db
      .insert(organizations)
      .values({ name: DEMO_ORG_NAME, orgType: 'operator', active: true })
      .returning();
  }

  let [corridor] = await db
    .select()
    .from(corridors)
    .where(eq(corridors.slug, CORRIDOR_1_SLUG))
    .limit(1);

  if (!corridor) {
    [corridor] = await db
      .insert(corridors)
      .values({
        slug: CORRIDOR_1_SLUG,
        name: 'Corridor 1 — Jikwoyi to Life Camp',
        city: 'Abuja',
        countryCode: 'NG',
        active: true,
      })
      .returning();
  }

  for (const s of CORRIDOR_1_SEED_STOPS) {
    await db
      .insert(stops)
      .values({
        corridorId: corridor.id,
        ...s,
        active: true,
      })
      .onConflictDoNothing({
        target: [stops.corridorId, stops.stopCode],
      });
  }

  const allStops = await db
    .select()
    .from(stops)
    .where(eq(stops.corridorId, corridor.id));
  const stopByCode = new Map(allStops.map((s) => [s.stopCode, s]));

  // Demo vehicles
  const seedVehicles = [
    {
      registrationNumber: 'ABJ-482-KR',
      publicLabel: 'Bus #04 (Demo)',
      makeModel: 'Toyota Hiace 18-seater',
      capacity: 18,
      vinLast6: 'A48209',
    },
    {
      registrationNumber: 'ABJ-731-JK',
      publicLabel: 'Bus #07 (Demo)',
      makeModel: 'Toyota Hiace 18-seater',
      capacity: 18,
      vinLast6: 'B73114',
    },
  ];

  for (const v of seedVehicles) {
    await db
      .insert(vehicles)
      .values({
        organizationId: org.id,
        ...v,
        status: 'active',
        verifiedAt: new Date(),
      })
      .onConflictDoNothing({
        target: [vehicles.organizationId, vehicles.registrationNumber],
      });
  }

  const orgVehicles = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.organizationId, org.id));

  // Demo driver profiles (synthetic uids so they cannot be logged into externally)
  const seedDrivers = [
    {
      uid: 'seed:driver-sani',
      email: 'driver1.demo@corridora.invalid',
      displayName: 'Sani Ibrahim (Demo)',
      phoneE164: '+2348000000001',
      licenseLast6: '001122',
    },
    {
      uid: 'seed:driver-chidi',
      email: 'driver2.demo@corridora.invalid',
      displayName: 'Chidi Eze (Demo)',
      phoneE164: '+2348000000002',
      licenseLast6: '003344',
    },
  ];

  const driverRows = [];
  for (const d of seedDrivers) {
    let [existing] = await db
      .select()
      .from(users)
      .where(eq(users.uid, d.uid))
      .limit(1);
    if (!existing) {
      [existing] = await db
        .insert(users)
        .values({
          uid: d.uid,
          organizationId: org.id,
          email: d.email,
          phoneE164: d.phoneE164,
          displayName: d.displayName,
          role: 'driver',
          active: true,
        })
        .returning();
    }
    await db
      .insert(driverProfiles)
      .values({
        userId: existing.id,
        licenseLast6: d.licenseLast6,
        verificationStatus: 'verified',
        verifiedAt: new Date(),
      })
      .onConflictDoNothing({ target: driverProfiles.userId });
    driverRows.push(existing);
  }

  // Ensure at least 3 upcoming published departures exist in DEMO_MODE
  const isDemoMode = process.env['DEMO_MODE'] !== 'false';
  if (isDemoMode) {
    const existingUpcoming = await db
      .select({ id: trips.id })
      .from(trips)
      .where(
        and(
          eq(trips.corridorId, corridor.id),
          eq(trips.published, true),
          gt(trips.departureAt, new Date())
        )
      )
      .limit(3);

    const origin = stopByCode.get('jikwoyi');
    const dest = stopByCode.get('life_camp');

    if (
      existingUpcoming.length < 2 &&
      origin &&
      dest &&
      orgVehicles.length >= 2 &&
      driverRows.length >= 2
    ) {
      const now = Date.now();
      const departures = [
        { offsetMin: 20, vehicle: orgVehicles[0], driver: driverRows[0], fareMinor: 150000 },
        { offsetMin: 50, vehicle: orgVehicles[1], driver: driverRows[1], fareMinor: 150000 },
        { offsetMin: 95, vehicle: orgVehicles[0], driver: driverRows[0], fareMinor: 120000 },
      ];
      for (const dep of departures) {
        await db.insert(trips).values({
          corridorId: corridor.id,
          organizationId: org.id,
          vehicleId: dep.vehicle.id,
          driverUserId: dep.driver.id,
          originStopId: origin.id,
          destinationStopId: dest.id,
          departureAt: new Date(now + dep.offsetMin * 60_000),
          status: 'scheduled',
          fareMinor: dep.fareMinor,
          currency: 'NGN',
          published: true,
        });
      }
    }
  }

  seedCompleted = true;
  return { organizationId: org.id, corridorId: corridor.id };
}
