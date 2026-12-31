import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  AlertTriangle,
  Crosshair,
  KeyRound,
  MapPin,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { BookingDTO, CorridorStopDTO, NearbyTripDTO } from '../types/mvp';
import {
  formatBookingStatusLabel,
  formatFreshnessLabel,
  formatNairaFromMinor,
  formatPickupZoneLabel,
  formatTimeShort,
} from '../utils/format';
import { CorridorMap } from './CorridorMap';
import { IncidentForm } from './IncidentForm';

interface CommuterViewProps {
  stops: CorridorStopDTO[];
  demoMode: boolean;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export function CommuterView({ stops, demoMode }: CommuterViewProps) {
  const selectablePickupStops = useMemo(
    () =>
      stops.filter((s) =>
        demoMode ? s.active : s.terminalApproved && s.boardingAllowed
      ),
    [stops, demoMode]
  );
  const selectableDestStops = useMemo(
    () =>
      stops.filter((s) =>
        demoMode ? s.active : s.terminalApproved && s.alightingAllowed
      ),
    [stops, demoMode]
  );

  const [pickupStopId, setPickupStopId] = useState('');
  const [destinationStopId, setDestinationStopId] = useState('');
  const [riderLocation, setRiderLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const [trips, setTrips] = useState<NearbyTripDTO[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [activeBookings, setActiveBookings] = useState<BookingDTO[]>([]);
  const [ephemeralPins, setEphemeralPins] = useState<Record<string, string>>({});
  const [passExpanded, setPassExpanded] = useState(true);
  const [reservingTripId, setReservingTripId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [showIncidentFor, setShowIncidentFor] = useState<string | null>(null);

  // Stable UUID idempotency key per booking attempt
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pickupStopId && selectablePickupStops.length > 0) {
      const preferred =
        selectablePickupStops.find((s) => s.stopCode === 'jikwoyi') ??
        selectablePickupStops[0];
      setPickupStopId(preferred.id);
    }
    if (!destinationStopId && selectableDestStops.length > 0) {
      const preferred =
        selectableDestStops.find((s) => s.stopCode === 'life_camp') ??
        selectableDestStops[selectableDestStops.length - 1];
      setDestinationStopId(preferred.id);
    }
  }, [selectablePickupStops, selectableDestStops, pickupStopId, destinationStopId]);

  const loadActiveBookings = useCallback(async () => {
    try {
      const res = await authFetch('/api/bookings/mine');
      if (!res.ok) return;
      const data = await res.json();
      setActiveBookings(data.bookings ?? []);
    } catch {
      // Transient fetch failure; next poll will refresh
    }
  }, []);

  useEffect(() => {
    void loadActiveBookings();
    const timer = window.setInterval(() => {
      void loadActiveBookings();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadActiveBookings]);

  const handleRequestLocation = () => {
    setGeoMessage(null);
    if (!navigator.geolocation) {
      setGeoMessage('Location is not available on this device. Choose your stop directly.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRiderLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoMessage('Current location ready. Shared only if you reserve or tap Share.');
        setLocating(false);
      },
      () => {
        setGeoMessage('Location permission declined. You can still reserve using an approved stop.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 }
    );
  };

  const handleFindRides = async () => {
    setSearchError(null);
    setBannerError(null);
    setBannerNotice(null);
    if (!pickupStopId || !destinationStopId) {
      setSearchError('Select both pickup and destination stops.');
      return;
    }
    setSearching(true);
    setSearched(true);
    try {
      const params = new URLSearchParams({
        pickupStopId,
        destinationStopId,
      });
      if (riderLocation) {
        params.set('lat', String(riderLocation.lat));
        params.set('lng', String(riderLocation.lng));
      }
      const res = await authFetch(`/api/trips/nearby?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setTrips([]);
        setSearchError(data.error ?? 'Could not find departures.');
        return;
      }
      setTrips(data.trips ?? []);
    } catch {
      setSearchError('Network error while checking departures.');
    } finally {
      setSearching(false);
    }
  };

  const handleReserveSeat = async (trip: NearbyTripDTO) => {
    setBannerError(null);
    setBannerNotice(null);
    setReservingTripId(trip.id);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = makeUuid();
    }
    const key = idempotencyKeyRef.current;

    try {
      const payload: Record<string, unknown> = {
        tripId: trip.id,
        pickupStopId,
        destinationStopId,
      };
      if (riderLocation) {
        payload['riderLatitude'] = riderLocation.lat;
        payload['riderLongitude'] = riderLocation.lng;
      }

      const res = await authFetch('/api/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': key },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? 'Could not reserve seat.');
        idempotencyKeyRef.current = null;
        return;
      }

      const booking: BookingDTO = data.booking;
      if (booking.boardingPin) {
        setEphemeralPins((prev) => ({ ...prev, [booking.id]: booking.boardingPin! }));
      }
      idempotencyKeyRef.current = null;
      setPassExpanded(true);
      setBannerNotice(
        data.idempotentReplay
          ? 'Your existing reservation was recovered. Use Reissue PIN if you need a fresh code.'
          : `Seat ${booking.seatNumber} reserved. Pay operator directly as agreed.`
      );
      await loadActiveBookings();
      if (searched) {
        await handleFindRides();
      }
    } catch {
      setBannerError(
        'Connection interrupted. Tap Reserve again to safely retry without duplicating your seat.'
      );
    } finally {
      setReservingTripId(null);
    }
  };

  const handleShareBookingLocation = async (bookingId: string) => {
    setBannerError(null);
    setBannerNotice(null);
    if (!navigator.geolocation) {
      setBannerError('Location is not available on this device.');
      return;
    }
    setActionBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setRiderLocation(coords);
          const res = await authFetch(`/api/bookings/${bookingId}/location`, {
            method: 'POST',
            body: JSON.stringify({ latitude: coords.lat, longitude: coords.lng }),
          });
          const data = await res.json();
          if (!res.ok) {
            setBannerError(data.error ?? 'Could not update shared location.');
          } else {
            setBannerNotice('Pickup location shared with your assigned driver.');
            await loadActiveBookings();
          }
        } catch {
          setBannerError('Network error while sharing location.');
        } finally {
          setActionBusy(false);
        }
      },
      () => {
        setBannerError('Location permission denied. Proceed to the approved boarding point.');
        setActionBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const handleReissuePin = async (bookingId: string) => {
    setBannerError(null);
    setBannerNotice(null);
    setActionBusy(true);
    try {
      const res = await authFetch(`/api/bookings/${bookingId}/reissue-pin`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? 'Could not reissue PIN.');
        return;
      }
      if (data.booking?.boardingPin) {
        setEphemeralPins((prev) => ({
          ...prev,
          [bookingId]: data.booking.boardingPin,
        }));
      }
      setBannerNotice('New 4-digit boarding PIN issued. Previous code is invalidated.');
      await loadActiveBookings();
    } catch {
      setBannerError('Network error while reissuing PIN.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setBannerError(null);
    setBannerNotice(null);
    setActionBusy(true);
    try {
      const res = await authFetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setBannerError(data.error ?? 'Could not cancel booking.');
        return;
      }
      setEphemeralPins((prev) => {
        const next = { ...prev };
        delete next[bookingId];
        return next;
      });
      setBannerNotice(
        'Reservation cancelled and seat released. No refund applies because Corridora does not collect fares.'
      );
      await loadActiveBookings();
    } catch {
      setBannerError('Network error while cancelling booking.');
    } finally {
      setActionBusy(false);
    }
  };

  const activeBooking = activeBookings[0] ?? null;
  const visiblePin = activeBooking ? ephemeralPins[activeBooking.id] : undefined;
  const kugboStop = stops.find((s) => s.stopCode === 'kugbo_terminal');

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 grid lg:grid-cols-[1.15fr_0.85fr] gap-5 items-start">
      {/* Map column */}
      <div className="order-2 lg:order-1 lg:sticky lg:top-[104px] h-[300px] sm:h-[420px] lg:h-[calc(100vh-140px)] flex flex-col gap-2">
        <CorridorMap
          stops={stops}
          pickupStopId={pickupStopId}
          destinationStopId={destinationStopId}
          riderLocation={riderLocation}
          trips={trips}
          onSelectStop={(stopId) => {
            if (!pickupStopId) setPickupStopId(stopId);
            else if (stopId !== pickupStopId) setDestinationStopId(stopId);
          }}
        />
        {kugboStop && kugboStop.latitude === null && (
          <p className="text-[11px] text-slate-400 px-1">
            Note: <strong>Kugbo Bus Terminal</strong> is registered separately with no map
            pin yet until coordinates and bay access are field-verified.
          </p>
        )}
      </div>

      {/* Controls column */}
      <div className="order-1 lg:order-2 space-y-4">
        {bannerNotice && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-2.5 text-sm text-emerald-100">
            {bannerNotice}
          </div>
        )}
        {bannerError && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-sm text-red-200"
          >
            {bannerError}
          </div>
        )}

        {/* Collapsible essential active booking PIN card */}
        {activeBooking && (
          <section
            key={activeBooking.id}
            data-testid="active-booking-card"
            className="rounded-2xl bg-[#1C2541] border border-[#00E5FF]/40 overflow-hidden shadow-xl shadow-black/30"
          >
            <button
              type="button"
              aria-expanded={passExpanded}
              onClick={() => setPassExpanded((prev) => !prev)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      activeBooking.status === 'boarded'
                        ? 'bg-emerald-400'
                        : 'bg-[#00E5FF] animate-pulse'
                    }`}
                  />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 truncate">
                    {formatBookingStatusLabel(activeBooking.status)} · Seat{' '}
                    <span className="tabular-nums">{activeBooking.seatNumber}</span>
                  </span>
                </div>
                <p className="text-sm font-bold text-white mt-0.5 truncate">
                  {activeBooking.pickupStopName} → {activeBooking.destinationStopName}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    PIN
                  </p>
                  <p className="text-lg font-extrabold font-mono text-[#00E5FF] tabular-nums leading-none">
                    {visiblePin ?? '••••'}
                  </p>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-300 transition-transform duration-300 ${
                    passExpanded ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                passExpanded
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="px-4 pb-4 pt-1 border-t border-white/10 space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                    <div>
                      <p className="text-slate-400">Vehicle</p>
                      <p className="text-white font-semibold mt-0.5">
                        {activeBooking.vehicleLabel}
                      </p>
                      <p className="text-slate-400 font-mono text-[11px]">
                        {activeBooking.plateNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Driver & departure</p>
                      <p className="text-white font-semibold mt-0.5">
                        {activeBooking.driverName}
                      </p>
                      <p className="text-slate-400 tabular-nums text-[11px]">
                        {formatTimeShort(activeBooking.departureAt)} ·{' '}
                        {formatNairaFromMinor(
                          activeBooking.fareMinorSnapshot,
                          activeBooking.currency
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#0B132B]/70 border border-white/10 px-3 py-2 text-xs text-slate-300">
                    <p className="font-medium text-white">
                      Pay operator directly — no payment is taken in Corridora.
                    </p>
                    <p className="text-slate-400 mt-0.5">
                      Pickup zone: {formatPickupZoneLabel(activeBooking.pickupZoneStatus)}
                    </p>
                    {!visiblePin && (
                      <p className="text-amber-200 mt-1">
                        For security, PINs are shown once. Tap Reissue PIN if you need a
                        new code.
                      </p>
                    )}
                    {activeBooking.pinLockedAt && (
                      <p className="text-red-300 mt-1 font-medium">
                        PIN is locked after 5 failed attempts. Contact dispatch.
                      </p>
                    )}
                  </div>

                  {activeBooking.status !== 'boarded' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleShareBookingLocation(activeBooking.id)}
                        className="flex-1 min-w-[140px] flex items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF]/15 hover:bg-[#00E5FF]/25 border border-[#00E5FF]/35 text-[#00E5FF] text-xs font-semibold py-2 px-3 cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        Share location
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy || Boolean(activeBooking.pinLockedAt)}
                        onClick={() => handleReissuePin(activeBooking.id)}
                        className="flex-1 min-w-[130px] flex items-center justify-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 text-xs font-semibold py-2 px-3 disabled:opacity-50 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Reissue PIN
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleCancelBooking(activeBooking.id)}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-400/30 text-red-200 text-xs font-semibold py-2 px-3 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setShowIncidentFor((prev) =>
                          prev === activeBooking.id ? null : activeBooking.id
                        )
                      }
                      className="text-xs text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Report incident
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadActiveBookings()}
                      className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Refresh
                    </button>
                  </div>

                  {showIncidentFor === activeBooking.id && (
                    <IncidentForm
                      tripId={activeBooking.tripId}
                      bookingId={activeBooking.id}
                      onClose={() => setShowIncidentFor(null)}
                      onSubmitted={(msg) => setBannerNotice(msg)}
                    />
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Journey selection card */}
        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-white">Find a seat</h1>
              <p className="text-xs text-slate-400">
                Up to 3 scheduled Corridor 1 departures
              </p>
            </div>
            <button
              type="button"
              onClick={handleRequestLocation}
              disabled={locating}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#131B36] hover:bg-white/10 border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#00E5FF]" />
              {locating ? 'Locating...' : 'Use my location'}
            </button>
          </div>

          {geoMessage && (
            <p className="text-xs text-slate-300 bg-[#0B132B]/70 border border-white/10 rounded-lg px-3 py-2">
              {geoMessage}
            </p>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pickup-stop"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Pickup stop
              </label>
              <select
                id="pickup-stop"
                value={pickupStopId}
                onChange={(e) => setPickupStopId(e.target.value)}
                className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2.5 text-sm text-white"
              >
                {selectablePickupStops.length === 0 && (
                  <option value="">No approved stops yet</option>
                )}
                {selectablePickupStops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {!s.terminalApproved || !s.boardingAllowed ? ' (Unverified)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="destination-stop"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Destination stop
              </label>
              <select
                id="destination-stop"
                value={destinationStopId}
                onChange={(e) => setDestinationStopId(e.target.value)}
                className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2.5 text-sm text-white"
              >
                {selectableDestStops.length === 0 && (
                  <option value="">No approved stops yet</option>
                )}
                {selectableDestStops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {!s.terminalApproved || !s.alightingAllowed ? ' (Unverified)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFindRides}
            disabled={searching || !pickupStopId || !destinationStopId}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] hover:bg-[#33EAFF] disabled:opacity-50 text-[#0B132B] font-bold py-3 px-4 text-sm transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
            {searching ? 'Checking departures...' : 'Find available rides'}
          </button>

          <p className="text-[11px] text-slate-400">
            Pay operator directly — Corridora does not process payments in this MVP.
          </p>
        </section>

        {/* Results */}
        {searchError && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-3 text-sm text-red-200"
          >
            {searchError}
          </div>
        )}

        {searched && !searchError && (
          <section className="space-y-2.5" aria-label="Available departures">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-white">
                Closest / earliest departures
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {trips.length} shown (max 3)
              </span>
            </div>

            {trips.length === 0 ? (
              <div className="rounded-2xl bg-[#131B36] border border-white/10 p-5 text-center text-sm text-slate-400">
                No scheduled departures match those stops right now.
              </div>
            ) : (
              trips.map((trip) => (
                <article
                  key={trip.id}
                  className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-white truncate">
                        {trip.vehicleLabel}{' '}
                        <span className="text-xs font-mono text-slate-400 font-normal">
                          {trip.plateNumber}
                        </span>
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Driver: {trip.driverName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-extrabold text-[#00E5FF] tabular-nums leading-none">
                        {formatNairaFromMinor(trip.fareMinor, trip.currency)}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-1">
                        Departs {formatTimeShort(trip.departureAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                    <span className="tabular-nums font-medium text-emerald-300">
                      {trip.seatsAvailable} seat{trip.seatsAvailable === 1 ? '' : 's'} left
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {trip.distanceKm !== null
                        ? `${trip.distanceKm.toFixed(1)} km straight-line (${
                            trip.distanceBasis === 'fresh_vehicle_gps'
                              ? 'fresh vehicle GPS'
                              : 'stop pin'
                          })`
                        : formatFreshnessLabel(trip.locationFreshness)}
                    </span>
                  </div>

                  {trip.unavailableReason && (
                    <p className="text-xs text-amber-200">{trip.unavailableReason}</p>
                  )}

                  <button
                    type="button"
                    disabled={!trip.bookable || reservingTripId === trip.id}
                    onClick={() => handleReserveSeat(trip)}
                    className="w-full rounded-xl bg-white/10 hover:bg-[#00E5FF] hover:text-[#0B132B] disabled:opacity-45 text-white font-bold py-2.5 text-sm transition-colors cursor-pointer"
                  >
                    {reservingTripId === trip.id ? 'Reserving...' : 'Reserve seat'}
                  </button>
                </article>
              ))
            )}
          </section>
        )}
      </div>
    </div>
  );
}
