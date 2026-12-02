import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AlertTriangle, Building2, Check, CheckCircle2, Clock, Download, FileText, Pencil, Percent, Plus, ReceiptText, RefreshCw, Search, Send, Trash2, User, X } from 'lucide-react'
import { formatPrice } from '../../market/lib/format'
import { Badge, ConfirmDialog, Toast } from '../ui'
import { button, cx, inputClass } from '../styles'
import StatusDialog from './StatusDialog'
import { STATUS_META, deleteQuote, isLocked, listQuotes, openQuotePdf } from './quotesApi'

const normalize = (text = '') => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const statusDate = (q) => ({ enviada: q.sent_at, aprobada: q.approved_at, rechazada: q.rejected_at })[q.status]
const shortDate = (iso) => new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))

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

function ClientCell({ quote }) {
  const Icon = quote.client_type === 'juridica' ? Building2 : User
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eceefb] text-secundario"><Icon size={16} /></span>
      <span className="min-w-0">
        <span className="block max-w-[240px] truncate font-semibold text-[#1f2230]">{quote.client_name}</span>
        <span className="block text-[12px] text-[#8a8d9c]">{quote.document_label} {quote.client_document}</span>
      </span>
    </span>
  )
}

function StatusCell({ quote, onChange }) {
  const meta = STATUS_META[quote.status]
  const date = statusDate(quote)
  const small = 'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition'
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone={meta.tone} dot>{meta.label}</Badge>
        {date && <span className="text-[11px] text-[#8a8d9c]">{shortDate(date)}</span>}
      </span>
      {quote.status === 'borrador' && <button type="button" onClick={() => onChange(quote, 'enviada')} className={cx(small, 'bg-[#eceefb] text-secundario hover:bg-[#dfe2f8]')}><Send size={12} /> Marcar enviada</button>}
      {quote.status === 'enviada' && (
        <span className="flex gap-1">
          <button type="button" onClick={() => onChange(quote, 'aprobada')} className={cx(small, 'bg-[#e7f6ec] text-[#1d6b37] hover:bg-[#d4efdd]')}><Check size={12} /> Aprobar</button>
          <button type="button" onClick={() => onChange(quote, 'rechazada')} className={cx(small, 'bg-[#fdecea] text-[#c4321c] hover:bg-[#fadad5]')}><X size={12} /> Rechazar</button>
        </span>
      )}
      {quote.status === 'aprobada' && quote.reservations?.length > 0 && <span className="text-[11px] text-[#1d6b37]">Stock reservado: {quote.reservations.reduce((n, r) => n + r.quantity, 0)} und.</span>}
    </div>
  )
}

function Actions({ quote, onPdf, onEdit, onDelete }) {
  const icon = 'grid size-9 place-items-center rounded-lg text-[#5a5d6c] transition'
  return (
    <div className="flex justify-end gap-1">
      <button type="button" onClick={() => onPdf(quote)} className={cx(icon, 'hover:bg-[#fdeee6] hover:text-principal')} aria-label={`Ver PDF de ${quote.number}`} title="Ver PDF"><FileText size={16} /></button>
      <button type="button" onClick={() => onPdf(quote, true)} className={cx(icon, 'hover:bg-[#eceefb] hover:text-secundario')} aria-label={`Descargar PDF de ${quote.number}`} title="Descargar PDF"><Download size={16} /></button>
      {!isLocked(quote) && <button type="button" onClick={() => onEdit(quote)} className={cx(icon, 'hover:bg-[#eceefb] hover:text-secundario')} aria-label={`Editar ${quote.number}`} title="Editar"><Pencil size={16} /></button>}
      {quote.status !== 'aprobada' && <button type="button" onClick={() => onDelete(quote)} className={cx(icon, 'hover:bg-[#fdecea] hover:text-[#c4321c]')} aria-label={`Eliminar ${quote.number}`} title="Eliminar"><Trash2 size={16} /></button>}
    </div>
  )
}

export default function QuotesPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [quotes, setQuotes] = useState([])
  const [status, setStatus] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [query, setQuery] = useState('')
  const [toDelete, setToDelete] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [statusChange, setStatusChange] = useState(null) // { quote, target }
  const [deleting, setDeleting] = useState(false)
  // Al volver del editor llega { saved, editing }: aviso con acceso directo al PDF.
  const [toast, setToast] = useState(() => {
    const arrival = location.state
    if (!arrival?.saved) return null
    return {
      message: arrival.editing ? `${arrival.saved.number} se actualizó y su PDF se regeneró.` : `${arrival.saved.number} se creó con su PDF.`,
      pdfQuote: arrival.saved,
    }
  })
  const [now] = useState(() => new Date())

  // Se limpia el estado del historial para que el aviso no reaparezca al recargar.
  useEffect(() => {
    if (location.state?.saved) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  const showPdf = useCallback((quote, download = false) => {
    openQuotePdf(quote, { download }).catch((error) => setToast({ tone: 'error', message: error.message }))
  }, [])

  useEffect(() => {
    let active = true
    listQuotes()
      .then((list) => { if (active) { setQuotes(list); setStatus('ready') } })
      .catch((error) => { if (active) { setLoadError(error.message); setStatus('error') } })
    return () => { active = false }
  }, [reloadKey])

  const stats = useMemo(() => {
    const by = (status) => quotes.filter((q) => q.status === status)
    const sum = (list) => list.reduce((total, q) => total + Number(q.total), 0)
    const approved = by('aprobada')
    const decided = approved.length + by('rechazada').length
    const thisMonth = quotes.filter((q) => { const d = new Date(q.created_at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() })
    return {
      count: quotes.length,
      month: thisMonth.length,
      approvedValue: sum(approved),
      approvedCount: approved.length,
      pending: by('enviada').length,
      pendingValue: sum(by('enviada')),
      rate: decided ? Math.round((approved.length / decided) * 100) : null,
      decided,
      counts: Object.fromEntries(Object.keys(STATUS_META).map((k) => [k, by(k).length])),
    }
  }, [quotes, now])

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    return quotes.filter((q) => (!statusFilter || q.status === statusFilter) && words.every((w) => normalize(`${q.number} ${q.client_name} ${q.client_document} ${q.subject} ${q.client_email}`).includes(w)))
  }, [quotes, query, statusFilter])

  const closeToast = useCallback(() => setToast(null), [])
  const cancelDelete = useCallback(() => setToDelete(null), [])
  const closeStatus = useCallback(() => setStatusChange(null), [])
  const askStatus = (quote, target) => setStatusChange({ quote, target })

  function handleStatusChanged(updated) {
    setQuotes((list) => list.map((q) => (q.id === updated.id ? updated : q)))
    setStatusChange(null)
    const reserved = updated.reservations?.reduce((n, r) => n + r.quantity, 0) ?? 0
    setToast({ message: updated.status === 'aprobada'
      ? `${updated.number} aprobada. Se reservaron ${reserved} unidades del inventario.`
      : `${updated.number} ahora está «${STATUS_META[updated.status].label}».` })
  }
  const edit = (quote) => navigate(`/admin/cotizaciones/${quote.id}`)

  async function confirmDelete() {
    setDeleting(true)
    try {
      await deleteQuote(toDelete.id)
      setQuotes((list) => list.filter((q) => q.id !== toDelete.id))
      setToast({ message: `${toDelete.number} se eliminó junto con su PDF.` })
      setToDelete(null)
    } catch (error) {
      setToast({ tone: 'error', message: error.message })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[.16em] text-principal">Gestión</p>
          <h1 className="m-0 text-[28px] font-semibold tracking-[-.03em]">Cotizaciones</h1>
          <p className="m-0 mt-1 text-[14px] text-[#6c6f7e]">Propuestas comerciales con productos del inventario, mano de obra e IVA.</p>
        </div>
        <Link to="/admin/cotizaciones/nueva" className={button('primary', 'px-5 py-3 shadow-sm')}><Plus size={17} /> Nueva cotización</Link>
      </div>

      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={ReceiptText} label="Cotizaciones" value={stats.count} detail={`${stats.month} creadas este mes`} tone="indigo" />
        <Stat icon={Clock} label="Esperando respuesta" value={stats.pending} detail={`${formatPrice(stats.pendingValue)} enviados`} tone="orange" />
        <Stat icon={CheckCircle2} label="Valor aprobado" value={formatPrice(stats.approvedValue)} detail={`${stats.approvedCount} aprobadas`} tone="green" />
        <Stat icon={Percent} label="Tasa de aprobación" value={stats.rate == null ? '—' : `${stats.rate} %`} detail={stats.decided ? `Sobre ${stats.decided} respondidas` : 'Aún sin respuestas'} tone="gray" />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#e6e7ef] bg-white p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9dac]" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por número, cliente, documento o asunto" aria-label="Buscar cotizaciones" className={cx(inputClass, 'pl-10')} />
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-[#f2f3f8] p-1" role="group" aria-label="Filtrar por estado">
          {[{ id: '', label: 'Todas', count: stats.count }, ...Object.entries(STATUS_META).map(([id, meta]) => ({ id, label: meta.label, count: stats.counts[id] }))].map((f) => (
            <button key={f.id || 'all'} type="button" onClick={() => setStatusFilter(f.id)} aria-pressed={statusFilter === f.id}
              className={cx('flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition', statusFilter === f.id ? 'bg-white text-secundario shadow-sm' : 'text-[#6c6f7e] hover:text-[#1f2230]')}>
              {f.label} <span className={cx('rounded px-1.5 text-[11px]', statusFilter === f.id ? 'bg-[#eceefb]' : 'bg-white/70')}>{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {status === 'loading' && (
        <div className="space-y-2 rounded-2xl border border-[#e6e7ef] bg-white p-4" role="status" aria-label="Cargando cotizaciones">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-[#f1f2f7]" />)}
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
          <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-[#eceefb] text-secundario"><ReceiptText size={26} /></span>
          <h2 className="mb-1 text-[16px] font-semibold">{query || statusFilter ? 'Ninguna cotización coincide' : 'Aún no hay cotizaciones'}</h2>
          <p className="mb-5 max-w-sm text-[13px] text-[#7a7d8c]">{query || statusFilter ? 'Prueba con otra búsqueda o estado.' : 'Crea la primera: eliges el cliente, los productos y la mano de obra, y se genera el PDF.'}</p>
          {query || statusFilter ? <button type="button" onClick={() => { setQuery(''); setStatusFilter('') }} className={button('outline')}>Limpiar filtros</button> : <Link to="/admin/cotizaciones/nueva" className={button('primary')}><Plus size={16} /> Nueva cotización</Link>}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-[#e6e7ef] bg-white lg:block">
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Cotizaciones emitidas</caption>
              <thead className="bg-[#fafbfd] text-[11px] font-semibold uppercase tracking-[.08em] text-[#8a8d9c]">
                <tr>
                  <th scope="col" className="px-5 py-3">Cotización</th>
                  <th scope="col" className="px-3 py-3">Cliente</th>
                  <th scope="col" className="px-3 py-3">Asunto</th>
                  <th scope="col" className="px-3 py-3">Estado</th>
                  <th scope="col" className="px-3 py-3 text-right">Total</th>
                  <th scope="col" className="px-3 py-3">Elaboró</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f6]">
                {visible.map((q) => (
                  <tr key={q.id} className="transition hover:bg-[#fafbff]">
                    <td className="px-5 py-3">
                      <button type="button" onClick={() => (isLocked(q) ? showPdf(q) : edit(q))} className="text-left" title={isLocked(q) ? 'Ver PDF' : 'Editar'}>
                        <span className="block font-semibold text-secundario hover:underline">{q.number}</span>
                        <span className="block text-[12px] text-[#8a8d9c]">{shortDate(q.created_at)}</span>
                      </button>
                    </td>
                    <td className="px-3 py-3"><ClientCell quote={q} /></td>
                    <td className="px-3 py-3"><span className="line-clamp-2 max-w-[260px] text-[#4a4d5c]">{q.subject}</span></td>
                    <td className="px-3 py-3"><StatusCell quote={q} onChange={askStatus} /></td>
                    <td className="px-3 py-3 text-right">
                      <span className="block font-semibold tabular-nums">{formatPrice(Number(q.total))}</span>
                      <span className="block text-[11px] text-[#8a8d9c]">{q.items.length} prod. · IVA incl.</span>
                    </td>
                    <td className="px-3 py-3 text-[#5a5d6c]">{q.created_by_name ?? '—'}</td>
                    <td className="px-5 py-3"><Actions quote={q} onPdf={showPdf} onEdit={edit} onDelete={setToDelete} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="m-0 border-t border-[#f0f1f6] px-5 py-3 text-[12px] text-[#8a8d9c]">{visible.length} de {quotes.length} cotizaciones</p>
          </div>

          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:hidden">
            {visible.map((q) => (
              <li key={q.id} className="rounded-2xl border border-[#e6e7ef] bg-white p-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="m-0 font-semibold text-secundario">{q.number}</p>
                    <p className="m-0 text-[12px] text-[#8a8d9c]">{shortDate(q.created_at)}</p>
                  </div>
                  <p className="m-0 text-right text-[16px] font-semibold tabular-nums">{formatPrice(Number(q.total))}</p>
                </div>
                <ClientCell quote={q} />
                <div className="mt-3"><StatusCell quote={q} onChange={askStatus} /></div>
                <p className="m-0 mt-3 line-clamp-2 text-[13px] text-[#5a5d6c]">{q.subject}</p>
                <div className="mt-3 border-t border-[#f0f1f6] pt-2"><Actions quote={q} onPdf={showPdf} onEdit={edit} onDelete={setToDelete} /></div>
              </li>
            ))}
          </ul>
        </>
      ))}

      {toDelete && (
        <ConfirmDialog title="¿Eliminar esta cotización?" busy={deleting} onConfirm={confirmDelete} onCancel={cancelDelete}>
          Se eliminará <strong>{toDelete.number}</strong> de {toDelete.client_name} y su PDF. Esta acción no se puede deshacer.
        </ConfirmDialog>
      )}

      {statusChange && <StatusDialog quote={statusChange.quote} target={statusChange.target} onClose={closeStatus} onChanged={handleStatusChanged} />}

      <Toast toast={toast?.pdfQuote ? { ...toast, action: { label: 'Ver PDF', run: () => showPdf(toast.pdfQuote) } } : toast} onClose={closeToast} />
    </>
  )
}
