import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler, validate } from '../lib/validate.js';
import { badRequest, notFound } from '../lib/errors.js';

// Photos the shop uploads in the admin dashboard. The file travels as a data URL
// inside JSON, is stored in the database, and is served back from our own domain
// so a photo added in admin never depends on an outside host.
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 4 * 1024 * 1024;

const uploadSchema = z.object({
  filename: z.string().trim().min(1).max(120),
  dataUrl: z.string().min(32).max(6 * 1024 * 1024),
});

export const mediaRouter = Router();

mediaRouter.post(
  '/upload',
  requireAuth,
  requireRole('ADMIN', 'STAFF'),
  validate(uploadSchema),
  asyncHandler(async (req, res) => {
    const { filename, dataUrl } = req.body as z.infer<typeof uploadSchema>;
    const match = dataUrl.match(/^data:([a-z0-9/+.-]+);base64,(.+)$/i);
    if (!match) throw badRequest('That file is not an image we can read');
    const mimeType = match[1].toLowerCase();
    if (!ALLOWED.includes(mimeType)) throw badRequest('Use a JPEG, PNG or WebP image');
    const bytes = Buffer.from(match[2], 'base64');
    if (bytes.byteLength === 0) throw badRequest('That image is empty');
    if (bytes.byteLength > MAX_BYTES) throw badRequest('Keep the photo under 4 MB');
    const asset = await prisma.mediaAsset.create({
      data: { filename: filename.slice(0, 120), mimeType, byteSize: bytes.byteLength, data: bytes },
    });
    res.status(201).json({ media: { id: asset.id, url: `/api/media/${asset.id}`, byteSize: asset.byteSize, mimeType } });
  }),
);

mediaRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw notFound('Image not found');
    const asset = await prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw notFound('Image not found');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(asset.data));
  }),
);
