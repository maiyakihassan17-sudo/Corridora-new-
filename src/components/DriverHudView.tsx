import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { DriverTripDTO } from '../types/mvp';
import {
  buildGoogleMapsLink,
  formatBookingStatusLabel,
  formatFreshnessLabel,
  formatNairaFromMinor,
  formatPickupZoneLabel,
  formatTimeShort,
  formatTripStatusLabel,
} from '../utils/format';
import { IncidentForm } from './IncidentForm';

const NEXT_TRIP_STATUS: Record<string, { next: 'boarding' | 'in_progress' | 'completed'; label: string } | undefined> = {
  scheduled: { next: 'boarding', label: 'Start boarding' },
  boarding: { next: 'in_progress', label: 'Depart / In progress' },
  in_progress: { next: 'completed', label: 'Complete trip' },
};

export function DriverHudView() {
  const [trips, setTrips] = useState<DriverTripDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sharingGps, setSharingGps] = useState(false);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [incidentTripId, setIncidentTripId] = useState<string | null>(null);

  const loadAssignments = useCallback(async () => {
    try {
      const res = await authFetch('/api/driver/assignments');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not load driver assignments.');
        return;
      }
      setTrips(data.trips ?? []);
      setError(null);
    } catch {
      setError('Network error while loading assignments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignments();
    const timer = window.setInterval(() => {
      void loadAssignments();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadAssignments]);

  const handleShareDriverLocation = () => {
    setNotice(null);
    setError(null);
    if (!navigator.geolocation) {
      setError('Location is not available on this device.');
      return;
    }
    setSharingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await authFetch('/api/driver/location', {
            method: 'POST',
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyM: pos.coords.accuracy,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data.error ?? 'Could not share foreground location.');
          } else {
            setNotice('Foreground vehicle location updated (valid as fresh for 2 minutes).');
            await loadAssignments();
          }
        } catch {
          setError('Network error while updating location.');
        } finally {
          setSharingGps(false);
        }
      },
      () => {
        setError('Location permission denied. Continue boarding at the approved stop.');
        setSharingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const handleAcceptPickup = async (bookingId: string) => {
    setBusyId(bookingId);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch(`/api/driver/bookings/${bookingId}/accept`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not accept pickup.');
        return;
      }
      setNotice('Pickup accepted. Ask the passenger for their 4-digit PIN at the approved stop.');
      await loadAssignments();
    } catch {
      setError('Network error while accepting pickup.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyPin = async (bookingId: string) => {
    const pin = (pinInputs[bookingId] ?? '').trim();
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter the 4-digit boarding PIN.');
      return;
    }
    setBusyId(bookingId);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch(`/api/driver/bookings/${bookingId}/board`, {
        method: 'POST',
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'PIN verification failed.');
        await loadAssignments();
        return;
      }
      setPinInputs((prev) => ({ ...prev, [bookingId]: '' }));
      setNotice('PIN verified. Passenger marked as boarded.');
      await loadAssignments();
    } catch {
      setError('Network error while verifying PIN.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceTrip = async (tripId: string, next: 'boarding' | 'in_progress' | 'completed') => {
    setBusyId(tripId);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch(`/api/driver/trips/${tripId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not update trip status.');
        return;
      }
      setNotice(`Trip moved to ${formatTripStatusLabel(next)}.`);
      await loadAssignments();
    } catch {
      setError('Network error while updating trip status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Driver assignments</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Foreground GPS only while this screen is open. Board only at approved stops.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShareDriverLocation}
            disabled={sharingGps || trips.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] hover:bg-[#33EAFF] disabled:opacity-50 text-[#0B132B] text-xs font-bold px-3.5 py-2.5 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            {sharingGps ? 'Updating...' : 'Share foreground GPS'}
          </button>
          <button
            type="button"
            onClick={() => void loadAssignments()}
            aria-label="Refresh driver assignments"
            className="w-9 h-9 rounded-xl bg-[#1C2541] border border-white/10 text-slate-200 hover:text-[#00E5FF] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-4 py-2.5 text-sm text-emerald-100">
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400 py-10 text-center">Loading assigned trips...</p>
      ) : trips.length === 0 ? (
        <div className="rounded-2xl bg-[#1C2541] border border-white/10 p-8 text-center">
          <p className="text-base font-semibold text-white">No active assigned trips</p>
          <p className="text-sm text-slate-400 mt-1">
            Dispatch must assign a departure to your account before pickups appear here.
          </p>
        </div>
      ) : (
        trips.map((trip) => {
          const nextStep = NEXT_TRIP_STATUS[trip.status];
          return (
            <section
              key={trip.id}
              className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#00E5FF]/15 text-[#00E5FF]">
                      {formatTripStatusLabel(trip.status)}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      Departs {formatTimeShort(trip.departureAt)}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-1.5">
                    {trip.originStopName} → {trip.destinationStopName}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {trip.vehicleLabel} · <span className="font-mono">{trip.plateNumber}</span> ·{' '}
                    <span className="tabular-nums">{formatNairaFromMinor(trip.fareMinor, trip.currency)}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {formatFreshnessLabel(trip.latestLocation?.freshness ?? 'unavailable')}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-2">
                  {nextStep && (
                    <button
                      type="button"
                      disabled={busyId === trip.id}
                      onClick={() => handleAdvanceTrip(trip.id, nextStep.next)}
                      className="rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-[#0B132B] text-xs font-bold px-3.5 py-2 cursor-pointer"
                    >
                      {nextStep.label}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setIncidentTripId((prev) => (prev === trip.id ? null : trip.id))
                    }
                    className="text-xs text-amber-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Report incident
                  </button>
                </div>
              </div>

              {incidentTripId === trip.id && (
                <IncidentForm
                  tripId={trip.id}
                  onClose={() => setIncidentTripId(null)}
                  onSubmitted={(msg) => setNotice(msg)}
                />
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Pickup requests ({trip.bookings.length})
                </h3>

                {trip.bookings.length === 0 ? (
                  <p className="text-sm text-slate-400 bg-[#0B132B]/50 rounded-xl px-4 py-3">
                    No active passenger bookings on this trip yet.
                  </p>
                ) : (
                  trip.bookings.map((b) => (
                    <article
                      key={b.id}
                      className="rounded-xl bg-[#0B132B]/70 border border-white/10 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">
                            {b.passengerName} · Seat{' '}
                            <span className="tabular-nums">{b.seatNumber}</span>
                          </p>
                          <p className="text-xs text-slate-300">
                            {b.pickupStopName} → {b.destinationStopName}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatPickupZoneLabel(b.pickupZoneStatus)}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-slate-200">
                          {formatBookingStatusLabel(b.status)}
                        </span>
                      </div>

                      {b.riderLatitude !== null && b.riderLongitude !== null && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11px] text-amber-100">
                          <span>GPS hint only — never stop on unapproved roadside.</span>
                          <a
                            href={buildGoogleMapsLink(b.riderLatitude, b.riderLongitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#00E5FF] hover:underline"
                          >
                            Open map pin
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}

                      {b.status === 'requested' && (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleAcceptPickup(b.id)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] hover:bg-[#33EAFF] disabled:opacity-50 text-[#0B132B] text-xs font-bold px-4 py-2 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Accept pickup
                        </button>
                      )}

                      {b.status === 'driver_accepted' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <label htmlFor={`pin-${b.id}`} className="sr-only">
                            4-digit boarding PIN for {b.passengerName}
                          </label>
                          <input
                            id={`pin-${b.id}`}
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            disabled={Boolean(b.pinLockedAt)}
                            value={pinInputs[b.id] ?? ''}
                            onChange={(e) =>
                              setPinInputs((prev) => ({
                                ...prev,
                                [b.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                              }))
                            }
                            placeholder="4-digit PIN"
                            className="w-32 rounded-xl bg-[#131B36] border border-white/15 px-3 py-2 text-sm font-mono tracking-widest text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-slate-500"
                          />
                          <button
                            type="button"
                            disabled={busyId === b.id || Boolean(b.pinLockedAt)}
                            onClick={() => handleVerifyPin(b.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-[#0B132B] text-xs font-bold px-4 py-2 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Verify & board
                          </button>
                          {b.pinLockedAt ? (
                            <span className="text-xs text-red-300 font-medium">
                              Locked (5 failed tries) — contact dispatch
                            </span>
                          ) : b.pinFailedAttempts > 0 ? (
                            <span className="text-xs text-amber-300 tabular-nums">
                              {b.pinFailedAttempts}/5 failed attempts
                            </span>
                          ) : null}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
