import { Route, Routes } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { Cursor, PageTransition, useSmoothScroll } from './components/motion';
import { Home } from './pages/Home';
import { Services } from './pages/Services';
import { Offers } from './pages/Offers';
import { Gallery } from './pages/Gallery';
import { Book } from './pages/Book';
import { Account } from './pages/Account';
import { Login, Register } from './pages/Auth';

export default function App() {
  useSmoothScroll();
  return (
    <div className="grain min-h-screen">
      <Cursor />
      <PageTransition />
      <SiteHeader />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/services" element={<Services />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/book" element={<Book />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<div className="mx-auto max-w-xl px-5 pt-40 text-center"><p className="font-display text-4xl">404</p><p className="mt-2 text-muted">That page is not here.</p></div>} />
        </Routes>
      </main>
      <SiteFooter />
    </div>
  );
}
