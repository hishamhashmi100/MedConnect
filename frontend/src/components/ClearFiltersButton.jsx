import { X } from 'lucide-react'

function ClearFiltersButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 px-6 py-3 font-semibold text-slate-600 hover:border-primary/30 hover:bg-mint hover:text-primary-dark"
    >
      <X size={18} /> Clear filters
    </button>
  )
}

export default ClearFiltersButton
