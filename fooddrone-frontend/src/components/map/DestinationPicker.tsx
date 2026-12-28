import type { ReactElement } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { SUKABUMI_CENTER } from '../../lib/geo'
import { pinIcon, pickupIcon } from './icons'

interface DestinationPickerProps {
  value: { lat: number; lng: number } | null
  onChange: (point: { lat: number; lng: number }) => void
  /** Posisi merchant (pickup) sebagai referensi di peta. */
  merchant?: { lat: number; lng: number } | null
}

function ClickCapture({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

/** Peta kecil untuk memilih titik antar: ketuk peta atau geser pin. */
export function DestinationPicker({ value, onChange, merchant }: DestinationPickerProps): ReactElement {
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-black/5">
      <MapContainer
        center={merchant ? [merchant.lat, merchant.lng] : [SUKABUMI_CENTER.lat, SUKABUMI_CENTER.lng]}
        zoom={15}
        className="h-56 w-full"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickCapture onPick={(lat, lng) => onChange({ lat, lng })} />
        {merchant && <Marker position={[merchant.lat, merchant.lng]} icon={pickupIcon} />}
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            icon={pinIcon}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const marker = e.target as L.Marker
                const { lat, lng } = marker.getLatLng()
                onChange({ lat, lng })
              },
            }}
          />
        )}
      </MapContainer>
    </div>
  )
}
