import { Minus, Plus } from 'lucide-react'

// The cart allows up to 100 of one medicine, the same limit as the backend
const MAX_QUANTITY = 100

// A small "- 2 +" control. max is usually the stock left.
function QuantityStepper({ value, max, onChange, disabled = false, label }) {
  const limit = Math.min(max, MAX_QUANTITY)
  const buttonClass =
    'flex h-9 w-9 items-center justify-center rounded-xl text-primary-dark hover:bg-mint disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= 1}
        aria-label={`Fewer ${label}`}
        className={buttonClass}
      >
        <Minus size={16} />
      </button>
      <span className="w-8 text-center font-semibold text-slate-800" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= limit}
        aria-label={`More ${label}`}
        className={buttonClass}
      >
        <Plus size={16} />
      </button>
    </div>
  )
}

export default QuantityStepper
