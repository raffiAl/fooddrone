import L from 'leaflet'

/** SVG quadcopter sederhana sebagai marker drone. */
const DRONE_SVG = `
<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="13" cy="13" r="12" fill="#006398" stroke="#ffffff" stroke-width="2"/>
  <g stroke="#ffffff" stroke-width="1.6" stroke-linecap="round">
    <line x1="7" y1="7" x2="10.5" y2="10.5"/><line x1="19" y1="7" x2="15.5" y2="10.5"/>
    <line x1="7" y1="19" x2="10.5" y2="15.5"/><line x1="19" y1="19" x2="15.5" y2="15.5"/>
  </g>
  <rect x="10.5" y="10.5" width="5" height="5" rx="1.5" fill="#ffffff"/>
</svg>`

const STORE_SVG = `
<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="13" cy="13" r="12" fill="#0B1C30" stroke="#ffffff" stroke-width="2"/>
  <g fill="#ffffff">
    <rect x="7" y="11" width="12" height="7" rx="1"/>
    <rect x="12.2" y="11" width="1.6" height="7"/>
    <path d="M6.4 8.2C6.4 7 7.4 6.4 8.4 6.4h9.2c1 0 2 .6 2 1.8l-.5 1.9H6.9L6.4 8.2z"/>
  </g>
</svg>`

const HOME_SVG = `
<svg width="26" height="26" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
  <circle cx="13" cy="13" r="12" fill="#B87500" stroke="#ffffff" stroke-width="2"/>
  <path d="M7 12.4L13 7.5l6 4.9v5.1a1.2 1.2 0 0 1-1.2 1.2H8.2A1.2 1.2 0 0 1 7 17.5v-5.1z" fill="#ffffff"/>
  <rect x="11.4" y="13.6" width="3.2" height="4.6" rx="0.8" fill="#B87500"/>
</svg>`

const PIN_SVG = `
<svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M15 37C15 37 27 24.5 27 14.5A12 12 0 1 0 3 14.5C3 24.5 15 37 15 37z" fill="#006398" stroke="#ffffff" stroke-width="2"/>
  <circle cx="15" cy="14.5" r="4.5" fill="#ffffff"/>
</svg>`

/** Marker drone — pakai kelas .drone-marker agar pergerakan antar poll halus. */
export const droneIcon = L.divIcon({
  className: '',
  html: `<div class="drone-marker">${DRONE_SVG}</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

/** Marker merchant (titik pickup). */
export const pickupIcon = L.divIcon({
  className: '',
  html: STORE_SVG,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

/** Marker tujuan pelanggan. */
export const destinationIcon = L.divIcon({
  className: '',
  html: HOME_SVG,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
})

/** Pin pemilih destinasi (bisa di-drag). */
export const pinIcon = L.divIcon({
  className: '',
  html: PIN_SVG,
  iconSize: [30, 38],
  iconAnchor: [15, 37],
})
