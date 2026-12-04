// One badge for approval statuses, appointment statuses and medicine order stages
const STYLES = {
  pending: { label: 'Pending', className: 'bg-pending text-pending-text' },
  approved: { label: 'Approved', className: 'bg-mint text-primary-dark' },
  rejected: { label: 'Rejected', className: 'bg-red-50 text-red-700' },
  confirmed: { label: 'Confirmed', className: 'bg-mint text-primary-dark' },
  completed: { label: 'Completed', className: 'bg-slate-100 text-slate-600' },
  // Shown to patients only, worked out from the time (see patientStatus)
  in_progress: { label: 'In progress', className: 'bg-mint text-primary-dark' },
  awaiting_completion: { label: 'Awaiting completion', className: 'bg-pending text-pending-text' },
  cancelled: { label: 'Cancelled', className: 'bg-red-50 text-red-700' },
  preparing: { label: 'Preparing', className: 'bg-pending text-pending-text' },
  out_for_delivery: { label: 'Out for Delivery', className: 'bg-sky-50 text-sky-800' },
  delivered: { label: 'Delivered', className: 'bg-slate-100 text-slate-600' },
}

function StatusBadge({ status }) {
  const style = STYLES[status]
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${style.className}`}
    >
      {style.label}
    </span>
  )
}

export default StatusBadge
