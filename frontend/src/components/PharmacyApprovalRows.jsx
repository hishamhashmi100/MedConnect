import { formatShortDate } from '../utils/format'
import StatusBadge from './StatusBadge'

// Rows of the admin approvals table for pharmacies. The table header lives in AdminHome.
function PharmacyApprovalRows({ pharmacies, busyId, onApprove, onReject }) {
  return pharmacies.map((pharmacy) => (
    <tr key={pharmacy.id} className="align-top">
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
      <td className="py-5 pr-4 font-mono text-slate-800">{pharmacy.license_number}</td>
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
          {pharmacy.approval_status !== 'approved' && (
            <button
              type="button"
              onClick={() => onApprove(pharmacy)}
              disabled={busyId === pharmacy.id}
              className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 hover:bg-primary-dark disabled:opacity-60"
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
      </td>
    </tr>
  ))
}

export default PharmacyApprovalRows
