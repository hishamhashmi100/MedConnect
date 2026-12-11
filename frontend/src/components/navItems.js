import {
  Building2,
  CalendarCheck,
  CalendarClock,
  LayoutGrid,
  Package,
  Pill,
  ShoppingCart,
  Stethoscope,
  Store,
  UserRound,
} from 'lucide-react'

// Sidebar links for each role. "end" means the link is only active on that exact path,
// so Home is not highlighted on every page below it.
const NAV_ITEMS = {
  patient: [
    { to: '/', label: 'Home', icon: LayoutGrid, end: true },
    { to: '/doctors', label: 'Doctors', icon: Stethoscope },
    { to: '/appointments', label: 'My Appointments', icon: CalendarCheck },
    { to: '/pharmacies', label: 'Pharmacies', icon: Store },
    { to: '/medicines', label: 'Medicines', icon: Pill },
    { to: '/cart', label: 'Cart', icon: ShoppingCart },
    { to: '/orders', label: 'My Orders', icon: Package },
  ],
  doctor: [
    { to: '/doctor', label: 'Home', icon: LayoutGrid, end: true },
    { to: '/doctor/profile', label: 'Profile', icon: UserRound },
    { to: '/doctor/clinics', label: 'Clinics and fees', icon: Building2 },
    { to: '/doctor/availability', label: 'Weekly hours', icon: CalendarClock },
  ],
  pharmacy: [
    { to: '/pharmacy', label: 'Home', icon: LayoutGrid, end: true },
    { to: '/pharmacy/orders', label: 'Orders', icon: Package },
    { to: '/pharmacy/medicines', label: 'Medicines', icon: Pill },
    { to: '/pharmacy/profile', label: 'Pharmacy profile', icon: Building2 },
  ],
  admin: [{ to: '/admin', label: 'Overview', icon: LayoutGrid, end: true }],
}

// The link that matches the current page, used for the top bar title
export function currentNavItem(role, pathname) {
  return NAV_ITEMS[role].find((item) =>
    item.end ? pathname === item.to : pathname.startsWith(item.to),
  )
}

export default NAV_ITEMS
