import { useEffect, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import client, { getErrorMessage } from '../../api/client'
import Alert from '../../components/Alert'
import PageHeading from '../../components/PageHeading'
import PharmacyApprovalRows from '../../components/PharmacyApprovalRows'
import ReasonDialog from '../../components/ReasonDialog'
import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import { doctorName, formatFee, formatShortDate } from '../../utils/format'

const TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

// Each provider type has its own queue; value is also the API path
const KINDS = [
  { value: 'doctors', label: 'Doctors', pendingKey: 'pending_doctors' },
  { value: 'pharmacies', label: 'Pharmacies', pendingKey: 'pending_pharmacies' },
]

function countText(count, word, plural = `${word}s`) {
  return `${count} ${count === 1 ? word : plural}`
}

function AdminHome() {
  const [stats, setStats] = useState(null)
  const [kind, setKind] = useState('doctors')
  const [tab, setTab] = useState('pending')
  const [providers, setProviders] = useState([])
  const [loadingProviders, setLoadingProviders] = useState(true)
  const [rejecting, setRejecting] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const queueRef = useRef(null)

  function loadStats() {
    client
      .get('/admin/stats')
      .then((response) => setStats(response.data))
      .catch((err) => setError(getErrorMessage(err)))
  }

  function loadProviders(providerKind, status) {
    client
      .get(`/admin/${providerKind}`, { params: { status } })
      .then((response) => setProviders(response.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoadingProviders(false))
  }

  useEffect(loadStats, [])
  useEffect(() => loadProviders(kind, tab), [kind, tab])

  function changeQueue(nextKind, nextTab) {
    if (nextKind === kind && nextTab === tab) return
    setLoadingProviders(true)
    setProviders([])
    setKind(nextKind)
    setTab(nextTab)
  }

  // After a decision the provider leaves this tab and the counts change
  function refresh() {
    loadStats()
    loadProviders(kind, tab)
  }

  async function approve(provider) {
    setError('')
    setBusyId(provider.id)
    try {
      await client.post(`/admin/${kind}/${provider.id}/approve`)
      refresh()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  // Opens whichever queue has someone waiting, doctors first
  function reviewPending() {
    const waiting = stats && stats.pending_doctors === 0 && stats.pending_pharmacies > 0
    changeQueue(waiting ? 'pharmacies' : 'doctors', 'pending')
    queueRef.current.scrollIntoView({ behavior: 'smooth' })
  }

  const isDoctors = kind === 'doctors'

  return (
    <div className="space-y-8">
      <PageHeading
        eyebrow="Admin control centre"
        title="Platform overview"
        subtitle="Manual review keeps the MedConnect community trusted."
        action={
          <button
            type="button"
            onClick={reviewPending}
            className="rounded-2xl bg-primary px-6 py-4 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark"
          >
            Review all pending
          </button>
        }
      />

      {error && <Alert>{error}</Alert>}

      {stats && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <StatCard
            label="Patients"
            value={stats.patients}
            note={`${stats.new_patients_this_month} new this month`}
          />
          <StatCard
            label="Appointments booked"
            value={stats.appointments_this_month}
            note="This month"
          />
          <StatCard label="Medicine orders" value={stats.orders_this_month} note="This month" />
          <StatCard
            label="Approved providers"
            value={stats.approved_doctors + stats.approved_pharmacies}
            note={`${countText(stats.approved_doctors, 'doctor')}, ${countText(
              stats.approved_pharmacies,
              'pharmacy',
              'pharmacies',
            )}`}
          />
          <StatCard
            label="Pending approvals"
            value={stats.pending_approvals}
            note={stats.pending_approvals > 0 ? 'Needs attention' : 'All caught up'}
          />
        </div>
      )}

      <section
        ref={queueRef}
        className="scroll-mt-28 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold tracking-[0.15em] text-primary uppercase">
              Manual review queue
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-primary-dark">
              Provider approvals
            </h2>
          </div>
          <div className="flex rounded-full bg-mint p-1.5">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => changeQueue(kind, item.value)}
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
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {KINDS.map((item) => {
            const pending = stats?.[item.pendingKey] ?? 0
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => changeQueue(item.value, tab)}
                aria-pressed={kind === item.value}
                className={`rounded-2xl border px-5 py-2.5 font-semibold transition ${
                  kind === item.value
                    ? 'border-primary bg-mint text-primary-dark'
                    : 'border-slate-200 text-slate-500 hover:border-primary/40'
                }`}
              >
                {item.label}
                {pending > 0 && (
                  <span className="ml-2 rounded-full bg-pending px-2 py-0.5 text-sm text-pending-text">
                    {pending} pending
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <p className="mt-6 flex items-center gap-3 rounded-2xl bg-mint/70 px-5 py-4 text-primary-dark">
          <ShieldCheck size={20} className="shrink-0" />
          Approval is a manual review decision by the MedConnect PK admin team.
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left">
            <thead>
              <tr className="border-b border-slate-200 text-sm tracking-wider text-slate-500 uppercase">
                <th className="py-4 pr-4 font-medium">{isDoctors ? 'Doctor' : 'Pharmacy'}</th>
                <th className="py-4 pr-4 font-medium">{isDoctors ? 'Specialty' : 'Location'}</th>
                <th className="py-4 pr-4 font-medium">
                  {isDoctors ? 'PMDC Reg. No.' : 'Drug Sale Licence'}
                </th>
                <th className="py-4 pr-4 font-medium">Submitted</th>
                <th className="py-4 pr-4 font-medium">Status</th>
                <th className="py-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loadingProviders && providers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No {tab} {kind} right now.
                  </td>
                </tr>
              )}
              {!isDoctors && (
                <PharmacyApprovalRows
                  pharmacies={providers}
                  busyId={busyId}
                  onApprove={approve}
                  onReject={setRejecting}
                  onError={setError}
                />
              )}
              {isDoctors &&
                providers.map((doctor) => (
                <tr key={doctor.id} className="align-top">
                  <td className="py-5 pr-4">
                    <p className="font-semibold text-slate-800">{doctorName(doctor.full_name)}</p>
                    <p className="text-sm text-slate-400">{doctor.email}</p>
                    {doctor.clinics.map((clinic) => (
                      <p key={clinic.id} className="text-sm text-slate-500">
                        {clinic.name}, {clinic.address} · {formatFee(clinic.fee)}
                      </p>
                    ))}
                    {doctor.offers_home_visit && (
                      <p className="text-sm text-slate-500">
                        Home visits in {doctor.city} · {formatFee(doctor.home_visit_fee)}
                      </p>
                    )}
                    {doctor.clinics.length === 0 && !doctor.offers_home_visit && (
                      <p className="mt-1 text-sm text-pending-text">No clinics added yet.</p>
                    )}
                    {!doctor.has_hours && (
                      <p className="mt-1 text-sm text-pending-text">
                        No weekly hours yet, so patients can't book this doctor even once approved.
                      </p>
                    )}
                    {doctor.rejection_reason && (
                      <p className="mt-1 text-sm text-red-700">Reason: {doctor.rejection_reason}</p>
                    )}
                  </td>
                  <td className="py-5 pr-4">
                    <p className="text-slate-800">{doctor.specialty}</p>
                    <p className="text-sm text-slate-500">
                      {doctor.experience_years} years · {doctor.slot_minutes} min appointments
                    </p>
                  </td>
                  <td className="py-5 pr-4 font-mono text-slate-800">{doctor.pmdc_number}</td>
                  <td className="py-5 pr-4 text-slate-600">
                    {formatShortDate(doctor.submitted_at)}
                  </td>
                  <td className="py-5 pr-4">
                    <StatusBadge status={doctor.approval_status} />
                    {doctor.reviewed_by_name && (
                      <p className="mt-2 text-sm text-slate-500">
                        By {doctor.reviewed_by_name}, {formatShortDate(doctor.reviewed_at)}
                      </p>
                    )}
                  </td>
                  <td className="py-5">
                    <div className="flex gap-2">
                      {doctor.approval_status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => approve(doctor)}
                          disabled={busyId === doctor.id}
                          className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-dark disabled:opacity-60"
                        >
                          Approve
                        </button>
                      )}
                      {doctor.approval_status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => setRejecting(doctor)}
                          className="rounded-xl border border-primary/30 px-4 py-2.5 text-sm font-semibold text-primary-dark hover:bg-mint"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {rejecting && !isDoctors && (
        <ReasonDialog
          title={`Reject ${rejecting.pharmacy_name}`}
          message="The pharmacy sees this reason and can fix its details and submit them again."
          warning={
            rejecting.approval_status === 'approved'
              ? `Its medicines leave the catalogue straight away.${
                  rejecting.open_orders > 0
                    ? ` ${countText(rejecting.open_orders, 'open order')} stay with the pharmacy so the patients still receive them.`
                    : ''
                }`
              : ''
          }
          placeholder="For example: Drug sale licence could not be verified"
          confirmLabel="Reject pharmacy"
          onSubmit={async (reason) => {
            await client.post(`/admin/pharmacies/${rejecting.id}/reject`, { reason })
            setRejecting(null)
            refresh()
          }}
          onCancel={() => setRejecting(null)}
        />
      )}

      {rejecting && isDoctors && (
        <ReasonDialog
          title={`Reject ${doctorName(rejecting.full_name)}`}
          message="The doctor sees this reason and can fix their profile and submit it again."
          warning={
            rejecting.upcoming_appointments > 0
              ? `${rejecting.upcoming_appointments} upcoming ${
                  rejecting.upcoming_appointments === 1 ? 'appointment' : 'appointments'
                } with this doctor will be cancelled, and the patients will see it on their appointments page.`
              : ''
          }
          placeholder="For example: PMDC number could not be verified"
          confirmLabel="Reject doctor"
          onSubmit={async (reason) => {
            await client.post(`/admin/doctors/${rejecting.id}/reject`, { reason })
            setRejecting(null)
            refresh()
          }}
          onCancel={() => setRejecting(null)}
        />
      )}
    </div>
  )
}

export default AdminHome
