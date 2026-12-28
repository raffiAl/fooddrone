import { useEffect, useRef, type ReactElement } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { Maximize2 } from 'lucide-react'
import type { TrackPoint } from '../../types/api'
import { destinationIcon, droneIcon, pickupIcon } from './icons'

interface TrackingMapProps {
  pickup: { lat: number; lng: number } | null
  destination: { lat: number; lng: number } | null
  drone: { lat: number; lng: number } | null
  recentPositions: TrackPoint[]
  /** Berubah saat fase pengiriman berubah → peta re-fit ke seluruh rute. */
  phaseKey: string
}

const FIT_PADDING: L.FitBoundsOptions = { padding: [40, 40], maxZoom: 16 }

function FitBounds({ points, phaseKey }: { points: [number, number][]; phaseKey: string }) {
  const map = useMap()
  const firstRun = useRef(true)

  useEffect(() => {
    const pts = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    if (pts.length === 0) return
    if (!firstRun.current && pts.length < 2) return
    map.fitBounds(L.latLngBounds(pts), { ...FIT_PADDING, animate: true })
    firstRun.current = false
    // Re-fit hanya saat fase berubah (bukan tiap titik telemetri).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phaseKey])

  return null
}

/** Peta tracking: marker merchant + tujuan + drone (bergerak mulus) + polyline jejak. */
export function TrackingMap({
  pickup,
  destination,
  drone,
  recentPositions,
  phaseKey,
}: TrackingMapProps): ReactElement {
  const mapRef = useRef<L.Map | null>(null)

  const points: [number, number][] = []
  if (pickup) points.push([pickup.lat, pickup.lng])
  if (destination) points.push([destination.lat, destination.lng])
  if (drone) points.push([drone.lat, drone.lng])

  const trail: [number, number][] = recentPositions.map((p) => [p.lat, p.lng])

  return (
    <div className="relative overflow-hidden rounded-xl ring-1 ring-black/5">
      <MapContainer center={[-6.93194, 106.9269]} zoom={15} className="h-64 w-full" ref={mapRef}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon} />}
        {destination && <Marker position={[destination.lat, destination.lng]} icon={destinationIcon} />}
        {drone && <Marker position={[drone.lat, drone.lng]} icon={droneIcon} />}
        {trail.length >= 2 && (
          <Polyline positions={trail} pathOptions={{ color: '#006398', weight: 3, opacity: 0.75 }} />
        )}
        <FitBounds points={points} phaseKey={phaseKey} />
      </MapContainer>
      <button
        type="button"
        aria-label="Pusatkan peta ke seluruh rute"
        title="Pusatkan peta"
        onClick={() => {
          const map = mapRef.current
          if (!map || points.length === 0) return
          map.fitBounds(L.latLngBounds(points), FIT_PADDING)
        }}
        className="absolute right-3 top-3 z-[500] grid size-9 place-items-center rounded-lg bg-white/95 text-ink shadow-card transition hover:bg-white"
      >
        <Maximize2 size={16} />
      </button>
    </div>
  )
}
