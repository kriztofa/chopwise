import { useEffect, useMemo } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cn } from '../../lib/format';

// Pins drawn with HTML so they match the brand and need no image files.
const pin = (bg, label) => L.divIcon({
  className: '',
  html: `<div style="background:${bg};color:#fff;width:34px;height:34px;border-radius:9999px;display:grid;place-items:center;font:700 13px/1 'Plus Jakarta Sans',system-ui;box-shadow:0 0 0 3px #fff,0 4px 12px rgba(0,0,0,.25)">${label}</div>`,
  iconSize: [34, 34], iconAnchor: [17, 17],
});
const ICONS = {
  restaurant: pin('#e8492a', '🍲'),
  home: pin('#1c1917', '⌂'),
  rider: pin('#d97706', '🛵'),
};

function FitBounds({ points, follow }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 15);
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 16 });
  }, follow ? [key] : [map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/**
 * Restaurant, drop-off and (when known) the rider's live position and route.
 * Coordinates come from the server; nothing is invented here.
 */
export default function DeliveryMap({ restaurant, dropoff, rider, path = [], className, follow = true }) {
  const points = useMemo(() => [
    restaurant && [restaurant.latitude, restaurant.longitude],
    dropoff && [dropoff.latitude, dropoff.longitude],
    rider?.latitude != null && [rider.latitude, rider.longitude],
  ].filter(Boolean), [restaurant, dropoff, rider]);
  if (!points.length) return null;
  return (
    <div className={cn('relative z-0 overflow-hidden rounded-[var(--radius-card)] border border-ink-100', className)}>
      <MapContainer center={points[0]} zoom={14} scrollWheelZoom={false} className="h-full w-full" attributionControl>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' maxZoom={19} />
        {restaurant && <Marker position={[restaurant.latitude, restaurant.longitude]} icon={ICONS.restaurant}><Tooltip>{restaurant.name ?? 'Restaurant'}</Tooltip></Marker>}
        {dropoff && <Marker position={[dropoff.latitude, dropoff.longitude]} icon={ICONS.home}><Tooltip>{dropoff.label ?? 'Delivery address'}</Tooltip></Marker>}
        {path.length > 1 && <Polyline positions={path.map((p) => [p.latitude, p.longitude])} pathOptions={{ color: '#d97706', weight: 4, opacity: 0.8 }} />}
        {rider?.latitude != null && <Marker position={[rider.latitude, rider.longitude]} icon={ICONS.rider} zIndexOffset={1000}><Tooltip>{rider.label ?? 'Rider'}</Tooltip></Marker>}
        <FitBounds points={points} follow={follow} />
      </MapContainer>
    </div>
  );
}
