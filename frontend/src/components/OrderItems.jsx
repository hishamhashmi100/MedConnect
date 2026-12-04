import { formatFee } from '../utils/format'

// The lines of a medicine order with the total. Prices are the ones at the time of ordering.
function OrderItems({ order }) {
  return (
    <div className="rounded-2xl bg-page p-4">
      <ul className="space-y-2">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between gap-4 text-slate-700">
            <span>
              {item.medicine_name} <span className="text-slate-500">× {item.quantity}</span>
            </span>
            <span className="shrink-0">{formatFee(item.unit_price * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 font-semibold text-slate-800">
        <span>Total, cash on delivery</span>
        <span>{formatFee(order.total)}</span>
      </div>
    </div>
  )
}

export default OrderItems
