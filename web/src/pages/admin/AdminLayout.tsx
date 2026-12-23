import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { BarChart3, Bell, CalendarDays, Clock, CreditCard, Images, Scissors, Star, Tag, Users } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { cn } from '../../lib/utils';

const nav = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/admin/queue', label: 'Queue', icon: Users },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/bookings', label: 'Bookings', icon: BarChart3 },
  { to: '/admin/services', label: 'Services', icon: Scissors },
  { to: '/admin/offers', label: 'Offers', icon: Tag },
  { to: '/admin/hours', label: 'Hours & holidays', icon: Clock },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/gallery', label: 'Gallery', icon: Images },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
];

export function AdminLayout() {
  const { user, loading } = useAuth();
  if (loading) return <div className="px-6 pt-32 text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login?next=/admin" replace />;
  if (user.role === 'CUSTOMER') {
    return (
      <div className="mx-auto max-w-lg px-5 pt-40 text-center">
        <p className="font-display text-3xl">Staff only</p>
        <p className="mt-2 text-muted">This account does not have access to the dashboard.</p>
      </div>
    );
  }
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pb-24 pt-24 md:flex-row">
      <aside className="md:w-56 md:shrink-0">
        <p className="mb-3 px-2 text-xs uppercase tracking-[0.24em] text-brass">Dashboard</p>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm transition', isActive ? 'bg-brass text-ink' : 'text-cream/75 hover:bg-coal hover:text-cream')}>
              <Icon size={16} /> {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-6 hidden px-2 text-xs text-muted md:block">Signed in as {user.name} · {user.role.toLowerCase()}</p>
      </aside>
      <div className="min-w-0 flex-1"><Outlet /></div>
    </div>
  );
}
