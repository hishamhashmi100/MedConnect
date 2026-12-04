import { useCallback, useEffect, useState } from 'react'
import { FileText, MapPin } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import OrderItems from '../../components/OrderItems'
import OrderProgress from '../../components/OrderProgress'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { formatDateTime, nextStage, orderAddress } from '../../utils/format'
import { openPrescription } from '../../utils/prescription'

const TABS = [
  { value: 'open', label: 'To handle' },
  { value: 'delivered', label: 'Delivered' },
]

// New orders show up without the pharmacy having to reload the page
const REFRESH_SECONDS = 60

function OrderCard({ order, busy, onAdvance, onError }) {
  const next = nextStage(order.status)

  async function viewPrescription() {
    onError(await openPrescription(`/pharmacy/orders/${order.id}/prescription`))
  }

  return (
    <article className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xl font-bold text-primary-dark">
            Order #{order.id} · {order.patient.full_name}
          </p>
          <p className="mt-1 text-slate-500">Placed {formatDateTime(order.created_at)}</p>
          <p className="mt-2 flex items-start gap-2 text-slate-600">
            <MapPin size={18} className="mt-0.5 shrink-0 text-primary" /> {orderAddress(order)}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <OrderItems order={order} />

      {order.has_prescription && (
        <button
          type="button"
          onClick={viewPrescription}
          className="flex items-center gap-2 font-semibold text-primary hover:text-primary-dark"
        >
          <FileText size={18} /> View prescription
        </button>
      )}

      <OrderProgress status={order.status} />

      {next && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
          {order.status === 'confirmed' && order.has_prescription && (
            <p className="mr-auto text-sm text-slate-500">
              Check the prescription before preparing this order.
            </p>
          )}
          <button
            type="button"
            onClick={() => onAdvance(order, next)}
            disabled={busy}
            className="rounded-xl bg-primary px-5 py-2.5 font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-dark disabled:opacity-60"
          >
            {busy ? 'Saving...' : `Mark as ${next.label}`}
          </button>
        </div>
      )}
    </article>
  )
}

function Orders() {
  const [orders, setOrders] = useState([])
  const [tab, setTab] = useState('open')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    client
      .get('/pharmacy/orders')
      .then((response) => setOrders(response.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, REFRESH_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [load])

  async function advance(order, next) {
    setError('')
    setBusyId(order.id)
    try {
      const response = await client.patch(`/pharmacy/orders/${order.id}`, { status: next.value })
      setOrders((current) => current.map((item) => (item.id === order.id ? response.data : item)))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  // Open orders oldest first, since those have waited longest; delivered ones newest first
  const open = orders.filter((order) => order.status !== 'delivered').reverse()
  const delivered = orders.filter((order) => order.status === 'delivered')
  const shown = tab === 'open' ? open : delivered

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeading
        eyebrow="Cash on delivery"
        title="Orders"
        subtitle="Move each order forward as you prepare it, send it out and deliver it. The patient sees every stage."
      />

      <div className="inline-flex rounded-full bg-mint p-1.5">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={`rounded-full px-5 py-2.5 font-semibold transition ${
              tab === item.value
                ? 'bg-white text-primary-dark shadow-sm'
                : 'text-slate-500 hover:text-primary-dark'
            }`}
          >
            {item.label} ({item.value === 'open' ? open.length : delivered.length})
          </button>
        ))}
      </div>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <p className="text-slate-500">Loading...</p>
      ) : (
        <div className="space-y-5">
          {shown.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {tab === 'open' ? 'No orders to handle right now.' : 'No delivered orders yet.'}
            </div>
          )}
          {shown.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={busyId === order.id}
              onAdvance={advance}
              onError={setError}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default Orders
