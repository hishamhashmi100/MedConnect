import { Search } from 'lucide-react'

// A labelled search box that matches the filter dropdowns next to it
function SearchField({ label, value, onChange, placeholder }) {
  return (
    <label className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10">
      <Search size={20} className="shrink-0 text-slate-400" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-primary-dark">{label}</span>
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={label}
          className="w-full bg-transparent py-1 text-slate-800 outline-none placeholder:text-slate-400"
        />
      </span>
    </label>
  )
}

export default SearchField
