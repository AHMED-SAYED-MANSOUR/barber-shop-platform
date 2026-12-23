import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';

const prisma = new PrismaClient();
const TZ = 'Africa/Cairo';
const D = (n: number) => new Prisma.Decimal(n.toFixed(2));

async function main() {
  const now = DateTime.now().setZone(TZ);

  await prisma.shopSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      name: 'Fade & Blade',
      nameAr: 'فيد آند بليد',
      taglineEn: 'Sharp cuts, hot towels, no waiting room.',
      taglineAr: 'قصّة نظيفة، فوطة سخنة، ومن غير انتظار.',
      phone: '+20 100 123 4567',
      whatsapp: '+20 100 123 4567',
      addressEn: '12 El Nasr St, Nasr City, Cairo',
      addressAr: '١٢ شارع النصر، مدينة نصر، القاهرة',
      timezone: TZ,
      currency: 'EGP',
      slotIntervalMinutes: 15,
      bufferMinutes: 10,
      minLeadTimeMinutes: 60,
      maxAdvanceDays: 45,
      cancellationWindowHours: 12,
      loyaltyPointsPerBooking: 10,
    },
  });

  // Sun-Thu 10:00-22:00 with a 15:00-16:00 break, Fri closed, Sat 11:00-20:00
  const hours = [
    { dayOfWeek: 0, openMinute: 600, closeMinute: 1320, isClosed: false },
    { dayOfWeek: 1, openMinute: 600, closeMinute: 1320, isClosed: false },
    { dayOfWeek: 2, openMinute: 600, closeMinute: 1320, isClosed: false },
    { dayOfWeek: 3, openMinute: 600, closeMinute: 1320, isClosed: false },
    { dayOfWeek: 4, openMinute: 600, closeMinute: 1320, isClosed: false },
    { dayOfWeek: 5, openMinute: 0, closeMinute: 0, isClosed: true },
    { dayOfWeek: 6, openMinute: 660, closeMinute: 1200, isClosed: false },
  ];
  for (const h of hours) {
    await prisma.businessHour.upsert({
      where: { dayOfWeek: h.dayOfWeek },
      update: { ...h, breakStartMinute: h.isClosed ? null : 900, breakEndMinute: h.isClosed ? null : 960 },
      create: { ...h, breakStartMinute: h.isClosed ? null : 900, breakEndMinute: h.isClosed ? null : 960 },
    });
  }

  const services = [
    { slug: 'signature-cut', nameEn: 'Signature cut', nameAr: 'قصّة سيجنتشر', durationMinutes: 45, price: D(250), category: 'HAIR', sortOrder: 1, descriptionEn: 'Consultation, wash, cut and finish with the senior barber.', descriptionAr: 'استشارة وغسيل وقصّة وتصفيف مع كبير الحلاقين.' },
    { slug: 'skin-fade', nameEn: 'Skin fade', nameAr: 'فيد ناعم', durationMinutes: 40, price: D(200), category: 'HAIR', sortOrder: 2, descriptionEn: 'Clipper work down to the skin with a razor line-up.', descriptionAr: 'قصّة ماكينة لحد الجلد مع تحديد بالموس.' },
    { slug: 'beard-sculpt', nameEn: 'Beard sculpt', nameAr: 'تشكيل الدقن', durationMinutes: 30, price: D(150), category: 'BEARD', sortOrder: 3, descriptionEn: 'Shape, line and oil. Hot towel finish.', descriptionAr: 'تشكيل وتحديد وزيت، وفوطة سخنة في الآخر.' },
    { slug: 'hot-towel-shave', nameEn: 'Hot towel shave', nameAr: 'حلاقة بالفوطة السخنة', durationMinutes: 35, price: D(180), category: 'SHAVE', sortOrder: 4, descriptionEn: 'Straight razor, hot towels, balm.', descriptionAr: 'موس عادي وفوط سخنة وبلسم.' },
    { slug: 'cut-and-beard', nameEn: 'Cut + beard', nameAr: 'قصّة ودقن', durationMinutes: 70, price: D(360), category: 'PACKAGE', sortOrder: 5, descriptionEn: 'The full reset: cut, beard sculpt, hot towel.', descriptionAr: 'الباكدج الكامل: قصّة وتشكيل دقن وفوطة سخنة.' },
    { slug: 'kids-cut', nameEn: 'Kids cut', nameAr: 'قصّة أطفال', durationMinutes: 30, price: D(120), category: 'KIDS', sortOrder: 6, descriptionEn: 'Under 12s, cartoons on the screen.', descriptionAr: 'تحت ١٢ سنة، وكارتون على الشاشة.' },
    { slug: 'beard-colour', nameEn: 'Beard colour', nameAr: 'صبغة دقن', durationMinutes: 40, price: D(220), category: 'COLOR', sortOrder: 7, descriptionEn: 'Grey blending, ammonia-free.', descriptionAr: 'تغطية الشيب بألوان من غير أمونيا.' },
  ] as const;
  for (const s of services) {
    await prisma.service.upsert({
      where: { slug: s.slug },
      update: { ...s },
      create: { ...s, isActive: true, imageUrl: null },
    });
  }

  const offers = [
    {
      code: 'FIRST20',
      titleEn: '20% off your first visit',
      titleAr: '٢٠٪ خصم على أول زيارة',
      descriptionEn: 'New customers only. One use per account.',
      descriptionAr: 'للعملاء الجدد فقط، مرة واحدة لكل حساب.',
      discountType: 'PERCENT' as const,
      discountValue: D(20),
      startsAt: now.minus({ days: 7 }).toUTC().toJSDate(),
      endsAt: now.plus({ days: 60 }).toUTC().toJSDate(),
      maxRedemptions: 200,
      appliesToAllServices: true,
    },
    {
      code: 'MIDWEEK50',
      titleEn: 'EGP 50 off cut + beard',
      titleAr: '٥٠ جنيه خصم على القصّة والدقن',
      descriptionEn: 'Sunday to Wednesday, on the cut + beard package.',
      descriptionAr: 'من الأحد للأربع، على باكدج القصّة والدقن.',
      discountType: 'FIXED' as const,
      discountValue: D(50),
      startsAt: now.minus({ days: 2 }).toUTC().toJSDate(),
      endsAt: now.plus({ days: 30 }).toUTC().toJSDate(),
      maxRedemptions: 100,
      appliesToAllServices: false,
    },
    {
      code: 'OLDSTOCK',
      titleEn: 'Expired test offer',
      titleAr: 'عرض منتهي للاختبار',
      descriptionEn: 'Kept to prove expired offers are rejected.',
      descriptionAr: 'متساب عشان نثبت إن العروض المنتهية بتترفض.',
      discountType: 'PERCENT' as const,
      discountValue: D(10),
      startsAt: now.minus({ days: 60 }).toUTC().toJSDate(),
      endsAt: now.minus({ days: 30 }).toUTC().toJSDate(),
      maxRedemptions: null,
      appliesToAllServices: true,
    },
  ];
  for (const o of offers) {
    const created = await prisma.offer.upsert({ where: { code: o.code }, update: { ...o }, create: { ...o } });
    if (!o.appliesToAllServices) {
      const svc = await prisma.service.findUnique({ where: { slug: 'cut-and-beard' } });
      if (svc) {
        await prisma.offerService.upsert({
          where: { offerId_serviceId: { offerId: created.id, serviceId: svc.id } },
          update: {},
          create: { offerId: created.id, serviceId: svc.id },
        });
      }
    }
  }

  const gallery = [
    { title: 'Textured crop', titleAr: 'كروب منفوش', imageUrl: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'crop', barberName: 'Hassan', sortOrder: 1 },
    { title: 'Mid skin fade', titleAr: 'فيد متوسط', imageUrl: 'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'fade', barberName: 'Hassan', sortOrder: 2 },
    { title: 'Classic side part', titleAr: 'سايد بارت كلاسيك', imageUrl: 'https://images.unsplash.com/photo-1521490683712-35a1cb235d1c?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'classic', barberName: 'Omar', sortOrder: 3 },
    { title: 'Full beard sculpt', titleAr: 'دقن مشكّلة', imageUrl: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'beard', barberName: 'Omar', sortOrder: 4 },
    { title: 'Buzz with line-up', titleAr: 'بز مع تحديد', imageUrl: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'buzz', barberName: 'Hassan', sortOrder: 5 },
    { title: 'Curly top, tight sides', titleAr: 'كيرلي فوق وتحت قصير', imageUrl: 'https://images.unsplash.com/photo-1622287162716-f311baa1a2b8?auto=format&fit=crop&q=70&w=900&h=1100', styleTag: 'curly', barberName: 'Youssef', sortOrder: 6 },
  ];
  for (const g of gallery) {
    const existing = await prisma.galleryItem.findFirst({ where: { title: g.title } });
    if (existing) await prisma.galleryItem.update({ where: { id: existing.id }, data: g });
    else await prisma.galleryItem.create({ data: g });
  }

  const password = await bcrypt.hash('Password123!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@fadeandblade.test' },
    update: {},
    create: { name: 'Shop Admin', email: 'admin@fadeandblade.test', passwordHash: password, role: 'ADMIN', phone: '+201000000001' },
  });
  await prisma.user.upsert({
    where: { email: 'ahmed@example.com' },
    update: {},
    create: { name: 'Ahmed Mansour', email: 'ahmed@example.com', passwordHash: password, role: 'CUSTOMER', phone: '+201125945840' },
  });

  const pastCount = await prisma.booking.count({ where: { startsAt: { lt: new Date() } } });
  if (pastCount === 0) {
    const customer = await prisma.user.findUnique({ where: { email: 'ahmed@example.com' } });
    const allServices = await prisma.service.findMany({ orderBy: { sortOrder: 'asc' } });
    const statuses = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'] as const;
    let n = 0;
    if (customer) {
      for (let day = 30; day >= 1; day -= 1) {
        const date = now.minus({ days: day }).startOf('day');
        if (date.weekday === 5) continue;
        for (const hour of [11, 13, 16, 18]) {
          if ((day + hour) % 3 === 0) continue;
          const svc = allServices[(day + hour) % allServices.length];
          const start = date.set({ hour, minute: 0 });
          const end = start.plus({ minutes: svc.durationMinutes });
          const status = statuses[(day + hour) % statuses.length];
          n += 1;
          await prisma.booking.create({ data: { reference: 'BK-9' + String(n).padStart(5, '0'), userId: customer.id, serviceId: svc.id, status, startsAt: start.toUTC().toJSDate(), endsAt: end.toUTC().toJSDate(), priceOriginal: svc.price, discountAmount: new Prisma.Decimal(0), priceTotal: svc.price, currency: 'EGP', customerName: customer.name, customerPhone: customer.phone ?? '', createdAt: start.minus({ days: 2 }).toUTC().toJSDate() } });
        }
      }
    }
    console.log('[seed] historical bookings: ' + n);
  }

  console.log('[seed] done: services, offers, hours, gallery, users');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
