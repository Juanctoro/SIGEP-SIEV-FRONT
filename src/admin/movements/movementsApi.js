// Historial de inventario: /api/movements/ (solo is_staff). Las reservas las crea la aprobación de cotizaciones.
import { api } from '../../lib/api'

export const KIND_META = {
  entrada: { label: 'Entrada', tone: 'green', sign: '+' },
  salida: { label: 'Salida', tone: 'orange', sign: '−' },
  transferencia: { label: 'Transferencia', tone: 'indigo', sign: '' },
  reserva: { label: 'Reserva', tone: 'gray', sign: '−' },
}

export function listMovements(params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString()
  return api(`/api/movements/${query ? `?${query}` : ''}`)
}

export function createMovement({ product, kind, quantity, to_location, reference, notes }) {
  return api('/api/movements/', {
    method: 'POST',
    body: { product, kind, quantity: kind === 'transferencia' ? 0 : Number(quantity), to_location: to_location?.trim() ?? '', reference: reference?.trim() ?? '', notes: notes?.trim() ?? '' },
  })
}
