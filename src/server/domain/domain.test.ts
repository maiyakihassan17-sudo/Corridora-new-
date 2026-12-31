import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePinDigest,
  generateBoardingPin,
  isValidPinFormat,
  verifyPinDigest,
} from './crypto.ts';
import {
  evaluatePickupZone,
  getLocationFreshness,
  haversineDistanceKm,
} from './geo.ts';
import {
  allocateLowestFreeSeat,
  canCancelBooking,
  canTransitionTripStatus,
  isStopPairAllowedForBooking,
  isStopWithinTripBounds,
  nairaToMinor,
} from './rules.ts';

test('haversine returns 0 for identical coordinates and accurate Abuja distance', () => {
  assert.equal(haversineDistanceKm(9.0365, 7.5168, 9.0365, 7.5168), 0);
  // Jikwoyi (9.0005, 7.5675) to Life Camp (9.0762, 7.4198) is ~18.3 km straight-line
  const dist = haversineDistanceKm(9.0005, 7.5675, 9.0762, 7.4198);
  assert.ok(dist > 17 && dist < 20, `Expected ~18.3 km, got ${dist}`);
});

test('location freshness enforces 2-minute cutoff', () => {
  const now = 1_700_000_000_000;
  assert.equal(getLocationFreshness(null, now), 'unavailable');
  assert.equal(getLocationFreshness(new Date(now - 30_000), now), 'fresh');
  assert.equal(getLocationFreshness(new Date(now - 120_000), now), 'fresh');
  assert.equal(getLocationFreshness(new Date(now - 120_001), now), 'stale');
});

test('pickup zone checks 150m radius and missing coords cleanly', () => {
  assert.equal(evaluatePickupZone(null, null, 9.0365, 7.5168), 'not_shared');
  assert.equal(evaluatePickupZone(9.0365, 7.5168, null, null), 'stop_coords_missing');
  // ~50m offset
  assert.equal(evaluatePickupZone(9.0369, 7.5168, 9.0365, 7.5168), 'inside_zone');
  // ~500m offset
  assert.equal(evaluatePickupZone(9.0410, 7.5168, 9.0365, 7.5168), 'outside_zone');
});

test('boarding PIN is 4 digits, booking-bound HMAC, and rejects wrong booking', () => {
  const secret = 'test-secret-key-at-least-32-chars-long';
  for (let i = 0; i < 20; i += 1) {
    const pin = generateBoardingPin();
    assert.equal(isValidPinFormat(pin), true);
  }
  const digest = computePinDigest('booking-1', '0429', secret);
  assert.notEqual(digest, '0429');
  assert.equal(verifyPinDigest('booking-1', '0429', digest, secret), true);
  assert.equal(verifyPinDigest('booking-1', '0428', digest, secret), false);
  assert.equal(verifyPinDigest('booking-2', '0429', digest, secret), false);
  assert.equal(verifyPinDigest('booking-1', 'abcd', digest, secret), false);
});

test('seat allocation selects lowest free seat and respects capacity', () => {
  assert.equal(allocateLowestFreeSeat(3, []), 1);
  assert.equal(allocateLowestFreeSeat(3, [1, 3]), 2);
  assert.equal(allocateLowestFreeSeat(3, [1, 2, 3]), null);
  assert.equal(allocateLowestFreeSeat(0, []), null);
});

test('trip and booking state machines allow only controlled transitions', () => {
  assert.equal(canTransitionTripStatus('scheduled', 'boarding'), true);
  assert.equal(canTransitionTripStatus('scheduled', 'in_progress'), false);
  assert.equal(canTransitionTripStatus('boarding', 'in_progress'), true);
  assert.equal(canTransitionTripStatus('in_progress', 'completed'), true);
  assert.equal(canTransitionTripStatus('completed', 'scheduled'), false);

  assert.equal(canCancelBooking('requested'), true);
  assert.equal(canCancelBooking('driver_accepted'), true);
  assert.equal(canCancelBooking('boarded'), false);
  assert.equal(canCancelBooking('completed'), false);
});

test('stop bounds and live-mode stop approvals enforce Blueprint PR-02..PR-04', () => {
  assert.equal(
    isStopWithinTripBounds({
      pickupSeq: 1,
      destinationSeq: 5,
      tripOriginSeq: 0,
      tripDestinationSeq: 9,
    }).ok,
    true
  );
  assert.equal(
    isStopWithinTripBounds({
      pickupSeq: 5,
      destinationSeq: 5,
      tripOriginSeq: 0,
      tripDestinationSeq: 9,
    }).ok,
    false
  );
  assert.equal(
    isStopWithinTripBounds({
      pickupSeq: 7,
      destinationSeq: 3,
      tripOriginSeq: 0,
      tripDestinationSeq: 9,
    }).ok,
    false
  );
  assert.equal(
    isStopWithinTripBounds({
      pickupSeq: 0,
      destinationSeq: 10,
      tripOriginSeq: 1,
      tripDestinationSeq: 9,
    }).ok,
    false
  );

  const unapprovedStop = {
    name: 'Kugbo Bus Terminal',
    boardingAllowed: false,
    terminalApproved: false,
    active: true,
  };
  const approvedStop = {
    name: 'AYA',
    boardingAllowed: true,
    terminalApproved: true,
    active: true,
  };
  assert.equal(
    isStopPairAllowedForBooking({
      demoMode: false,
      pickup: unapprovedStop,
      destination: { ...approvedStop, alightingAllowed: true },
    }).ok,
    false
  );
  assert.equal(
    isStopPairAllowedForBooking({
      demoMode: true,
      pickup: unapprovedStop,
      destination: { ...approvedStop, alightingAllowed: true },
    }).ok,
    true
  );
});

test('fare conversion stores integer kobo', () => {
  assert.equal(nairaToMinor(1500), 150000);
  assert.equal(nairaToMinor(750), 75000);
});
