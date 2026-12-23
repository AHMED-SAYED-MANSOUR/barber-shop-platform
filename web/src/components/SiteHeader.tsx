import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/utils';

const links = [
  { to: '/services', label: 'Services' },
  { to: '/offers', label: 'Offers' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/play', label: 'Waiting room' },
  { to: '/queue', label: 'Queue' },
  { to: '/reviews', label: 'Reviews' },
  { to: '/book', label: 'Book' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    let last = 0;
    const onScroll = () => {
      const y = window.scrollY;
      setHidden(y > last && y > 160);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 transition-transform duration-500', hidden && '-translate-y-full')}>
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link to="/" className="font-display text-lg tracking-tight">FADE <span className="text-brass">&amp;</span> BLADE</Link>
        <nav className="glass hidden items-center gap-1 rounded-full px-2 py-1 md:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) => cn('rounded-full px-4 py-2 text-sm transition', isActive ? 'bg-brass text-ink' : 'text-cream/80 hover:text-brasslight')}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <Link to="/account" className="btn btn-ghost px-4 py-2 text-sm">{user.name.split(' ')[0]}</Link>
          ) : (
            <Link to="/login" className="btn btn-ghost px-4 py-2 text-sm">Sign in</Link>
          )}
          <button className="glass rounded-full p-2 md:hidden" onClick={() => setOpen((v) => !v)} aria-label="Menu">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="glass mx-4 rounded-2xl p-4 md:hidden">
          {[...links, { to: user ? '/account' : '/login', label: user ? 'My bookings' : 'Sign in' }].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block px-2 py-3 text-sm text-cream/80">{l.label}</Link>
          ))}
        </div>
      )}
    </header>
  );
}
