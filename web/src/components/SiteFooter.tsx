import { Link } from 'react-router-dom';

export function SiteFooter() {
  return (
    <footer className="border-t border-cream/10 bg-coal/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-3">
        <div>
          <p className="font-display text-xl">FADE <span className="text-brass">&amp;</span> BLADE</p>
          <p className="mt-3 max-w-xs text-sm text-muted">12 El Nasr St, Nasr City, Cairo. Sunday to Thursday 10:00-22:00, Saturday 11:00-20:00.</p>
        </div>
        <div className="text-sm text-muted">
          <p className="mb-3 text-xs uppercase tracking-[0.24em] text-brass">Visit</p>
          <Link to="/services" className="block py-1 hover:text-cream">Services &amp; prices</Link>
          <Link to="/book" className="block py-1 hover:text-cream">Book an appointment</Link>
          <Link to="/offers" className="block py-1 hover:text-cream">Current offers</Link>
        </div>
        <div className="text-sm text-muted">
          <p className="mb-3 text-xs uppercase tracking-[0.24em] text-brass">Contact</p>
          <a href="tel:+201001234567" className="block py-1 hover:text-cream">+20 100 123 4567</a>
          <a href="https://wa.me/201001234567" className="block py-1 hover:text-cream">WhatsApp</a>
        </div>
      </div>
      <div className="border-t border-cream/10 px-5 py-6 text-center text-xs text-muted">© {new Date().getFullYear()} Fade &amp; Blade. All appointments are confirmed by email.</div>
    </footer>
  );
}
