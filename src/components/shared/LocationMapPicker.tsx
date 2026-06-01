import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet's default marker icon when bundled (Vite breaks the auto-detect path).
// Use CDN icon URLs — no need to import asset files.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

export const MUKTAINAGAR_CENTER = { lat: 21.0758, lng: 75.9817 };

export interface Coords { lat: number; lng: number }

interface Props {
  value: Coords | null;
  onChange: (c: Coords) => void;
  /** If provided, used as the initial map center when no value is set. */
  initialCenter?: Coords;
  /** Map container height in px. */
  height?: number;
}

/** Captures map taps and drops/moves the pin. */
function ClickCapture({ onPick }: { onPick: (c: Coords) => void }) {
  useMapEvents({
    click(e) {
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

/** Recenters the map when `center` changes (e.g. GPS update). */
function Recenter({ center, zoom }: { center: Coords; zoom?: number }) {
  const map = useMap();
  const last = useRef<string>('');
  useEffect(() => {
    const key = `${center.lat},${center.lng},${zoom ?? ''}`;
    if (last.current === key) return;
    last.current = key;
    map.setView([center.lat, center.lng], zoom ?? map.getZoom(), { animate: true });
  }, [center.lat, center.lng, zoom, map]);
  return null;
}

export function LocationMapPicker({ value, onChange, initialCenter, height = 220 }: Props) {
  const startCenter = useMemo<Coords>(
    () => value ?? initialCenter ?? MUKTAINAGAR_CENTER,
    // Only on first render — subsequent centering is done via <Recenter>.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const startZoom = value ? 16 : initialCenter ? 15 : 14;

  const activeCenter = value ?? initialCenter ?? null;

  return (
    <div className="rounded-lg overflow-hidden border border-border" style={{ height }}>
      <MapContainer
        center={[startCenter.lat, startCenter.lng]}
        zoom={startZoom}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ClickCapture onPick={onChange} />
        {activeCenter && <Recenter center={activeCenter} zoom={value ? 16 : undefined} />}
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const m = e.target as L.Marker;
                const p = m.getLatLng();
                onChange({ lat: p.lat, lng: p.lng });
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
