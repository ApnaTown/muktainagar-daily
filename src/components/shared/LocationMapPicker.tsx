import { useEffect, useMemo, useRef, useState } from 'react';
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

  const [layer, setLayer] = useState<'street' | 'satellite'>('satellite');
  const dragTimer = useRef<number | null>(null);
  useEffect(() => () => { if (dragTimer.current) window.clearTimeout(dragTimer.current); }, []);

  return (
    <div className="relative rounded-lg overflow-hidden border border-border" style={{ height }}>
      <div className="absolute top-2 right-2 z-[400] flex rounded-md overflow-hidden shadow-md border border-border bg-card text-xs font-semibold">
        <button
          type="button"
          onClick={() => setLayer('street')}
          className={`px-2.5 py-1 ${layer === 'street' ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-muted'}`}
        >
          Map
        </button>
        <button
          type="button"
          onClick={() => setLayer('satellite')}
          className={`px-2.5 py-1 border-l border-border ${layer === 'satellite' ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-muted'}`}
        >
          Satellite
        </button>
      </div>
      <MapContainer
        center={[startCenter.lat, startCenter.lng]}
        zoom={startZoom}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        {layer === 'street' ? (
          <TileLayer
            key="street"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
        ) : (
          <>
            <TileLayer
              key="sat"
              attribution='Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            <TileLayer
              key="sat-labels"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </>
        )}
        <ClickCapture onPick={onChange} />
        {activeCenter && <Recenter center={activeCenter} zoom={value ? 16 : undefined} />}
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            draggable
            eventHandlers={{
              drag: (e) => {
                const m = e.target as L.Marker;
                const p = m.getLatLng();
                // Throttle: only emit when position changes by >~1m
                const last = (m as unknown as { _lastEmit?: { lat: number; lng: number } })._lastEmit;
                if (last && Math.abs(last.lat - p.lat) < 0.00001 && Math.abs(last.lng - p.lng) < 0.00001) return;
                (m as unknown as { _lastEmit?: { lat: number; lng: number } })._lastEmit = { lat: p.lat, lng: p.lng };
                if (dragTimer.current) window.clearTimeout(dragTimer.current);
                dragTimer.current = window.setTimeout(() => onChange({ lat: p.lat, lng: p.lng }), 80);
              },
              dragend: (e) => {
                if (dragTimer.current) { window.clearTimeout(dragTimer.current); dragTimer.current = null; }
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
