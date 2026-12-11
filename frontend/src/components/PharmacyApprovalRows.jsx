import { useState } from 'react'
import { FileText } from 'lucide-react'
import { formatFullDate, formatShortDate } from '../utils/format'
import { openPrivateFile } from '../utils/privateFile'
import StatusBadge from './StatusBadge'

// What the admin compares between the certificate and the pharmacy's details before approving
function licenceChecks(pharmacy) {
  return [
    { key: 'name', label: `Name on it is ${pharmacy.pharmacy_name}` },
    { key: 'address', label: 'Address on it matches the one above' },
    { key: 'expiry', label: `Valid until ${formatFullDate(pharmacy.license_expires_on)}` },
  ]
}

function LicenceCell({ pharmacy, reviewing, ticked, onTick, onError }) {
  const expiry = pharmacy.license_expires_on
  return (
    <td className="py-5 pr-4">
      <p className="font-mono text-slate-800">
        {pharmacy.license_number ?? <span className="font-sans text-slate-500">MOU partner</span>}
      </p>
      {!pharmacy.has_license_scan && (
        <p className="mt-1 text-sm text-slate-500">No certificate uploaded yet</p>
      )}
      {pharmacy.has_license_scan && (
        <>
          <p
            className={`mt-1 text-sm ${pharmacy.license_expired ? 'font-medium text-red-700' : 'text-slate-500'}`}
          >
            {pharmacy.license_expired ? 'Expired' : 'Valid until'} {formatFullDate(expiry)}
          </p>
          <button
            type="button"
            onClick={async () =>
              onError(await openPrivateFile(`/admin/pharmacies/${pharmacy.id}/licence`))
            }
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary-dark"
          >
            <FileText size={16} /> View certificate
          </button>
        </>
      )}
      {reviewing && pharmacy.has_license_scan && !pharmacy.license_expired && (
        <fieldset className="mt-3 space-y-1.5">
          <legend className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Check the certificate
          </legend>
          {licenceChecks(pharmacy).map((check) => (
            <label key={check.key} className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(ticked[check.key])}
                onChange={(event) => onTick(check.key, event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              {check.label}
            </label>
          ))}
          <p className="pt-1 text-xs text-slate-500">
            Not sure? Confirm with the district drug inspector's office before approving.
          </p>
        </fieldset>
      )}
    </td>
  )
}

function PharmacyApprovalRow({ pharmacy, busy, onApprove, onReject, onError }) {
  const [ticked, setTicked] = useState({})
  const reviewing = pharmacy.approval_status !== 'approved'
  const allChecked = licenceChecks(pharmacy).every((check) => ticked[check.key])
  const canApprove = pharmacy.has_license_scan && !pharmacy.license_expired && allChecked

  // Says why Approve is greyed out
  const approveHint = !pharmacy.has_license_scan
    ? 'Waiting for the licence certificate'
    : pharmacy.license_expired
      ? 'Licence has expired'
      : allChecked
        ? ''
        : 'Tick the three checks first'

  return (
    <tr className="align-top">
      <td className="py-5 pr-4">
        <p className="font-semibold text-slate-800">{pharmacy.pharmacy_name}</p>
        <p className="text-sm text-slate-500">In charge: {pharmacy.full_name}</p>
        <p className="text-sm text-slate-400">{pharmacy.email}</p>
        <p className="text-sm text-slate-500">{pharmacy.address}</p>
        {pharmacy.rejection_reason && (
          <p className="mt-1 text-sm text-red-700">Reason: {pharmacy.rejection_reason}</p>
        )}
      </td>
      <td className="py-5 pr-4">
        <p className="text-slate-800">
          {pharmacy.area}, {pharmacy.city}
        </p>
        <p className="text-sm text-slate-500">
          {pharmacy.active_medicines} listed{' '}
          {pharmacy.active_medicines === 1 ? 'medicine' : 'medicines'}
          {pharmacy.open_orders > 0 && ` · ${pharmacy.open_orders} open orders`}
        </p>
      </td>
      <LicenceCell
        pharmacy={pharmacy}
        reviewing={reviewing}
        ticked={ticked}
        onTick={(key, value) => setTicked((current) => ({ ...current, [key]: value }))}
        onError={onError}
      />
      <td className="py-5 pr-4 text-slate-600">{formatShortDate(pharmacy.submitted_at)}</td>
      <td className="py-5 pr-4">
        <StatusBadge status={pharmacy.approval_status} />
        {pharmacy.reviewed_by_name && (
          <p className="mt-2 text-sm text-slate-500">
            By {pharmacy.reviewed_by_name}, {formatShortDate(pharmacy.reviewed_at)}
          </p>
        )}
      </td>
      <td className="py-5">
        <div className="flex gap-2">
          {reviewing && (
            <button
              type="button"
              onClick={() => onApprove(pharmacy)}
              disabled={busy || !canApprove}
              title={approveHint || undefined}
              className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              Approve
            </button>
          )}
          {pharmacy.approval_status !== 'rejected' && (
            <button
              type="button"
              onClick={() => onReject(pharmacy)}
              className="rounded-xl border border-primary/30 px-4 py-2.5 text-sm font-semibold text-primary-dark hover:bg-mint"
            >
              Reject
            </button>
          )}
        </div>
        {reviewing && approveHint && (
          <p className="mt-2 max-w-40 text-xs text-slate-500">{approveHint}</p>
        )}
      </td>
    </tr>
  )
}

// Rows of the admin approvals table for pharmacies. The table header lives in AdminHome.
function PharmacyApprovalRows({ pharmacies, busyId, onApprove, onReject, onError }) {
  return pharmacies.map((pharmacy) => (
    <PharmacyApprovalRow
      key={pharmacy.id}
      pharmacy={pharmacy}
      busy={busyId === pharmacy.id}
      onApprove={onApprove}
      onReject={onReject}
      onError={onError}
    />
  ))
}

export default PharmacyApprovalRows
