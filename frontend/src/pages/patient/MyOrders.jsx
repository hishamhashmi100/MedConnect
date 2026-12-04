import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, FileText, MapPin } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import OrderItems from '../../components/OrderItems'
import OrderProgress from '../../components/OrderProgress'
import PageHeading from '../../components/PageHeading'
import StatusBadge from '../../components/StatusBadge'
import { formatDateTime, formatFee, itemCount, orderAddress } from '../../utils/format'
import { openPrescription } from '../../utils/prescription'

const TABS = [
  { value: 'current', label: 'Current' },
  { value: 'delivered', label: 'Delivered' },
]

// The stage updates without the patient having to reload the page
const REFRESH_SECONDS = 60

function OrderDetails({ order, onViewPrescription }) {
  return (
    <>
      <OrderProgress status={order.status} />
      <OrderItems order={order} />
      {order.has_prescription && (
        <button
          type="button"
          onClick={() => onViewPrescription(order)}
          className="flex items-center gap-2 font-semibold text-primary hover:text-primary-dark"
        >
          <FileText size={18} /> View your prescription
        </button>
      )}
    </>
  )
}

// An order on its way, shown in full so its progress is easy to follow
function CurrentOrder({ order, onViewPrescription }) {
  return (
    <article className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xl font-bold text-primary-dark">
            Order #{order.id} · {order.pharmacy.pharmacy_name}
          </p>
          <p className="mt-1 text-slate-500">Placed {formatDateTime(order.created_at)}</p>
          <p className="mt-2 flex items-start gap-2 text-slate-600">
            <MapPin size={18} className="mt-0.5 shrink-0 text-primary" />
            {orderAddress(order)}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <OrderDetails order={order} onViewPrescription={onViewPrescription} />
    </article>
  )
}

// A delivered order is one short line until it is opened, so a long history stays easy to scan
function DeliveredOrder({ order, onViewPrescription }) {
  const [open, setOpen] = useState(false)
  const detailsId = `order-${order.id}-details`

  return (
    <article className="rounded-3xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={detailsId}
        className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-3xl px-6 py-4 text-left hover:bg-page/60 sm:px-8"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-primary-dark">
            Order #{order.id} · {order.pharmacy.pharmacy_name}
          </span>
          <span className="block text-sm text-slate-500">
            Placed {formatDateTime(order.created_at)} · {itemCount(order.items)} ·{' '}
            {formatFee(order.total)}
          </span>
        </span>
        <StatusBadge status={order.status} />
        <ChevronDown
          size={20}
          className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div id={detailsId} className="space-y-5 px-6 pb-6 sm:px-8 sm:pb-8">
          <p className="flex items-start gap-2 text-slate-600">
            <MapPin size={18} className="mt-0.5 shrink-0 text-primary" />
            {orderAddress(order)}
          </p>
          <OrderDetails order={order} onViewPrescription={onViewPrescription} />
        </div>
      )}
    </article>
  )
}

function MyOrders() {
  const location = useLocation()
  const [orders, setOrders] = useState([])
  const [tab, setTab] = useState('current')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const notice = location.state?.notice ?? ''

  useEffect(() => {
    function load() {
      client
        .get('/orders/mine')
        .then((response) => setOrders(response.data))
        .catch((err) => setError(getErrorMessage(err)))
        .finally(() => setLoading(false))
    }
    load()
    const timer = setInterval(load, REFRESH_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [])

  async function viewPrescription(order) {
    setError(await openPrescription(`/orders/${order.id}/prescription`))
  }

  const current = orders.filter((order) => order.status !== 'delivered')
  const delivered = orders.filter((order) => order.status === 'delivered')
  const shown = tab === 'current' ? current : delivered

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeading
        eyebrow="Medicine orders"
        title="My Orders"
        action={
          <Link
            to="/medicines"
            className="rounded-2xl bg-primary px-6 py-3.5 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark"
          >
            Order medicines
          </Link>
        }
      />

      {notice && <Alert type="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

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
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-slate-500">Loading...</p>
      ) : (
        <div className={tab === 'delivered' ? 'space-y-3' : 'space-y-5'}>
          {shown.length === 0 && (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {tab === 'current' ? 'You have no orders on the way.' : 'No delivered orders yet.'}
            </div>
          )}
          {shown.map((order) =>
            order.status === 'delivered' ? (
              <DeliveredOrder key={order.id} order={order} onViewPrescription={viewPrescription} />
            ) : (
              <CurrentOrder key={order.id} order={order} onViewPrescription={viewPrescription} />
            ),
          )}
        </div>
      )}
    </div>
  )
}

export default MyOrders
