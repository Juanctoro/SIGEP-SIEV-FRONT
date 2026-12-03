import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, History, Lock, Plus, RefreshCw, Search } from 'lucide-react'
import { listProducts } from '../products/productsApi'
import { Badge, Toast } from '../ui'
import { button, cx, inputClass } from '../styles'
import MovementDialog from './MovementDialog'
import { KIND_META, listMovements } from './movementsApi'

const normalize = (text = '') => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const dateTime = (iso) => new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

function Stat({ icon: Icon, label, value, detail, tone }) {
  const tones = { indigo: 'bg-[#eceefb] text-secundario', orange: 'bg-[#fdeee6] text-principal', green: 'bg-[#e7f6ec] text-[#1d6b37]', gray: 'bg-[#eff0f4] text-[#555867]' }
  return (
    <div className="flex items-start gap-4 rounded-2xl border border-[#e6e7ef] bg-white p-5">
      <span className={cx('grid size-11 shrink-0 place-items-center rounded-xl', tones[tone])}><Icon size={20} /></span>
      <div className="min-w-0">
        <p className="m-0 text-[12px] font-medium text-[#7a7d8c]">{label}</p>
        <p className="m-0 mt-0.5 truncate text-[22px] font-semibold tracking-[-.02em]">{value}</p>
        {detail && <p className="m-0 mt-0.5 text-[12px] text-[#8a8d9c]">{detail}</p>}
      </div>
    </div>
  )
}

function QuantityCell({ movement }) {
  const meta = KIND_META[movement.kind]
  if (movement.kind === 'transferencia') return <span className="text-[#5a5d6c]">{movement.quantity} {movement.unit}</span>
  return (
    <span className={cx('font-semibold tabular-nums', movement.kind === 'entrada' ? 'text-[#1d6b37]' : 'text-principal')}>
      {meta.sign}{movement.quantity} <span className="font-normal text-[#8a8d9c]">{movement.unit}</span>
    </span>
  )
}

function Detail({ movement }) {
  return (
    <span className="block text-[12px] text-[#6c6f7e]">
      {movement.kind === 'transferencia'
        ? <>{movement.from_location || 'Sin ubicación'} → <strong className="font-semibold text-[#1f2230]">{movement.to_location}</strong></>
        : movement.quote_number
          ? <>Cotización <Link to={`/admin/cotizaciones/${movement.quote}`} className="font-semibold text-secundario hover:underline">{movement.quote_number}</Link></>
          : movement.reference || movement.notes || '—'}
      {movement.kind !== 'transferencia' && movement.reference && movement.notes && !movement.quote_number && <span className="block text-[#8a8d9c]">{movement.notes}</span>}
    </span>
  )
}

export default function MovementsPage() {
  const [movements, setMovements] = useState([])
  const [products, setProducts] = useState([])
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [dialog, setDialog] = useState(false)
  const [toast, setToast] = useState(null)
  const [now] = useState(() => new Date())

  useEffect(() => {
    let active = true
    Promise.all([listMovements(), listProducts()])
      .then(([movementList, productList]) => { if (active) { setMovements(movementList); setProducts(productList); setStatus('ready') } })
      .catch((error) => { if (active) { setLoadError(error.message); setStatus('error') } })
    return () => { active = false }
  }, [reloadKey])

  const stats = useMemo(() => {
    const month = movements.filter((m) => { const d = new Date(m.created_at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() })
    const sum = (k) => month.filter((m) => m.kind === k).reduce((total, m) => total + m.quantity, 0)
    return { entries: sum('entrada'), exits: sum('salida') + sum('reserva'), transfers: month.filter((m) => m.kind === 'transferencia').length, total: movements.length }
  }, [movements, now])

  const counts = useMemo(() => Object.fromEntries(Object.keys(KIND_META).map((k) => [k, movements.filter((m) => m.kind === k).length])), [movements])

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    return movements.filter((m) => (!kind || m.kind === kind)
      && words.every((w) => normalize(`${m.product_code} ${m.product_name} ${m.reference} ${m.notes} ${m.quote_number ?? ''} ${m.from_location} ${m.to_location}`).includes(w)))
  }, [movements, query, kind])

  const closeDialog = useCallback(() => setDialog(false), [])
  const closeToast = useCallback(() => setToast(null), [])

  function handleSaved(movement) {
    setDialog(false)
    setReloadKey((n) => n + 1)
    setToast({ message: `${KIND_META[movement.kind].label} de ${movement.product_name} registrada. Stock: ${movement.stock_after}.` })
  }

  const filters = [{ id: '', label: 'Todos', count: movements.length }, ...Object.entries(KIND_META).map(([id, meta]) => ({ id, label: meta.label, count: counts[id] }))]

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-principal">Gestión</p>
          <h1 className="m-0 text-[28px] font-semibold tracking-[-.03em]">Movimientos de inventario</h1>
          <p className="m-0 mt-1 text-[14px] text-[#6c6f7e]">Entradas, salidas, transferencias y reservas por cotizaciones aprobadas.</p>
        </div>
        <button type="button" onClick={() => setDialog(true)} disabled={status !== 'ready'} className={button('primary', 'px-5 py-3 shadow-sm')}><Plus size={17} /> Registrar movimiento</button>
      </div>

      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={ArrowDownToLine} label="Entradas del mes" value={`+${stats.entries}`} detail="Unidades ingresadas" tone="green" />
        <Stat icon={ArrowUpFromLine} label="Salidas del mes" value={`−${stats.exits}`} detail="Incluye reservas" tone="orange" />
        <Stat icon={ArrowRightLeft} label="Transferencias del mes" value={stats.transfers} detail="Cambios de ubicación" tone="indigo" />
        <Stat icon={History} label="Movimientos" value={stats.total} detail="Historial total" tone="gray" />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#e6e7ef] bg-white p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9dac]" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por producto, referencia, cotización o ubicación" aria-label="Buscar movimientos" className={cx(inputClass, 'pl-10')} />
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-[#f2f3f8] p-1" role="group" aria-label="Filtrar por tipo">
          {filters.map((f) => (
            <button key={f.id || 'all'} type="button" onClick={() => setKind(f.id)} aria-pressed={kind === f.id}
              className={cx('flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition', kind === f.id ? 'bg-white text-secundario shadow-sm' : 'text-[#6c6f7e] hover:text-[#1f2230]')}>
              {f.label} <span className={cx('rounded px-1.5 text-[11px]', kind === f.id ? 'bg-[#eceefb]' : 'bg-white/70')}>{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {status === 'loading' && (
        <div className="space-y-2 rounded-2xl border border-[#e6e7ef] bg-white p-4" role="status" aria-label="Cargando movimientos">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-[#f1f2f7]" />)}
        </div>
      )}

      {status === 'error' && (
        <div className="grid place-items-center rounded-2xl border border-[#f3d2cc] bg-[#fff8f6] px-6 py-12 text-center">
          <AlertTriangle size={26} className="mb-3 text-[#c4321c]" />
          <p className="mb-4 text-[14px] text-[#5a5d6c]">{loadError}</p>
          <button type="button" onClick={() => { setStatus('loading'); setReloadKey((n) => n + 1) }} className={button('outline')}><RefreshCw size={15} /> Reintentar</button>
        </div>
      )}

      {status === 'ready' && (visible.length === 0 ? (
        <div className="grid place-items-center rounded-2xl border border-dashed border-[#dcdde8] bg-white px-6 py-16 text-center">
          <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-[#eceefb] text-secundario"><History size={26} /></span>
          <h2 className="mb-1 text-[16px] font-semibold">{movements.length ? 'Ningún movimiento coincide' : 'Aún no hay movimientos'}</h2>
          <p className="mb-5 max-w-sm text-[13px] text-[#7a7d8c]">{movements.length ? 'Prueba con otra búsqueda o tipo.' : 'Registra entradas, salidas o transferencias; las reservas aparecen al aprobar cotizaciones.'}</p>
          {movements.length ? <button type="button" onClick={() => { setQuery(''); setKind('') }} className={button('outline')}>Quitar filtros</button> : <button type="button" onClick={() => setDialog(true)} className={button('primary')}><Plus size={16} /> Registrar movimiento</button>}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-[#e6e7ef] bg-white lg:block">
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Historial de movimientos de inventario</caption>
              <thead className="bg-[#fafbfd] text-[11px] font-semibold uppercase tracking-[.08em] text-[#8a8d9c]">
                <tr>
                  <th scope="col" className="px-5 py-3">Fecha</th>
                  <th scope="col" className="px-3 py-3">Tipo</th>
                  <th scope="col" className="px-3 py-3">Producto</th>
                  <th scope="col" className="px-3 py-3 text-right">Cantidad</th>
                  <th scope="col" className="px-3 py-3 text-right">Stock</th>
                  <th scope="col" className="px-3 py-3">Detalle</th>
                  <th scope="col" className="px-5 py-3">Registró</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f6]">
                {visible.map((m) => (
                  <tr key={m.id} className="hover:bg-[#fafbff]">
                    <td className="whitespace-nowrap px-5 py-3 text-[#5a5d6c]">{dateTime(m.created_at)}</td>
                    <td className="px-3 py-3"><Badge tone={KIND_META[m.kind].tone} dot>{KIND_META[m.kind].label}</Badge></td>
                    <td className="px-3 py-3">
                      <span className="block max-w-[260px] truncate font-semibold">{m.product_name}</span>
                      <span className="block text-[12px] text-[#8a8d9c]">{m.product_code}{!m.product && ' · eliminado'}</span>
                    </td>
                    <td className="px-3 py-3 text-right"><QuantityCell movement={m} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-[#5a5d6c]">{m.stock_before} → <strong className="text-[#1f2230]">{m.stock_after}</strong></td>
                    <td className="px-3 py-3"><Detail movement={m} /></td>
                    <td className="px-5 py-3 text-[#5a5d6c]">{m.created_by_name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="m-0 flex items-center gap-1.5 border-t border-[#f0f1f6] px-5 py-3 text-[12px] text-[#8a8d9c]"><Lock size={12} /> {visible.length} de {movements.length} movimientos · el historial no se edita ni se borra</p>
          </div>

          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:hidden">
            {visible.map((m) => (
              <li key={m.id} className="rounded-2xl border border-[#e6e7ef] bg-white p-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <Badge tone={KIND_META[m.kind].tone} dot>{KIND_META[m.kind].label}</Badge>
                  <span className="text-[12px] text-[#8a8d9c]">{dateTime(m.created_at)}</span>
                </div>
                <p className="m-0 truncate text-[14px] font-semibold">{m.product_name}</p>
                <p className="m-0 mb-2 text-[12px] text-[#8a8d9c]">{m.product_code}</p>
                <div className="mb-2 flex items-center justify-between text-[13px]"><QuantityCell movement={m} /><span className="tabular-nums text-[#5a5d6c]">{m.stock_before} → <strong className="text-[#1f2230]">{m.stock_after}</strong></span></div>
                <Detail movement={m} />
              </li>
            ))}
          </ul>
        </>
      ))}

      {dialog && <MovementDialog products={products} onClose={closeDialog} onSaved={handleSaved} />}
      <Toast toast={toast} onClose={closeToast} />
    </>
  )
}
