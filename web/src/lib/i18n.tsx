import { toArabicDigits } from './utils';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'ar';

type Entry = { en: string; ar: string };

// One place for every word the site says. A missing key falls back to the key
// itself so a gap shows up in review instead of rendering an empty string.
const dict: Record<string, Entry> = {
  'nav.services': { en: 'Services', ar: 'الخدمات' },
  'nav.offers': { en: 'Offers', ar: 'العروض' },
  'nav.gallery': { en: 'Gallery', ar: 'أعمالنا' },
  'nav.play': { en: 'Waiting room', ar: 'غرفة الانتظار' },
  'nav.queue': { en: 'Queue', ar: 'الطابور' },
  'nav.reviews': { en: 'Reviews', ar: 'التقييمات' },
  'nav.book': { en: 'Book', ar: 'احجز' },
  'nav.account': { en: 'My bookings', ar: 'حجوزاتي' },
  'nav.signin': { en: 'Sign in', ar: 'تسجيل الدخول' },
  'nav.menu': { en: 'Menu', ar: 'القائمة' },
  'nav.language': { en: 'العربية', ar: 'English' },
  'nav.switchLanguage': { en: 'Switch to Arabic', ar: 'التبديل للإنجليزية' },

  'footer.address': {
    en: '12 El Nasr St, Nasr City, Cairo. Sunday to Thursday 10:00-22:00, Saturday 11:00-20:00.',
    ar: '١٢ شارع النصر، مدينة نصر، القاهرة. من الأحد للخميس ١٠:٠٠-٢٢:٠٠، والسبت ١١:٠٠-٢٠:٠٠.',
  },
  'footer.visit': { en: 'Visit', ar: 'زورنا' },
  'footer.contact': { en: 'Contact', ar: 'تواصل' },
  'footer.services': { en: 'Services & prices', ar: 'الخدمات والأسعار' },
  'footer.book': { en: 'Book an appointment', ar: 'احجز ميعاد' },
  'footer.offers': { en: 'Current offers', ar: 'العروض الحالية' },
  'footer.rights': { en: 'Fade & Blade. All appointments are confirmed by email.', ar: 'فيد آند بليد. كل الحجوزات بتتأكد بالإيميل.' },

  'home.badge': { en: 'Nasr City · open 6 days', ar: 'مدينة نصر · مفتوح ٦ أيام' },
  'home.title1': { en: 'Sharp cuts.', ar: 'قصّات مظبوطة.' },
  'home.title2': { en: 'No waiting.', ar: 'من غير انتظار.' },
  'home.lead': {
    en: "Book the chair, not the queue. Pick a service, pick a time, and it is held for you — the shop's calendar updates the second you confirm.",
    ar: 'احجز الكرسي مش الطابور. اختار الخدمة والوقت، والميعاد بيتحجز لك، والتقويم بيتحدّث في نفس اللحظة.',
  },
  'home.bookCta': { en: 'Book a chair', ar: 'احجز كرسي' },
  'home.pricesCta': { en: 'See prices', ar: 'شوف الأسعار' },
  'home.days': { en: 'days a week', ar: 'أيام في الأسبوع' },
  'home.barbers': { en: 'barbers', ar: 'حلاقين' },
  'home.rating': { en: 'average rating', ar: 'متوسط التقييم' },
  'home.city': { en: 'Cairo', ar: 'القاهرة' },
  'home.menuKicker': { en: 'The menu', ar: 'المنيو' },
  'home.menuTitle': { en: 'What the chair costs', ar: 'أسعار الكرسي' },
  'home.menuLead': {
    en: 'Every price includes the wash, the finish and the advice. No surprise add-ons at the counter.',
    ar: 'كل سعر شامل الغسيل والتصفيف والنصيحة. مفيش إضافات مفاجئة على الكاشير.',
  },
  'home.loadingMenu': { en: 'Loading the menu…', ar: 'بيحمّل المنيو…' },
  'home.menuError': { en: 'Could not load services. Is the API running?', ar: 'مش قادرين نحمّل الخدمات. جرّب تاني بعد شوية.' },
  'home.offersKicker': { en: 'Live offers', ar: 'عروض شغالة' },
  'home.offersTitle': { en: 'Running right now', ar: 'متاحة دلوقتي' },
  'home.chairKicker': { en: 'The chair', ar: 'الكرسي' },
  'home.chairTitle': { en: 'Cuts we have already sent out', ar: 'قصّات خرجت من عندنا' },
  'home.chairLead': { en: 'Scroll sideways — real work from the shop floor.', ar: 'اسحب بجانب بعضه — شغل حقيقي من الصالون.' },
  'home.portfolio': { en: 'See the whole portfolio', ar: 'شوف كل الأعمال' },
  'home.ctaTitle': { en: 'The chair is free in a minute.', ar: 'الكرسي فاضي بعد دقيقة.' },
  'home.ctaLead': { en: 'Pick a slot and it is yours — no deposit, cancel free up to 12 hours before.', ar: 'اختار ميعاد ويبقى لك — مفيش عربون، والإلغاء مجاني لحد ١٢ ساعة قبل الميعاد.' },
  'home.ctaButton': { en: 'Book now', ar: 'احجز دلوقتي' },

  'services.kicker': { en: 'Menu', ar: 'المنيو' },
  'services.title': { en: 'Services and prices', ar: 'الخدمات والأسعار' },
  'services.lead': {
    en: 'Prices in EGP. Duration is what the chair is held for, so book the slot you actually need.',
    ar: 'الأسعار بالجنيه المصري. المدة هي وقت الكرسي، فاحجز الوقت اللي محتاجه فعلاً.',
  },
  'services.loading': { en: 'Loading…', ar: 'بيحمّل…' },
  'services.error': { en: 'Could not reach the API.', ar: 'مش قادرين نوصل للسيرفر.' },
  'services.minutes': { en: 'minutes', ar: 'دقيقة' },
  'services.book': { en: 'Book', ar: 'احجز' },

  'offers.kicker': { en: 'Offers', ar: 'العروض' },
  'offers.title': { en: 'What is running now', ar: 'العروض الشغالة دلوقتي' },
  'offers.lead': {
    en: 'Pick an offer and it is applied at checkout for you. One use per booking, and the server checks the dates again before it confirms.',
    ar: 'اختار عرض ويتطبّق لوحده وقت الدفع. استخدام واحد لكل حجز، والسيرفر بيتأكد من التواريخ تاني قبل التأكيد.',
  },
  'offers.ends': { en: 'Ends', ar: 'ينتهي' },
  'offers.code': { en: 'Code', ar: 'الكود' },
  'offers.use': { en: 'Use this offer', ar: 'استخدم العرض' },
  'offers.off': { en: 'off', ar: 'خصم' },
  'offers.loading': { en: 'Loading…', ar: 'بيحمّل…' },

  'gallery.kicker': { en: 'Portfolio', ar: 'أعمالنا' },
  'gallery.title': { en: 'Previous cuts and beard work', ar: 'قصّات ودقن شغلناها' },
  'gallery.lead': {
    en: 'Filter by what you are after, then book the barber whose work you liked.',
    ar: 'شوف اللي يعجبك، واحجز مع الحلاق اللي شغله عجبك.',
  },

  'book.kicker': { en: 'Booking', ar: 'الحجز' },
  'book.title': { en: 'Pick a chair, pick a time', ar: 'اختار الكرسي والوقت' },
  'book.lead': {
    en: 'The slot is held the moment you confirm. Cancel free up to 12 hours before.',
    ar: 'الميعاد بيتحجز بمجرد ما تأكد. الإلغاء مجاني لحد ١٢ ساعة قبل الميعاد.',
  },
  'book.step.service': { en: 'Service', ar: 'الخدمة' },
  'book.step.time': { en: 'Date & time', ar: 'التاريخ والوقت' },
  'book.step.confirm': { en: 'Confirm', ar: 'التأكيد' },
  'book.offerApplied': { en: 'Offer {code} is applied', ar: 'العرض {code} متطبّق' },
  'book.remove': { en: 'remove', ar: 'إزالة' },
  'book.soonest': { en: 'Soonest openings', ar: 'أقرب مواعيد' },
  'status.PENDING': { en: 'pending', ar: 'قيد التأكيد' },
  'status.CONFIRMED': { en: 'confirmed', ar: 'مؤكد' },
  'status.COMPLETED': { en: 'completed', ar: 'تم' },
  'status.CANCELLED': { en: 'cancelled', ar: 'ملغي' },
  'status.NO_SHOW': { en: 'no show', ar: 'مجاش' },
  'err.BOOKING_LIMIT': { en: 'You already hold the maximum number of upcoming bookings. Cancel one from your account or call the shop.', ar: 'عندك أقصى عدد حجوزات جاية مسموح بيه. الغي واحد من حسابك أو كلم المحل.' },
  'err.SLOT_TAKEN': { en: 'That time was just taken. Pick another slot.', ar: 'الوقت ده اتحجز للتو. اختار ميعاد تاني.' },
  'err.OUTSIDE_HOURS': { en: 'The shop is not open at that time.', ar: 'المحل مش فاتح في الوقت ده.' },
  'err.SHOP_CLOSED': { en: 'The shop is closed that day.', ar: 'المحل مقفول في اليوم ده.' },
  'err.CANCELLATION_WINDOW_PASSED': { en: 'Too late to cancel this one. Call the shop and they will sort it out.', ar: 'فات وقت الإلغاء المجاني. كلم المحل وهما هيتصرفوا.' },
  'err.OFFER_EXHAUSTED': { en: 'That offer has been fully used.', ar: 'العرض ده اتستخدم بالكامل.' },
  'err.OFFER_EXPIRED': { en: 'That offer has ended.', ar: 'العرض ده انتهى.' },
  'err.OFFER_NOT_STARTED': { en: 'That offer has not started yet.', ar: 'العرض ده لسه ما بدأش.' },
  'err.OFFER_NOT_APPLICABLE': { en: 'That offer does not cover this service.', ar: 'العرض ده مش بينطبق على الخدمة دي.' },
  'err.DUPLICATE': { en: 'That already exists.', ar: 'ده موجود بالفعل.' },
  'err.FORBIDDEN': { en: 'You are not allowed to do that.', ar: 'مش مسموح لك تعمل ده.' },
  'err.UNAUTHORIZED': { en: 'Please sign in again.', ar: 'سجل الدخول تاني من فضلك.' },
  'err.NOT_FOUND': { en: 'We could not find that.', ar: 'مش لاقيين ده.' },
  'err.BAD_REQUEST': { en: 'Something in that form is not right.', ar: 'في حاجة في الفورم مش مظبوطة.' },
  'err.CONFLICT': { en: 'That clashes with something already booked.', ar: 'ده بيتعارض مع حجز موجود.' },
  'err.INTERNAL': { en: 'Something went wrong on our side. Try again.', ar: 'حصلت مشكلة عندنا. جرب تاني.' },
  'day.today': { en: 'Today', ar: 'النهاردة' },
  'day.tomorrow': { en: 'Tomorrow', ar: 'بكرة' },
  'day.sunday': { en: 'Sunday', ar: 'الأحد' },
  'day.monday': { en: 'Monday', ar: 'الاتنين' },
  'day.tuesday': { en: 'Tuesday', ar: 'الثلاثاء' },
  'day.wednesday': { en: 'Wednesday', ar: 'الأربعاء' },
  'day.thursday': { en: 'Thursday', ar: 'الخميس' },
  'day.friday': { en: 'Friday', ar: 'الجمعة' },
  'day.saturday': { en: 'Saturday', ar: 'السبت' },
  'book.quietest': {
    en: 'Quietest stretch in the next two weeks: {weekday} between {from} and {to}, measured from {count} bookings on the books.',
    ar: 'أهدى وقت في الأسبوعين الجايين: {weekday} بين {from} و{to}، على أساس {count} حجز في الدفتر.',
  },
  'book.checking': { en: 'Checking the calendar…', ar: 'بنراجع التقويم…' },
  'book.closed': { en: 'The shop is closed that day. Pick another date from the strip above.', ar: 'الصالون مقفول اليوم ده. اختار يوم تاني من فوق.' },
  'book.back': { en: 'Back', ar: 'رجوع' },
  'book.continue': { en: 'Continue', ar: 'كمل' },
  'book.service': { en: 'Service', ar: 'الخدمة' },
  'book.total': { en: 'Total', ar: 'الإجمالي' },
  'book.points': { en: 'Loyalty points ({points})', ar: 'نقاط الولاء ({points})' },
  'book.offerCode': { en: 'Offer code (optional)', ar: 'كود العرض (اختياري)' },
  'book.usePoints': { en: 'Use your points ({points} available, worth {value})', ar: 'استخدم نقاطك ({points} متاحة، بتساوي {value})' },
  'book.pointsShort': { en: '{points} pts', ar: '{points} نقطة' },
  'book.notes': { en: 'Anything the barber should know?', ar: 'حاجة تحب الحلاق يعرفها؟' },
  'book.notesPlaceholder': { en: 'Number 2 on the sides, keep the length on top', ar: 'ماكينة ٢ على الجوانب، وسيب الطول من فوق' },
  'book.confirm': { en: 'Confirm booking', ar: 'أكد الحجز' },
  'book.holding': { en: 'Holding the slot…', ar: 'بنحجز الميعاد…' },
  'book.signInToConfirm': { en: 'Sign in to confirm', ar: 'سجّل الدخول للتأكيد' },
  'book.bookedTitle': { en: 'You are in the book.', ar: 'اتحجزت في الدفتر.' },
  'book.bookedLine': { en: 'Booking {reference} · {date} at {time}', ar: 'حجز {reference} · {date} الساعة {time}' },
  'book.saved': { en: '{total} minus {discount} in offers and points', ar: '{total} ناقص {discount} عروض ونقاط' },
  'book.myBookings': { en: 'My bookings', ar: 'حجوزاتي' },
  'book.bookAnother': { en: 'Book another', ar: 'احجز تاني' },

  'auth.signIn': { en: 'Sign in', ar: 'تسجيل الدخول' },
  'auth.signUp': { en: 'Create an account', ar: 'اعمل حساب' },
  'auth.email': { en: 'Email', ar: 'الإيميل' },
  'auth.password': { en: 'Password', ar: 'الباسورد' },
  'auth.name': { en: 'Name', ar: 'الاسم' },
  'auth.phone': { en: 'Phone', ar: 'الموبايل' },
  'auth.needAccount': { en: 'No account yet?', ar: 'معندكش حساب؟' },
  'auth.haveAccount': { en: 'Already have an account?', ar: 'عندك حساب؟' },

  'account.title': { en: 'My bookings', ar: 'حجوزاتي' },
  'account.points': { en: 'Loyalty points', ar: 'نقاط الولاء' },
  'account.upcoming': { en: 'Upcoming', ar: 'الجاية' },
  'account.past': { en: 'Past', ar: 'اللي فاتت' },
  'account.cancel': { en: 'Cancel', ar: 'إلغاء' },
  'account.empty': { en: 'Nothing booked yet.', ar: 'مفيش حجوزات لسه.' },

  'queue.title': { en: 'Live queue', ar: 'الطابور دلوقتي' },
  'reviews.title': { en: 'Reviews', ar: 'التقييمات' },
  'auth.welcomeBack': { en: 'Welcome back', ar: 'نورت تاني' },
  'auth.firstVisit': { en: 'First visit', ar: 'أول زيارة' },
  'auth.emailPlaceholder': { en: 'Email', ar: 'الإيميل' },
  'auth.passwordPlaceholder': { en: 'Password', ar: 'الباسورد' },
  'auth.signingIn': { en: 'Signing in…', ar: 'بنسجّل الدخول…' },
  'auth.newHere': { en: 'New here?', ar: 'أول مرة معانا؟' },
  'auth.registerLead': {
    en: "One account keeps your bookings, your points and your barber's notes together.",
    ar: 'حساب واحد بيجمع حجوزاتك ونقاطك وملاحظات الحلاق.',
  },
  'auth.fullName': { en: 'Full name', ar: 'الاسم بالكامل' },
  'auth.phoneOptional': { en: 'Phone (optional)', ar: 'الموبايل (اختياري)' },
  'auth.passwordRule': { en: 'Password (8+ characters)', ar: 'الباسورد (٨ حروف أو أكتر)' },
  'auth.creating': { en: 'Creating…', ar: 'بنعمل الحساب…' },
  'auth.createAccount': { en: 'Create account', ar: 'اعمل حساب' },
  'auth.bookedBefore': { en: 'Already booked before?', ar: 'حجزت معانا قبل كده؟' },
  'auth.signInLink': { en: 'Sign in', ar: 'سجّل الدخول' },
  'auth.createLink': { en: 'Create an account', ar: 'اعمل حساب' },

  'account.kicker': { en: 'Your account', ar: 'حسابك' },
  'account.signOut': { en: 'Sign out', ar: 'تسجيل الخروج' },
  'account.loading': { en: 'Loading…', ar: 'بيحمّل…' },
  'account.upcomingStat': { en: 'Upcoming', ar: 'الجاية' },
  'account.pointsStat': { en: 'Points', ar: 'النقاط' },
  'account.pastStat': { en: 'Past visits', ar: 'زيارات فاتت' },
  'account.loyalty': { en: 'Loyalty', ar: 'الولاء' },
  'account.pointsWord': { en: 'points', ar: 'نقطة' },
  'account.worth': { en: 'Worth {value} off your next visit. Every completed cut earns points.', ar: 'بتساوي {value} خصم على زيارتك الجاية. كل قصّة بتخلص بتكسب نقاط.' },
  'account.earned': { en: 'earned', ar: 'مكتسب' },
  'account.spent': { en: 'spent', ar: 'مستخدم' },
  'account.visits': { en: 'visits', ar: 'زيارات' },
  'account.noPoints': { en: 'No points yet. They land here after your first visit.', ar: 'مفيش نقاط لسه. بتظهر هنا بعد أول زيارة.' },
  'account.upcomingTitle': { en: 'Upcoming', ar: 'الحجوزات الجاية' },
  'account.nothingBooked': { en: 'Nothing booked yet.', ar: 'مفيش حجوزات لسه.' },
  'account.pickTime': { en: 'Pick a time', ar: 'اختار ميعاد' },
  'account.history': { en: 'History', ar: 'السجل' },

  'queue.kicker': { en: 'Walk in', ar: 'من غير ميعاد' },
  'queue.lead': {
    en: 'No appointment? Take a ticket here or at the desk. This page updates itself as the chair frees up.',
    ar: 'مفيش ميعاد؟ خد تذكرة من هنا أو من الاستقبال. الصفحة بتتحدّث لوحدها لما الكرسي يفضى.',
  },
  'queue.nowServing': { en: 'Now in the chair', ar: 'دلوقتي على الكرسي' },
  'queue.free': { en: 'Free', ar: 'فاضي' },
  'queue.chairEmpty': { en: 'The chair is empty right now', ar: 'الكرسي فاضي دلوقتي' },
  'queue.waiting': { en: 'Waiting', ar: 'مستنيين' },
  'queue.servedToday': { en: '{count} served today', ar: '{count} اتخدموا النهاردة' },
  'queue.ifYouJoin': { en: 'If you join now', ar: 'لو انضميت دلوقتي' },
  'queue.min': { en: 'min', ar: 'دقيقة' },
  'queue.averageCut': { en: 'Average cut {minutes} min', ar: 'متوسط القصّة {minutes} دقيقة' },
  'queue.inLine': { en: 'In line', ar: 'في الطابور' },
  'queue.nextUp': { en: 'Next up', ar: 'اللي بعده' },
  'queue.ahead': { en: '{count} ahead', ar: 'قبله {count}' },
  'queue.aboutMin': { en: 'about {minutes} min', ar: 'حوالي {minutes} دقيقة' },
  'queue.nobody': { en: 'Nobody is waiting. Walk in and you are next.', ar: 'مفيش حد مستني. تعال وانت اللي بعده.' },
  'queue.takeTicket': { en: 'Take a ticket', ar: 'خد تذكرة' },
  'queue.takeTicketLead': { en: 'We hold your place and show your wait here.', ar: 'بنحفظ مكانك ونعرض انتظارك هنا.' },
  'queue.yourTicket': { en: 'Your ticket', ar: 'تذكرتك' },
  'queue.ticketWait': { en: 'About {minutes} minutes. Watch this page, or listen for your number.', ar: 'حوالي {minutes} دقيقة. راقب الصفحة أو استنى رقمك.' },
  'queue.namePlaceholder': { en: 'Your name', ar: 'اسمك' },
  'queue.anyService': { en: 'Any service', ar: 'أي خدمة' },
  'queue.join': { en: 'Join the queue', ar: 'انضم للطابور' },
  'queue.joining': { en: 'Taking your place...', ar: 'بنحفظ مكانك...' },
  'queue.updated': { en: 'Updated {time} Cairo time.', ar: 'آخر تحديث {time} بتوقيت القاهرة.' },

  'reviews.kicker': { en: 'Word of mouth', ar: 'كلام الناس' },
  'reviews.summary': { en: '{average} out of 5 from {count} reviews, all from customers who sat here.', ar: '{average} من ٥ من {count} تقييم، كلهم من عملاء قعدوا هنا.' },
  'reviews.none': { en: 'No reviews published yet.', ar: 'مفيش تقييمات منشورة لسه.' },
  'reviews.pending': { en: 'Reviews appear here once the shop has approved them.', ar: 'التقييمات بتظهر هنا بعد ما الصالون يوافق عليها.' },
  'reviews.leave': { en: 'Leave a review', ar: 'اكتب تقييم' },
  'reviews.signIn': { en: 'Sign in to write one. We only publish reviews from real customers, after the shop reads them.', ar: 'سجّل الدخول عشان تكتب. بننشر تقييمات العملاء الحقيقيين بس، بعد ما الصالون يقراها.' },
  'reviews.thanks': { en: 'Thanks. The shop reads it before it goes up.', ar: 'شكراً. الصالون بيقراه قبل ما ينشر.' },
  'reviews.placeholder': { en: 'How was the cut?', ar: 'القصّة كانت عاملة إيه؟' },
  'reviews.send': { en: 'Send for review', ar: 'ابعت للتقييم' },
  'reviews.sending': { en: 'Sending...', ar: 'بنبعت...' },
  'reviews.stars': { en: '{n} stars', ar: '{n} نجوم' },

  'play.kicker': { en: 'Waiting room', ar: 'غرفة الانتظار' },
  'play.line1': { en: 'Something to do', ar: 'حاجة تسليك' },
  'play.line2': { en: 'while you wait.', ar: 'وانت مستني.' },
  'play.lead': {
    en: 'Two small games for the chair-side wait, good for kids, fine for adults. No sign-up, nothing to install, scores stay on this device.',
    ar: 'لعبتين صغيرين تسلّوا وقت الانتظار، حلوين للأطفال وكويسين للكبار. مفيش تسجيل ولا تحميل، والنتايج بتفضل على الجهاز ده.',
  },
  'play.parents': {
    en: 'For parents: the games run in the page, need no account, and never ask for a name or a phone number.',
    ar: 'للأهل: الألعاب شغالة جوه الصفحة، مش محتاجة حساب، ومبتطلبش اسم ولا رقم موبايل.',
  },
  'play.realQueue': { en: 'The real queue', ar: 'الطابور الحقيقي' },
  'play.bookNext': { en: 'Book the next slot', ar: 'احجز أقرب ميعاد' },
  'play.closed': { en: 'The shop is closed right now, book the next open day.', ar: 'الصالون مقفول دلوقتي، احجز في أقرب يوم مفتوح.' },
  'play.freeNow': { en: 'A chair is free now. Take it whenever you are ready.', ar: 'في كرسي فاضي دلوقتي. خده وقت ما تحب.' },
  'play.nextChair': { en: 'Next free chair at {time}, about {minutes} minutes from now.', ar: 'أقرب كرسي فاضي الساعة {time}، بعد حوالي {minutes} دقيقة.' },
  'play.aheadOne': { en: '{count} appointment ahead of that slot.', ar: 'قبل الميعاد ده {count} حجز.' },
  'play.aheadMany': { en: '{count} appointments ahead of that slot.', ar: 'قبل الميعاد ده {count} حجوزات.' },
  'play.noneAhead': { en: 'Nobody booked ahead of it.', ar: 'مفيش حد حاجز قبله.' },
  'play.updatedLive': { en: 'Updated from the live calendar.', ar: 'متحدّث من التقويم المباشر.' },
  'play.gameOne': { en: 'Game one', ar: 'اللعبة الأولى' },
  'play.gameTwo': { en: 'Game two', ar: 'اللعبة التانية' },
  'play.bladeStop': { en: 'Blade stop', ar: 'وقّف الموس' },
  'play.styleMatch': { en: 'Style match', ar: 'طابق القصّات' },
  'play.score': { en: 'Score', ar: 'النقاط' },
  'play.streak': { en: 'Streak', ar: 'متتالية' },
  'play.best': { en: 'Best', ar: 'أفضل' },
  'play.moves': { en: 'Moves', ar: 'حركات' },
  'play.shuffle': { en: 'Shuffle', ar: 'خلط' },
  'play.pairs': { en: 'Find the {count} pairs. Fewer moves wins.', ar: 'لاقي ال{count} أزواج. أقل حركات تفوز.' },
  'play.won': { en: 'All six found in {moves} moves.', ar: 'لقيت الستة كلهم في {moves} حركة.' },
  'hero.soundOn': { en: 'Sound on', ar: 'شغّل الصوت' },
  'hero.soundOff': { en: 'Sound off', ar: 'اقفل الصوت' },
  'hero.credit': { en: 'Footage: Coverr. Music: Kevin MacLeod (incompetech.com), CC BY 4.0.', ar: 'الفيديو: Coverr. الموسيقى: Kevin MacLeod (incompetech.com)، رخصة CC BY 4.0.' },
  'auth.forgotLink': { en: 'Forgot your password?', ar: 'نسيت الباسورد؟' },
  'auth.forgotTitle': { en: 'Reset your password', ar: 'استرجع الباسورد' },
  'auth.forgotLead': { en: 'Put the email you signed up with and we will send you a link to set a new password.', ar: 'اكتب الإيميل اللي سجلت بيه وهنبعتلك لينك تعمل بيه باسورد جديد.' },
  'auth.forgotSent': { en: 'If that email has an account, a reset link is on its way. It works once and expires in an hour.', ar: 'لو الإيميل ده عليه حساب، لينك التغيير في السكة. بيشتغل مرة واحدة وبينتهي بعد ساعة.' },
  'auth.sendReset': { en: 'Send the link', ar: 'ابعت اللينك' },
  'auth.sending': { en: 'Sending...', ar: 'بنبعت...' },
  'auth.backToSignIn': { en: 'Back to sign in', ar: 'رجوع لتسجيل الدخول' },
  'auth.resetTitle': { en: 'Set a new password', ar: 'اكتب باسورد جديد' },
  'auth.resetLead': { en: 'Pick a new password. Every device signed in with the old one is signed out.', ar: 'اختار باسورد جديد. كل الأجهزة اللي داخلة بالباسورد القديم هتخرج.' },
  'auth.setPassword': { en: 'Save the new password', ar: 'احفظ الباسورد الجديد' },
  'auth.saving': { en: 'Saving...', ar: 'بنحفظ...' },
  'auth.resetNoToken': { en: 'This link has no reset token in it. Ask for a new one.', ar: 'اللينك ده مفيهوش كود تغيير. اطلب واحد جديد.' },
  'auth.google': { en: 'Continue with Google', ar: 'كمّل بحساب جوجل' },
  'auth.confirmPlaceholder': { en: 'Repeat the password', ar: 'اكتب الباسورد تاني' },
  'auth.passwordsDiffer': { en: 'The two passwords do not match.', ar: 'الباسوردين مش زي بعض.' },
  'sheet.bookService': { en: 'Book this service', ar: 'احجز الخدمة دي' },
  'sheet.useOffer': { en: 'Use this offer', ar: 'استخدم العرض ده' },
  'play.title': { en: 'Something to do while you wait', ar: 'حاجة تسليك وانت مستني' },
  'play.bladeTitle': { en: 'Stop the blade in the band', ar: 'وقّف الموس جوه الشريط' },
  'play.bladeHint': { en: 'Stop the blade inside the gold band. The band narrows and the blade speeds up with every hit. Space or tap.', ar: 'وقّف الموس جوه الشريط الدهبي. الشريط بيضيق والموس بيجري أكتر مع كل ضربة. مسافة أو دوس.' },
  'play.done': { en: 'Done - {score} points. Tap to play again.', ar: 'خلصت - {score} نقطة. دوس تلعب تاني.' },
  'play.tapToStart': { en: 'Tap to start', ar: 'دوس تبدأ' },
  'play.cleanCut': { en: 'Clean cut. Keep the streak.', ar: 'قصّة نضيفة. كمّل المتتالية.' },
  'play.slipped': { en: 'Slipped. One scissors gone.', ar: 'زحلقت. مقص راح.' },
  'play.matchTitle': { en: 'Match the cuts', ar: 'طابق القصّات' },
  'play.hiddenCard': { en: 'Hidden card', ar: 'كارت مقفول' },
  'play.guessCut': { en: 'Guess the cut', ar: 'خمّن القصّة' },
  'play.guessTitle': { en: 'Name this cut', ar: 'إيه اسم القصّة دي' },
  'play.guessHint': { en: 'Real work from the shop. Pick the right name before the next one comes up.', ar: 'شغل حقيقي من المحل. اختار الاسم الصح قبل اللي بعده.' },
  'play.guessWaiting': { en: 'Loading the shop work...', ar: 'بنجهّز شغل المحل...' },
  'play.round': { en: 'Round', ar: 'جولة' },
  'play.toolSequence': { en: 'Repeat the tools', ar: 'كرّر الأدوات' },
  'play.sequenceTitle': { en: 'Watch, then copy', ar: 'بص، وبعدين قلّد' },
  'play.level': { en: 'Level', ar: 'مستوى' },
  'play.length': { en: 'Length', ar: 'طول' },
  'play.sequenceHint': { en: 'The tools light up one after another. Tap them back in the same order. One more is added each level.', ar: 'الأدوات بتنوّر واحدة ورا التانية. دوس عليها بنفس الترتيب. كل مستوى بيزيد أداة.' },
  'play.watch': { en: 'Watch...', ar: 'بص...' },
  'play.yourTurn': { en: 'Your turn', ar: 'دورك' },
  'play.sequenceOver': { en: 'Missed it at level {level}. Tap replay for a new run.', ar: 'غلطت في المستوى {level}. دوس تاني لجولة جديدة.' },
  'play.replay': { en: 'Replay', ar: 'من الأول' },
  'play.rotating': { en: 'Two games each visit, drawn from four. Swap any time.', ar: 'لعبتين كل زيارة، من أصل أربعة. بدّل وقت ما تحب.' },
  'play.otherTwo': { en: 'Deal two others', ar: 'هات لعبتين تانيين' },
  'play.swap': { en: 'Swap', ar: 'بدّل' },
};

type Ctx = {
  lang: Lang;
  dir: 'ltr' | 'rtl';
  setLang: (lang: Lang) => void;
  toggle: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  pick: <T>(en: T, ar: T) => T;
  locale: string;
  errorText: (error: unknown) => string;
};

const LangContext = createContext<Ctx | null>(null);
const STORAGE_KEY = 'fb.lang';

const readStored = (): Lang | null => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    // Storage can be blocked; the browser language is still a fine default.
  }
  return null;
};

const browserDefault = (): Lang => (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ar') ? 'ar' : 'en');

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readStored() ?? browserDefault());

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('lang-ar', lang === 'ar');
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // A blocked storage just means the choice lasts for this visit.
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const toggle = useCallback(() => setLangState((current) => (current === 'ar' ? 'en' : 'ar')), []);

  const value = useMemo<Ctx>(() => {
    const t = (key: string, vars?: Record<string, string | number>) => {
      const entry = dict[key];
      let text = entry ? entry[lang] : key;
      if (vars) {
        for (const [name, replacement] of Object.entries(vars)) {
          const raw = String(replacement);
          // Counts, minutes and prices read as Arabic numerals in Arabic, but codes and names keep their letters.
          const value = lang === 'ar' && /^\d+(\.\d+)?$/.test(raw) ? toArabicDigits(raw) : raw;
          text = text.replaceAll(`{${name}}`, value);
        }
      }
      return text;
    };
    // Server messages come back in English; the common codes have a line in each language.
    const errorText = (error: unknown) => {
      const code = (error as { apiError?: { code?: string } } | null)?.apiError?.code;
      const said = code ? dict[`err.${code}`]?.[lang] : undefined;
      return said ?? (error as Error | null)?.message ?? '';
    };
    return {
      lang,
      dir: lang === 'ar' ? 'rtl' : 'ltr',
      errorText,
      setLang,
      toggle,
      t,
      pick: <T,>(en: T, ar: T) => (lang === 'ar' ? ar : en),
      locale: lang === 'ar' ? 'ar-EG' : 'en-GB',
    };
  }, [lang, setLang, toggle]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside LangProvider');
  return ctx;
}
