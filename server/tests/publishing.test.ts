import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/db.js';
import { app, resetDb, seedBasics } from './helpers.js';

// What the shop adds in the dashboard has to reach the public site: a photo it
// uploads, a service and a gallery entry it creates.

async function makeAdmin() {
  const email = `admin-pub-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
  await request(app).post('/api/auth/register').send({ name: 'Shop Admin', email, password: 'Password123!', phone: '+201000000011' });
  await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  const login = await request(app).post('/api/auth/login').send({ email, password: 'Password123!' });
  expect(login.status).toBe(200);
  return login.body.accessToken as string;
}

// A 1x1 PNG, small enough to keep the test quick but a real image file.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('admin publishes to the customer site', () => {
  let adminToken: string;

  beforeEach(async () => {
    await resetDb();
    await seedBasics();
    adminToken = await makeAdmin();
  });

  it('stores an uploaded photo and serves it back from the shop domain', async () => {
    const upload = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filename: 'new-cut.png', dataUrl: `data:image/png;base64,${PNG}` });
    expect(upload.status).toBe(201);
    const url = upload.body.media.url as string;
    expect(url).toMatch(/^\/api\/media\/[0-9a-f-]{36}$/);

    const served = await request(app).get(url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toContain('image/png');
    expect(served.body.length).toBeGreaterThan(0);
  });

  it('refuses an upload from a customer and refuses a file that is not an image', async () => {
    const customer = await request(app).post('/api/auth/register').send({ name: 'Not Admin', email: `c-${Date.now()}@example.com`, password: 'Password123!' });
    const denied = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${customer.body.accessToken}`)
      .send({ filename: 'x.png', dataUrl: `data:image/png;base64,${PNG}` });
    expect(denied.status).toBe(403);

    const wrongType = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filename: 'notes.txt', dataUrl: 'data:text/plain;base64,aGVsbG8gd29ybGQ=' });
    expect(wrongType.status).toBe(400);
  });

  it('shows a service created in admin, with its photo, on the public catalogue', async () => {
    const upload = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filename: 'beard-trim.png', dataUrl: `data:image/png;base64,${PNG}` });
    const imageUrl = upload.body.media.url as string;

    const created = await request(app)
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slug: 'test-beard-line',
        nameEn: 'Beard line up',
        nameAr: 'تحديد الدقن',
        descriptionEn: 'A clean line along the cheek.',
        descriptionAr: 'خط نظيف على الخد.',
        durationMinutes: 20,
        price: 90,
        category: 'BEARD',
        imageUrl,
      });
    expect(created.status).toBe(201);

    const publicList = await request(app).get('/api/services');
    expect(publicList.status).toBe(200);
    const listed = publicList.body.services.find((s: { slug: string }) => s.slug === 'test-beard-line');
    expect(listed).toBeTruthy();
    expect(listed.nameAr).toBe('تحديد الدقن');
    expect(listed.imageUrl).toBe(imageUrl);
    expect(Number(listed.price)).toBe(90);

    const publicOne = await request(app).get('/api/services/test-beard-line');
    expect(publicOne.status).toBe(200);
    expect(publicOne.body.service.imageUrl).toBe(imageUrl);
  });

  it('shows a gallery photo created in admin on the public gallery', async () => {
    const upload = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ filename: 'fresh-fade.png', dataUrl: `data:image/png;base64,${PNG}` });
    const imageUrl = upload.body.media.url as string;

    const created = await request(app)
      .post('/api/admin/gallery')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Fresh fade', titleAr: 'فيد جديد', imageUrl, sortOrder: 99, isPublished: true });
    expect(created.status).toBe(201);

    const publicGallery = await request(app).get('/api/gallery');
    expect(publicGallery.status).toBe(200);
    const item = publicGallery.body.items.find((i: { title: string }) => i.title === 'Fresh fade');
    expect(item).toBeTruthy();
    expect(item.imageUrl).toBe(imageUrl);
    expect(item.titleAr).toBe('فيد جديد');
  });
});
