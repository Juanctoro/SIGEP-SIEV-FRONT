import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, PackageCheck, Send, XCircle } from 'lucide-react'
import { formatPrice } from '../../market/lib/format'
import { button, cx } from '../styles'
import { changeQuoteStatus } from './quotesApi'

const ACTIONS = {
  enviada: {
    icon: Send, tone: 'bg-[#eceefb] text-secundario', confirm: 'Marcar como enviada', buttonTone: 'secondary',
    title: '¿Marcar como enviada?',
    text: 'Registra la fecha de envío. Envía el PDF al cliente por tu medio habitual (correo o WhatsApp); el sistema no lo envía.',
  },
  aprobada: {
    icon: PackageCheck, tone: 'bg-[#e7f6ec] text-[#1d6b37]', confirm: 'Aprobar y reservar stock', buttonTone: 'primary',
    title: '¿El cliente aprobó la cotización?',
    text: 'Se validará el stock y se descontarán estas cantidades como reservadas para esta cotización. Si falta stock de algún producto, no se aprueba ni se reserva nada.',
  },
  rechazada: {
    icon: XCircle, tone: 'bg-[#fdecea] text-[#c4321c]', confirm: 'Marcar como rechazada', buttonTone: 'danger',
    title: '¿El cliente rechazó la cotización?',
    text: 'La cotización queda cerrada como rechazada y ya no se podrá editar. No se mueve stock.',
  },
}

export default function StatusDialog({ quote, target, onClose, onChanged }) {
  const action = ACTIONS[target]
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null) // { message, shortages }
  const cancelRef = useRef(null)
  const Icon = failure ? AlertTriangle : action.icon

  useEffect(() => { cancelRef.current?.focus() }, [])
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function confirm() {
    setBusy(true)
    setFailure(null)
    try {
      onChanged(await changeQuoteStatus(quote.id, target))
    } catch (error) {
      setFailure({ message: error.message, shortages: error.data?.shortages ?? [] })
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="status-title">
      <button type="button" className="adm-fade-in absolute inset-0 bg-[#0d0f2b]/45" onClick={() => !busy && onClose()} aria-label="Cancelar" tabIndex={-1} />
      <div className="adm-pop relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <span className={cx('mb-4 grid size-11 place-items-center rounded-full', failure ? 'bg-[#fdecea] text-[#c4321c]' : action.tone)}><Icon size={20} /></span>
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-principal">{quote.number} · {quote.client_name}</p>
        <h2 id="status-title" className="mb-2 text-[17px] font-semibold">{failure ? 'No se pudo aprobar' : action.title}</h2>
        <p className="mb-4 text-[14px] leading-relaxed text-[#5a5d6c]" role={failure ? 'alert' : undefined}>{failure ? failure.message : action.text}</p>

        {failure?.shortages.length > 0 && (
          <div className="mb-5 overflow-hidden rounded-xl border border-[#f3d2cc]">
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Productos sin stock suficiente</caption>
              <thead className="bg-[#fff8f6] text-[11px] font-semibold uppercase tracking-[.06em] text-[#a3412b]">
                <tr><th scope="col" className="px-3 py-2">Producto</th><th scope="col" className="px-3 py-2 text-right">Requerido</th><th scope="col" className="px-3 py-2 text-right">Disponible</th></tr>
              </thead>
              <tbody className="divide-y divide-[#f8e3de]">
                {failure.shortages.map((s) => (
                  <tr key={s.product}><td className="px-3 py-2"><span className="block font-semibold">{s.name}</span><span className="text-[12px] text-[#8a8d9c]">{s.code}</span></td><td className="px-3 py-2 text-right tabular-nums">{s.requested}</td><td className="px-3 py-2 text-right font-semibold tabular-nums text-[#c4321c]">{s.available}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="m-0 bg-[#fff8f6] px-3 py-2 text-[12px] text-[#7a3a2b]">Registra una entrada en Movimientos o ajusta las cantidades y vuelve a intentarlo.</p>
          </div>
        )}

        {target === 'aprobada' && !failure && (
          <ul className="m-0 mb-5 max-h-48 list-none divide-y divide-[#f0f1f6] overflow-y-auto rounded-xl border border-[#eceef4] p-0 text-[13px]">
            {quote.items.length === 0 && <li className="px-3 py-2 text-[#7a7d8c]">Solo mano de obra: no hay stock que reservar.</li>}
            {quote.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate">{item.name} <span className="text-[#8a8d9c]">· {item.code}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{item.quantity} {item.unit}</span>
              </li>
            ))}
          </ul>
        )}

        {target === 'aprobada' && !failure && <p className="mb-5 flex items-center gap-2 text-[13px] text-[#5a5d6c]"><CheckCircle2 size={15} className="text-[#1d8a4a]" /> Total aprobado: <strong className="text-[#1f2230]">{formatPrice(Number(quote.total))}</strong></p>}

        <div className="flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onClose} disabled={busy} className={button('ghost')}>{failure ? 'Cerrar' : 'Cancelar'}</button>
          {!failure && <button type="button" onClick={confirm} disabled={busy} className={button(action.buttonTone, 'min-w-44')}>{busy ? 'Guardando…' : action.confirm}</button>}
        </div>
      </div>
    </div>
  )
}
