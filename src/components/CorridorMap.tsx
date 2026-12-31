import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { CorridorStopDTO, NearbyTripDTO } from '../types/mvp';

interface CorridorMapProps {
  stops: CorridorStopDTO[];
  pickupStopId: string;
  destinationStopId: string;
  riderLocation: { lat: number; lng: number } | null;
  trips: NearbyTripDTO[];
  onSelectStop?: (stopId: string) => void;
}

const DEFAULT_CENTER: [number, number] = [9.0365, 7.5168];

export function CorridorMap({
  stops,
  pickupStopId,
  destinationStopId,
  riderLocation,
  trips,
  onSelectStop,
}: CorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'corridora-dark-tiles',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const mappedStops = stops.filter(
      (s): s is CorridorStopDTO & { latitude: number; longitude: number } =>
        s.latitude !== null && s.longitude !== null
    );

    if (mappedStops.length >= 2) {
      const coords: [number, number][] = mappedStops.map((s) => [
        s.latitude,
        s.longitude,
      ]);
      L.polyline(coords, {
        color: '#00E5FF',
        weight: 3,
        opacity: 0.5,
        dashArray: '6 8',
      }).addTo(group);
    }

    for (const stop of mappedStops) {
      const isPickup = stop.id === pickupStopId;
      const isDest = stop.id === destinationStopId;
      const approved = stop.terminalApproved && (stop.boardingAllowed || stop.alightingAllowed);

      const dotColor = isPickup
        ? '#00E5FF'
        : isDest
          ? '#10B981'
          : approved
            ? '#38BDF8'
            : '#F59E0B';
      const size = isPickup || isDest ? 16 : 11;

      const icon = L.divIcon({
        className: 'corridora-stop-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${dotColor};border:2px solid #0B132B;box-shadow:0 0 0 2px rgba(11,19,43,0.7);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const statusLabel = approved
        ? stop.hubType === 'terminal'
          ? 'Approved terminal'
          : 'Approved stop'
        : stop.hubType === 'restricted'
          ? 'Restricted · unverified'
          : 'Unverified pin';

      const marker = L.marker([stop.latitude, stop.longitude], { icon }).addTo(group);
      marker.bindTooltip(
        `${stop.name} · ${statusLabel}`,
        { direction: 'top', offset: [0, -8], className: 'corridora-tooltip' }
      );

      if (onSelectStop) {
        marker.on('click', () => onSelectStop(stop.id));
      }
    }

    // Rider explicitly shared pin
    if (riderLocation) {
      const riderIcon = L.divIcon({
        className: 'corridora-stop-marker',
        html: `<div style="width:14px;height:14px;border-radius:9999px;background:#FFFFFF;border:3px solid #00E5FF;box-shadow:0 0 12px rgba(0,229,255,0.8);"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });
      L.marker([riderLocation.lat, riderLocation.lng], { icon: riderIcon })
        .addTo(group)
        .bindTooltip('Your shared location', {
          direction: 'top',
          offset: [0, -8],
          className: 'corridora-tooltip',
        });
    }

    // Show ONLY real fresh vehicle GPS pins (never simulated movement)
    for (const trip of trips) {
      if (trip.locationFreshness !== 'fresh' || !trip.vehicleLocation) continue;
      const busIcon = L.divIcon({
        className: 'corridora-bus-marker',
        html: `<div style="padding:2px 7px;border-radius:9999px;background:#00E5FF;color:#0B132B;font-size:10px;font-weight:800;border:2px solid #0B132B;white-space:nowrap;">${trip.plateNumber}</div>`,
        iconSize: [74, 22],
        iconAnchor: [37, 11],
      });
      L.marker([trip.vehicleLocation.latitude, trip.vehicleLocation.longitude], {
        icon: busIcon,
      })
        .addTo(group)
        .bindTooltip(`${trip.vehicleLabel} · Fresh GPS`, {
          direction: 'top',
          offset: [0, -12],
          className: 'corridora-tooltip',
        });
    }
  }, [stops, pickupStopId, destinationStopId, riderLocation, trips, onSelectStop]);

  return (
    <div className="relative w-full h-full min-h-[260px] rounded-2xl overflow-hidden border border-white/10 bg-[#0B132B]">
      <div ref={containerRef} className="w-full h-full min-h-[260px] z-0" />
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400] flex flex-wrap gap-1.5 text-[10px] font-medium">
        <span className="px-2 py-1 rounded-md bg-[#0B132B]/90 border border-white/10 text-slate-300 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#00E5FF]" />
          Pickup
        </span>
        <span className="px-2 py-1 rounded-md bg-[#0B132B]/90 border border-white/10 text-slate-300 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#10B981]" />
          Destination
        </span>
        <span className="px-2 py-1 rounded-md bg-[#0B132B]/90 border border-amber-400/30 text-amber-200 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
          Unverified pin
        </span>
      </div>
    </div>
  );
}
