import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Clock, Package, ShieldCheck, XCircle } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import LicenceCard from '../../components/LicenceCard'
import StatusBadge from '../../components/StatusBadge'
import { formatDateTime, formatFee, itemCount } from '../../utils/format'

// Medicines at or below this stock are listed so the pharmacy can restock in time
const LOW_STOCK = 5
// How many open orders the home page lists before "View all orders"
const HOME_LIST_SIZE = 5

// Shown until the admin team approves the pharmacy
function StatusCard({ profile }) {
  if (profile.approval_status === 'rejected') {
    return (
      <div className="flex gap-4 rounded-3xl bg-red-50 p-6 text-red-800">
        <XCircle size={28} className="shrink-0" />
        <div>
          <p className="text-lg font-bold">Your pharmacy was not approved</p>
          <p className="mt-1">Reason: {profile.rejection_reason}</p>
          <p className="mt-1">
            Patients can't see your medicines. Update your details and save them to send your
            pharmacy for review again.
          </p>
          <Link
            to="/pharmacy/profile"
            className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 font-semibold text-red-800 hover:bg-red-100"
          >
            Edit pharmacy profile
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex gap-4 rounded-3xl bg-pending p-6 text-pending-text">
      <Clock size={28} className="shrink-0" />
      <div>
        <p className="text-lg font-bold">Your pharmacy is under review</p>
        <p className="mt-1">
          {profile.has_license_scan
            ? 'Our admin team is checking your drug sale licence certificate. Once you are approved, patients can order from you and you can add medicines to your catalogue.'
            : 'Upload a photo or scan of your drug sale licence certificate below. Our admin team checks it before patients can order from you.'}
        </p>
      </div>
    </div>
  )
}

function SectionHeading({ title, to, linkLabel }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-xl font-bold text-primary-dark">{title}</h2>
      <Link
        to={to}
        className="inline-flex items-center gap-1 font-semibold text-primary hover:text-primary-dark"
      >
        {linkLabel} <ArrowRight size={16} />
      </Link>
    </div>
  )
}

function DetailRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-800">{value}</span>
    </div>
  )
}

function PharmacyHome() {
  const [profile, setProfile] = useState(null)
  const [orders, setOrders] = useState([])
  const [medicines, setMedicines] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      client.get('/pharmacy/profile'),
      client.get('/pharmacy/orders'),
      client.get('/pharmacy/medicines'),
    ])
      .then(([profileResponse, ordersResponse, medicinesResponse]) => {
        setProfile(profileResponse.data)
        setOrders(ordersResponse.data)
        setMedicines(medicinesResponse.data)
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="text-slate-500">Loading...</p>
  if (error) return <Alert>{error}</Alert>

  // Oldest first, since those have waited longest
  const open = orders.filter((order) => order.status !== 'delivered').reverse()
  const lowStock = medicines.filter((medicine) => medicine.is_active && medicine.stock <= LOW_STOCK)
  const approved = profile.approval_status === 'approved'

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-primary-dark sm:text-4xl">
          {profile.pharmacy_name}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {profile.license_number && (
            <span className="font-mono text-slate-600">Licence {profile.license_number}</span>
          )}
          {approved && (
            <span className="flex items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-sm font-semibold text-primary-dark">
              <ShieldCheck size={16} /> Admin Approved
            </span>
          )}
        </div>
      </div>

      {!approved && <StatusCard profile={profile} />}

      <LicenceCard profile={profile} onSaved={setProfile} />

      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <SectionHeading title="Orders to handle" to="/pharmacy/orders" linkLabel="View all orders" />
        <div className="mt-3 divide-y divide-slate-100">
          {open.length === 0 && (
            <p className="py-6 text-slate-500">
              No open orders. New orders appear here as soon as patients place them.
            </p>
          )}
          {open.slice(0, HOME_LIST_SIZE).map((order) => (
            <div key={order.id} className="flex flex-wrap items-center gap-4 py-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-primary">
                <Package size={22} />
              </span>
              <div className="min-w-48 flex-1">
                <p className="font-semibold text-slate-800">
                  Order #{order.id} · {order.patient.full_name}
                </p>
                <p className="text-slate-500">
                  {formatDateTime(order.created_at)} · {itemCount(order.items)} ·{' '}
                  {formatFee(order.total)}
                  {order.has_prescription && ' · Prescription attached'}
                </p>
              </div>
              <StatusBadge status={order.status} />
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <SectionHeading title="Running low" to="/pharmacy/medicines" linkLabel="Medicines" />
          <div className="mt-3 divide-y divide-slate-100">
            {medicines.length === 0 && (
              <p className="py-3 text-slate-500">
                {approved
                  ? 'Your catalogue is empty. Add the medicines you sell so patients can order them.'
                  : 'You can add medicines once your pharmacy is approved.'}
              </p>
            )}
            {medicines.length > 0 && lowStock.length === 0 && (
              <p className="py-3 text-slate-500">
                Every listed medicine has more than {LOW_STOCK} in stock.
              </p>
            )}
            {lowStock.map((medicine) => (
              <DetailRow
                key={medicine.id}
                label={medicine.name}
                value={medicine.stock === 0 ? 'Out of stock' : `${medicine.stock} left`}
              />
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <SectionHeading title="Pharmacy details" to="/pharmacy/profile" linkLabel="Edit" />
          <div className="mt-3 divide-y divide-slate-100">
            <DetailRow label="Area" value={`${profile.area}, ${profile.city}`} />
            <DetailRow label="Address" value={profile.address} />
            <DetailRow label="Payment" value="Cash on delivery" />
          </div>
        </section>
      </div>
    </div>
  )
}

export default PharmacyHome
