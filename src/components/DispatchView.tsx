import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, RefreshCw, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type {
  CorridorStopDTO,
  DispatchFleetDTO,
  DispatchOverviewDTO,
  HubType,
} from '../types/mvp';
import {
  formatBookingStatusLabel,
  formatDateTimeShort,
  formatNairaFromMinor,
  formatTripStatusLabel,
} from '../utils/format';

interface DispatchViewProps {
  onStopsUpdated: () => void;
}

function defaultDepartureInput(): string {
  const d = new Date(Date.now() + 60 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function DispatchView({ onStopsUpdated }: DispatchViewProps) {
  const [overview, setOverview] = useState<DispatchOverviewDTO | null>(null);
  const [fleet, setFleet] = useState<DispatchFleetDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Publish trip form
  const [vehicleId, setVehicleId] = useState('');
  const [driverUserId, setDriverUserId] = useState('');
  const [originStopId, setOriginStopId] = useState('');
  const [destinationStopId, setDestinationStopId] = useState('');
  const [departureLocal, setDepartureLocal] = useState(defaultDepartureInput);
  const [fareNaira, setFareNaira] = useState('1500');
  const [publishing, setPublishing] = useState(false);

  // Stop policy editor
  const [editingStop, setEditingStop] = useState<CorridorStopDTO | null>(null);
  const [stopHubType, setStopHubType] = useState<HubType>('feeder');
  const [stopTerminalApproved, setStopTerminalApproved] = useState(false);
  const [stopBoardingAllowed, setStopBoardingAllowed] = useState(false);
  const [stopAlightingAllowed, setStopAlightingAllowed] = useState(false);
  const [stopNote, setStopNote] = useState('');
  const [savingStop, setSavingStop] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [ovRes, flRes] = await Promise.all([
        authFetch('/api/dispatch/overview'),
        authFetch('/api/dispatch/drivers-and-vehicles'),
      ]);
      const ovData = await ovRes.json();
      const flData = await flRes.json();
      if (!ovRes.ok) {
        setError(ovData.error ?? 'Could not load dispatch overview.');
        return;
      }
      if (!flRes.ok) {
        setError(flData.error ?? 'Could not load vehicles and drivers.');
        return;
      }
      setOverview(ovData);
      setFleet(flData);
      setError(null);

      if (!vehicleId && flData.vehicles?.[0]) setVehicleId(flData.vehicles[0].id);
      if (!driverUserId && flData.drivers?.[0]) setDriverUserId(flData.drivers[0].id);
      if (!originStopId && ovData.stops?.[0]) setOriginStopId(ovData.stops[0].id);
      if (!destinationStopId && ovData.stops?.length > 1) {
        setDestinationStopId(ovData.stops[ovData.stops.length - 1].id);
      }
    } catch {
      setError('Network error while loading dispatch board.');
    } finally {
      setLoading(false);
    }
  }, [vehicleId, driverUserId, originStopId, destinationStopId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePublishTrip = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    setPublishing(true);
    try {
      const iso = new Date(departureLocal).toISOString();
      const res = await authFetch('/api/dispatch/trips', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId,
          driverUserId,
          originStopId,
          destinationStopId,
          departureAt: iso,
          fareNaira: Number(fareNaira),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not publish departure.');
        return;
      }
      setNotice('Departure published to Corridor 1 service board.');
      await loadData();
    } catch {
      setError('Network error while publishing departure.');
    } finally {
      setPublishing(false);
    }
  };

  const openStopEditor = (stop: CorridorStopDTO) => {
    setEditingStop(stop);
    setStopHubType(stop.hubType);
    setStopTerminalApproved(stop.terminalApproved);
    setStopBoardingAllowed(stop.boardingAllowed);
    setStopAlightingAllowed(stop.alightingAllowed);
    setStopNote('');
  };

  const handleSaveStopPolicy = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingStop) return;
    setSavingStop(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch(`/api/dispatch/stops/${editingStop.id}/approval`, {
        method: 'POST',
        body: JSON.stringify({
          hubType: stopHubType,
          terminalApproved: stopTerminalApproved,
          boardingAllowed: stopBoardingAllowed,
          alightingAllowed: stopAlightingAllowed,
          approvalNote: stopNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not update stop policy.');
        return;
      }
      setNotice(`Stop policy updated for ${editingStop.name} and recorded in audit log.`);
      setEditingStop(null);
      onStopsUpdated();
      await loadData();
    } catch {
      setError('Network error while updating stop policy.');
    } finally {
      setSavingStop(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center text-sm text-slate-400">
        Loading dispatch board...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Dispatch service board</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Schedule committed departures, supervise bookings, and maintain human-approved
            stop records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C2541] border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#00E5FF]/50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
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

      {/* Publish departure form */}
      <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-4">
          <CalendarPlus className="w-4 h-4 text-[#00E5FF]" />
          <h2 className="text-base font-bold text-white">Publish departure</h2>
        </div>

        <form onSubmit={handlePublishTrip} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="disp-vehicle" className="block text-xs text-slate-300 mb-1">
              Vehicle
            </label>
            <select
              id="disp-vehicle"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white"
            >
              {(fleet?.vehicles ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.publicLabel} ({v.registrationNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-driver" className="block text-xs text-slate-300 mb-1">
              Driver
            </label>
            <select
              id="disp-driver"
              value={driverUserId}
              onChange={(e) => setDriverUserId(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white"
            >
              {(fleet?.drivers ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.displayName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-fare" className="block text-xs text-slate-300 mb-1">
              Fare (NGN, collected by operator)
            </label>
            <input
              id="disp-fare"
              type="number"
              min={100}
              max={100000}
              step={50}
              value={fareNaira}
              onChange={(e) => setFareNaira(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="disp-origin" className="block text-xs text-slate-300 mb-1">
              Origin stop
            </label>
            <select
              id="disp-origin"
              value={originStopId}
              onChange={(e) => setOriginStopId(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white"
            >
              {(overview?.stops ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-dest" className="block text-xs text-slate-300 mb-1">
              Destination stop
            </label>
            <select
              id="disp-dest"
              value={destinationStopId}
              onChange={(e) => setDestinationStopId(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white"
            >
              {(overview?.stops ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="disp-time" className="block text-xs text-slate-300 mb-1">
              Departure time
            </label>
            <input
              id="disp-time"
              type="datetime-local"
              value={departureLocal}
              onChange={(e) => setDepartureLocal(e.target.value)}
              className="w-full rounded-xl bg-[#0B132B] border border-white/15 px-3 py-2 text-sm text-white tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-1">
            <button
              type="submit"
              disabled={publishing}
              className="rounded-xl bg-[#00E5FF] hover:bg-[#33EAFF] disabled:opacity-50 text-[#0B132B] text-sm font-bold px-5 py-2.5 cursor-pointer"
            >
              {publishing ? 'Publishing...' : 'Publish departure'}
            </button>
          </div>
        </form>
      </section>

      {/* Trips + bookings */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-white">
            Scheduled trips ({overview?.trips.length ?? 0})
          </h2>
          <div className="space-y-2 max-h-[360px] overflow-y-auto corridora-scroll pr-1">
            {(overview?.trips ?? []).map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-[#0B132B]/70 border border-white/10 p-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {t.originStopName} → {t.destinationStopName}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t.vehicleLabel} · {t.driverName}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {formatDateTimeShort(t.departureAt)} ·{' '}
                    {formatNairaFromMinor(t.fareMinor, t.currency)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-slate-200">
                    {formatTripStatusLabel(t.status)}
                  </span>
                  <p className="text-[11px] text-slate-400 tabular-nums mt-1">
                    {t.activeBookings}/{t.capacity} reserved
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-white">
            Recent reservations ({overview?.bookings.length ?? 0})
          </h2>
          <div className="space-y-2 max-h-[360px] overflow-y-auto corridora-scroll pr-1">
            {(overview?.bookings ?? []).length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                No reservations yet.
              </p>
            ) : (
              (overview?.bookings ?? []).map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl bg-[#0B132B]/70 border border-white/10 p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {b.passengerName} · Seat {b.seatNumber}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {b.pickupStopName} → {b.destinationStopName}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-slate-200 shrink-0">
                    {formatBookingStatusLabel(b.status)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Stop policy table */}
      <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Stop policy registry</h2>
            <p className="text-xs text-slate-400">
              All changes require a human approval note and write an audit event.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2 pr-3 font-semibold">#</th>
                <th className="py-2 pr-3 font-semibold">Stop</th>
                <th className="py-2 pr-3 font-semibold">Coords</th>
                <th className="py-2 pr-3 font-semibold">Type</th>
                <th className="py-2 pr-3 font-semibold">Terminal</th>
                <th className="py-2 pr-3 font-semibold">Board / Alight</th>
                <th className="py-2 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-slate-200">
              {(overview?.stops ?? []).map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3 tabular-nums text-slate-400">{s.sequenceNo}</td>
                  <td className="py-2.5 pr-3 font-semibold text-white">
                    {s.name}
                    {s.approvalNote && (
                      <p className="text-[11px] font-normal text-slate-400 mt-0.5 max-w-xs truncate">
                        {s.approvalNote}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400 tabular-nums">
                    {s.latitude !== null && s.longitude !== null
                      ? `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`
                      : 'Not surveyed'}
                  </td>
                  <td className="py-2.5 pr-3 capitalize">{s.hubType}</td>
                  <td className="py-2.5 pr-3">
                    {s.terminalApproved ? (
                      <span className="text-emerald-300 font-semibold">Approved</span>
                    ) : (
                      <span className="text-amber-300">Unapproved</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {s.boardingAllowed ? 'Yes' : 'No'} / {s.alightingAllowed ? 'Yes' : 'No'}
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => openStopEditor(s)}
                      className="text-[#00E5FF] hover:underline font-semibold cursor-pointer"
                    >
                      Edit policy
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editingStop && (
          <form
            onSubmit={handleSaveStopPolicy}
            className="mt-4 rounded-xl bg-[#0B132B] border border-[#00E5FF]/35 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold text-white">
              Update stop policy: {editingStop.name}
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label htmlFor="stop-hub-type" className="block text-slate-300 mb-1">
                  Hub type
                </label>
                <select
                  id="stop-hub-type"
                  value={stopHubType}
                  onChange={(e) => setStopHubType(e.target.value as HubType)}
                  className="w-full rounded-lg bg-[#131B36] border border-white/15 px-2.5 py-2 text-white"
                >
                  <option value="terminal">Terminal</option>
                  <option value="feeder">Feeder</option>
                  <option value="restricted">Restricted</option>
                </select>
              </div>
              <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stopTerminalApproved}
                  onChange={(e) => setStopTerminalApproved(e.target.checked)}
                />
                Terminal approved
              </label>
              <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stopBoardingAllowed}
                  onChange={(e) => setStopBoardingAllowed(e.target.checked)}
                />
                Boarding allowed
              </label>
              <label className="flex items-center gap-2 pt-5 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stopAlightingAllowed}
                  onChange={(e) => setStopAlightingAllowed(e.target.checked)}
                />
                Alighting allowed
              </label>
            </div>
            <div>
              <label htmlFor="stop-note" className="block text-xs text-slate-300 mb-1">
                Human approval note (required, min 10 chars)
              </label>
              <input
                id="stop-note"
                type="text"
                value={stopNote}
                onChange={(e) => setStopNote(e.target.value)}
                placeholder="e.g. Field bay checked with operator lead on 30 Dec 2026"
                className="w-full rounded-lg bg-[#131B36] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStop(null)}
                className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStop || stopNote.trim().length < 10}
                className="px-4 py-1.5 rounded-lg bg-[#00E5FF] disabled:opacity-50 text-[#0B132B] text-xs font-bold cursor-pointer"
              >
                {savingStop ? 'Saving...' : 'Save policy'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Incidents & audit events */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-bold text-white">
              Incidents ({overview?.incidents.length ?? 0})
            </h2>
          </div>
          {(overview?.incidents ?? []).length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No incident records logged.</p>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto corridora-scroll">
              {(overview?.incidents ?? []).map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-xl bg-[#0B132B]/70 border border-amber-400/20 p-3 text-xs"
                >
                  <p className="font-semibold text-white">
                    {inc.incidentType.replaceAll('_', ' ')} · {inc.reporterName}
                  </p>
                  <p className="text-slate-300 mt-1">{inc.description}</p>
                  <p className="text-slate-500 mt-1 tabular-nums">
                    {formatDateTimeShort(inc.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-[#1C2541] border border-white/10 p-4 sm:p-5 space-y-3">
          <h2 className="text-base font-bold text-white">
            Audit events ({overview?.auditEvents.length ?? 0})
          </h2>
          <div className="space-y-2 max-h-[260px] overflow-y-auto corridora-scroll">
            {(overview?.auditEvents ?? []).map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl bg-[#0B132B]/70 border border-white/10 p-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[#00E5FF] truncate">{ev.action}</p>
                  <p className="text-slate-400 truncate">
                    {ev.entityType} · {ev.entityId.slice(0, 8)}
                  </p>
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                  {formatDateTimeShort(ev.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
