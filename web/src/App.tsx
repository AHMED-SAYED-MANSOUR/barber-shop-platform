import { Route, Routes } from 'react-router-dom';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { Cursor, PageTransition, ScrollProgress, useSmoothScroll } from './components/motion';
import { Home } from './pages/Home';
import { Services } from './pages/Services';
import { Offers } from './pages/Offers';
import { Gallery } from './pages/Gallery';
import { Book } from './pages/Book';
import { Account } from './pages/Account';
import { Play } from './pages/Play';
import { Queue } from './pages/Queue';
import { Reviews } from './pages/Reviews';
import { Login, Register } from './pages/Auth';
import { ForgotPassword, ResetPassword } from './pages/Password';
import { AdminLayout } from './pages/admin/AdminLayout';
import { Dashboard } from './pages/admin/Dashboard';
import { AdminBookings } from './pages/admin/Bookings';
import { AdminServices } from './pages/admin/Services';
import { AdminOffers } from './pages/admin/Offers';
import { AdminHours } from './pages/admin/Hours';
import { AdminCustomers } from './pages/admin/Customers';
import { AdminCalendar } from './pages/admin/Calendar';
import { AdminGallery } from './pages/admin/Gallery';
import { AdminPayments } from './pages/admin/Payments';
import { AdminNotifications } from './pages/admin/Notifications';
import { AdminQueue } from './pages/admin/Queue';
import { AdminReviews } from './pages/admin/Reviews';

export default function App() {
  useSmoothScroll();
  return (
    <div className="grain min-h-screen">
      <ScrollProgress />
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
          <Route path="/forgot" element={<ForgotPassword />} />
          <Route path="/reset" element={<ResetPassword />} />
          <Route path="/play" element={<Play />} />
          <Route path="/queue" element={<Queue />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/account" element={<Account />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="bookings" element={<AdminBookings />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="offers" element={<AdminOffers />} />
            <Route path="hours" element={<AdminHours />} />
            <Route path="customers" element={<AdminCustomers />} />
            <Route path="calendar" element={<AdminCalendar />} />
            <Route path="gallery" element={<AdminGallery />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="notifications" element={<AdminNotifications />} />
            <Route path="queue" element={<AdminQueue />} />
            <Route path="reviews" element={<AdminReviews />} />
          </Route>
          <Route path="*" element={<div className="mx-auto max-w-xl px-5 pt-40 text-center"><p className="font-display text-4xl">404</p><p className="mt-2 text-muted">That page is not here.</p></div>} />
        </Routes>
      </main>
      <SiteFooter />
    </div>
  );
}
