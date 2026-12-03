import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowRight, ArrowRightLeft, ArrowUpFromLine, X } from 'lucide-react'
import { Field } from '../ui'
import { button, cx, inputClass } from '../styles'
import { createMovement } from './movementsApi'

const KINDS = [
  { value: 'entrada', label: 'Entrada', icon: ArrowDownToLine, help: 'Llega material (compra, devolución). Suma al stock.' },
  { value: 'salida', label: 'Salida', icon: ArrowUpFromLine, help: 'Sale material (obra, consumo, venta). Resta del stock, nunca por debajo de 0.' },
  { value: 'transferencia', label: 'Transferencia', icon: ArrowRightLeft, help: 'Mueve el producto completo a otra ubicación. El stock no cambia.' },
]

function validate(values, product) {
  const errors = {}
  if (!product) errors.product = 'Elige un producto.'
  if (values.kind === 'transferencia') {
    if (!values.to_location.trim()) errors.to_location = 'Escribe la ubicación de destino.'
    else if (product && values.to_location.trim() === product.location) errors.to_location = 'Es la misma ubicación actual.'
  } else {
    const quantity = Number(values.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'Usa un número entero mayor a 0.'
    else if (values.kind === 'salida' && product && quantity > product.stock) errors.quantity = `Solo hay ${product.stock} en stock.`
  }
  return errors
}

export default function MovementDialog({ products, productId = '', onClose, onSaved }) {
  const [values, setValues] = useState({ kind: 'entrada', product: productId ? String(productId) : '', quantity: '', to_location: '', reference: '', notes: '' })
  const [errors, setErrors] = useState({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const firstRef = useRef(null)

  const sorted = useMemo(() => [...products].sort((a, b) => a.name.localeCompare(b.name, 'es')), [products])
  const locations = useMemo(() => [...new Set(products.map((p) => p.location).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [products])
  const product = products.find((p) => String(p.id) === values.product)
  const kind = KINDS.find((k) => k.value === values.kind)
  const quantity = Number(values.quantity) || 0
  const after = values.kind === 'entrada' ? (product?.stock ?? 0) + quantity : values.kind === 'salida' ? (product?.stock ?? 0) - quantity : product?.stock

  useEffect(() => { firstRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  function set(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    setFailure('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const nextErrors = validate(values, product)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setBusy(true)
    try {
      const movement = await createMovement({ ...values, product: product.id })
      onSaved(movement)
    } catch (error) {
      const fieldErrors = error.data && typeof error.data === 'object' && !error.data.detail
        ? Object.fromEntries(Object.entries(error.data).map(([key, messages]) => [key, [].concat(messages).join(' ')]))
        : {}
      setErrors(fieldErrors)
      setFailure(Object.keys(fieldErrors).length ? '' : error.message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="movement-title">
      <button type="button" className="adm-fade-in absolute inset-0 bg-[#0d0f2b]/45" onClick={() => !busy && onClose()} aria-label="Cerrar" tabIndex={-1} />
      <form noValidate onSubmit={submit} className="adm-pop relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-[#eceef4] px-6 py-5">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-principal">Inventario</p>
            <h2 id="movement-title" className="m-0 text-[19px] font-semibold tracking-[-.02em]">Registrar movimiento</h2>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="grid size-9 place-items-center rounded-lg text-[#5a5d6c] hover:bg-[#f0f1f7]" aria-label="Cerrar"><X size={18} /></button>
        </header>

        <fieldset disabled={busy} className="m-0 min-w-0 flex-1 space-y-4 overflow-y-auto border-0 px-6 py-5">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de movimiento">
            {KINDS.map(({ value, label, icon: Icon }) => (
              <button key={value} type="button" role="radio" aria-checked={values.kind === value} onClick={() => set('kind', value)}
                className={cx('flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[12px] font-semibold transition', values.kind === value ? 'border-secundario bg-[#f3f4fd] text-secundario' : 'border-[#e2e3ec] text-[#5a5d6c] hover:border-[#b9bccb]')}>
                <Icon size={18} /> {label}
              </button>
            ))}
          </div>
          <p className="m-0 text-[12px] text-[#7a7d8c]">{kind.help}</p>

          <Field id="mv-product" label="Producto" required error={errors.product}>
            <select ref={firstRef} id="mv-product" value={values.product} onChange={(e) => set('product', e.target.value)} className={inputClass} aria-invalid={Boolean(errors.product)}>
              <option value="">Selecciona un producto…</option>
              {sorted.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
            </select>
          </Field>

          {product && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f8fc] px-4 py-3 text-[13px]">
              <div className="min-w-0">
                <p className="m-0 text-[11px] text-[#7a7d8c]">Ahora</p>
                <p className="m-0 font-semibold">{product.stock} {product.unit}</p>
                <p className="m-0 truncate text-[12px] text-[#7a7d8c]">{product.location || 'Sin ubicación'}</p>
              </div>
              <ArrowRight size={18} className="shrink-0 text-[#9a9dac]" />
              <div className="min-w-0 text-right">
                <p className="m-0 text-[11px] text-[#7a7d8c]">Después</p>
                <p className={cx('m-0 font-semibold', after < 0 && 'text-[#c4321c]')}>{after} {product.unit}</p>
                <p className="m-0 truncate text-[12px] text-[#7a7d8c]">{values.kind === 'transferencia' ? values.to_location || '—' : product.location || 'Sin ubicación'}</p>
              </div>
            </div>
          )}

          {values.kind === 'transferencia' ? (
            <Field id="mv-to_location" label="Ubicación de destino" required error={errors.to_location}>
              <input id="mv-to_location" value={values.to_location} onChange={(e) => set('to_location', e.target.value)} list="mv-locations" maxLength={150} placeholder="Patio – Rack 2" className={inputClass} aria-invalid={Boolean(errors.to_location)} autoComplete="off" />
            </Field>
          ) : (
            <Field id="mv-quantity" label="Cantidad" required error={errors.quantity}>
              <input id="mv-quantity" type="number" min={1} step={1} inputMode="numeric" value={values.quantity} onChange={(e) => set('quantity', e.target.value)} className={inputClass} aria-invalid={Boolean(errors.quantity)} placeholder="0" />
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="mv-reference" label="Referencia" hint="Opcional" error={errors.reference}><input id="mv-reference" value={values.reference} onChange={(e) => set('reference', e.target.value)} maxLength={150} placeholder="Factura, remisión, OT…" className={inputClass} /></Field>
            <Field id="mv-notes" label="Observaciones" hint="Opcional" error={errors.notes}><input id="mv-notes" value={values.notes} onChange={(e) => set('notes', e.target.value)} maxLength={255} className={inputClass} /></Field>
          </div>
          <datalist id="mv-locations">{locations.map((location) => <option key={location} value={location} />)}</datalist>
        </fieldset>

        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-[#eceef4] bg-[#fafbfd] px-6 py-4">
          {failure && <p className="m-0 mr-auto text-[13px] text-[#c4321c]" role="alert">{failure}</p>}
          <button type="button" onClick={onClose} disabled={busy} className={button('ghost')}>Cancelar</button>
          <button type="submit" disabled={busy} className={button('primary', 'min-w-36')}>{busy ? 'Registrando…' : `Registrar ${kind.label.toLowerCase()}`}</button>
        </footer>
      </form>
    </div>
  )
}
