// Every photo the site shows ships with the build in web/public/img and is
// served from our own domain. Nothing is hotlinked, so no outside host can be
// slow, blocked or throttled on a customer's connection.

const known = new Set(['crop', 'fade', 'classic', 'beard', 'buzz', 'curly']);

// Rows seeded before the photos moved into the repo still carry the Unsplash
// URL they were created with. Map those back onto our own copy.
const unsplashId: Record<string, string> = {
  'photo-1503951914875-452162b0f3f1': 'crop',
  'photo-1599351431202-1e0f0137899a': 'fade',
  'photo-1521490683712-35a1cb235d1c': 'classic',
  'photo-1622286342621-4bd786c2447c': 'beard',
  'photo-1621605815971-fbc98d665033': 'buzz',
  'photo-1622287162716-f311baa1a2b8': 'curly',
};

export type PhotoSize = 'full' | 'small';

export const photo = (tag: string | null, size: PhotoSize = 'full') =>
  `/img/${tag && known.has(tag) ? tag : 'crop'}${size === 'small' ? '-sm' : ''}.jpg`;

// Gallery rows were seeded with a /gallery/<name>.jpg path. Those files ship in
// the repo too, and this keeps the name-to-photo link explicit if one is renamed.
const galleryFile: Record<string, string> = {
  'crop.jpg': 'crop',
  'fade.jpg': 'fade',
  'side-part.jpg': 'classic',
  'beard.jpg': 'beard',
  'buzz.jpg': 'buzz',
  'curly.jpg': 'curly',
};

const resolve = (imageUrl: string | null, styleTag: string | null, size: PhotoSize) => {
  if (!imageUrl) return photo(styleTag, size);
  const galleryName = imageUrl.match(/^\/gallery\/([^/?#]+)$/)?.[1];
  if (galleryName) return photo(galleryFile[galleryName] ?? styleTag, size);
  // Any other path of ours, or one the shop uploaded itself, is used as given.
  if (!/^https?:\/\//i.test(imageUrl)) return imageUrl;
  const id = imageUrl.match(/photo-[0-9a-f]+-[0-9a-f]+/i)?.[0];
  const tag = id ? unsplashId[id] : undefined;
  return tag ? photo(tag, size) : imageUrl;
};

export const resolvePhoto = (imageUrl: string | null, styleTag: string | null, size: PhotoSize = 'full') =>
  resolve(imageUrl, styleTag, size);

// Each service has a photo of its own that shows what the service actually is.
// A service with no honest photo gets none rather than borrowing another one.
const serviceFile: Record<string, string> = {
  'signature-cut': 'signature-cut',
  'skin-fade': 'skin-fade',
  'beard-sculpt': 'beard-sculpt',
  'hot-towel-shave': 'hot-towel-shave',
  'cut-and-beard': 'cut-and-beard',
  'kids-cut': 'kids-cut',
};

export const servicePhoto = (
  imageUrl: string | null,
  slug: string,
  size: PhotoSize = 'full',
): string | null => {
  if (imageUrl) return resolve(imageUrl, null, size);
  const file = serviceFile[slug];
  return file ? `/img/services/${file}${size === 'small' ? '-sm' : ''}.jpg` : null;
};

export const offerPhoto = (code: string, size: PhotoSize = 'full') =>
  photo(code === 'MIDWEEK50' ? 'fade' : 'beard', size);
