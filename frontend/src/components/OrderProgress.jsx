import { Check } from 'lucide-react'
import { ORDER_STAGES, stageIndex } from '../utils/format'

// The four order stages as a progress bar, with the stages already reached filled in.
// Phones show one line with the current stage, since four labels don't fit side by side.
function OrderProgress({ status }) {
  const current = stageIndex(status)

  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-primary-dark sm:hidden">
        Step {current + 1} of {ORDER_STAGES.length}: {ORDER_STAGES[current].label}
      </p>
      <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
        {ORDER_STAGES.map((stage, index) => {
          const reached = index <= current
          return (
            <li key={stage.value} aria-current={index === current ? 'step' : undefined}>
              <div className={`h-2 rounded-full ${reached ? 'bg-primary' : 'bg-slate-200'}`} />
              <p
                className={`mt-2 hidden items-center gap-1 text-sm sm:flex ${
                  index === current
                    ? 'font-semibold text-primary-dark'
                    : reached
                      ? 'text-primary'
                      : 'text-slate-400'
                }`}
              >
                {index < current && <Check size={14} className="shrink-0" />}
                {stage.label}
              </p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export default OrderProgress
