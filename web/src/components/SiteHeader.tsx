import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Languages, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { cn } from '../lib/utils';

const links = [
  { to: '/services', key: 'nav.services' },
  { to: '/offers', key: 'nav.offers' },
  { to: '/gallery', key: 'nav.gallery' },
  { to: '/play', key: 'nav.play' },
  { to: '/queue', key: 'nav.queue' },
  { to: '/reviews', key: 'nav.reviews' },
  { to: '/book', key: 'nav.book' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { user } = useAuth();
  const { t, lang, toggle } = useLang();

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

  const languageButton = (
    <button
      type="button"
      onClick={toggle}
      className="glass flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-2 text-sm text-cream/80 transition hover:text-brasslight sm:px-3"
      aria-label={t('nav.switchLanguage')}
      title={t('nav.switchLanguage')}
    >
      <Languages size={16} />
      <span className={cn('hidden sm:inline', lang === 'ar' ? '' : 'font-arabic')}>{t('nav.language')}</span>
    </button>
  );

  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 transition-transform duration-500', hidden && '-translate-y-full')}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-3 sm:px-5">
        <Link to="/" className="whitespace-nowrap font-display text-base tracking-tight sm:text-lg">FADE <span className="text-brass">&amp;</span> BLADE</Link>
        <nav className="glass hidden items-center gap-1 rounded-full px-2 py-1 md:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) => cn('nav-link rounded-full px-4 py-2 text-sm transition', isActive ? 'bg-brass text-ink' : 'text-cream/80 hover:text-brasslight')}
            >
              {t(l.key)}
            </NavLink>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {languageButton}
          {user ? (
            <Link to="/account" className="btn btn-ghost max-w-28 truncate whitespace-nowrap px-3 py-2 text-sm sm:px-4">{user.name.split(' ')[0]}</Link>
          ) : (
            <Link to="/login" className="btn btn-ghost whitespace-nowrap px-3 py-2 text-sm sm:px-4">{t('nav.signin')}</Link>
          )}
          <button className="glass shrink-0 rounded-full p-2 md:hidden" onClick={() => setOpen((v) => !v)} aria-label={t('nav.menu')}>
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <div className="glass mx-4 rounded-2xl p-4 md:hidden">
          {[...links, { to: user ? '/account' : '/login', key: user ? 'nav.account' : 'nav.signin' }].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block px-2 py-3 text-sm text-cream/80">{t(l.key)}</Link>
          ))}
        </div>
      )}
    </header>
  );
}
