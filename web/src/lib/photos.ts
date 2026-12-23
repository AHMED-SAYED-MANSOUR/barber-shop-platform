const map: Record<string, string> = {
  crop: 'photo-1503951914875-452162b0f3f1',
  fade: 'photo-1599351431202-1e0f0137899a',
  classic: 'photo-1521490683712-35a1cb235d1c',
  beard: 'photo-1622286342621-4bd786c2447c',
  buzz: 'photo-1621605815971-fbc98d665033',
  curly: 'photo-1622287162716-f311baa1a2b8',
};

export const photo = (tag: string | null) =>
  'https://images.unsplash.com/' + (map[tag ?? ''] ?? map.crop) + '?auto=format&fit=crop&q=70&w=900&h=1100';

// A stored imageUrl wins when it points at a real remote file; otherwise fall back
// to the style-tagged photo so a missing local asset never shows a broken image.
export const resolvePhoto = (imageUrl: string | null, styleTag: string | null) =>
  imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : photo(styleTag);

const categoryTag: Record<string, string> = {
  HAIR: 'crop',
  BEARD: 'beard',
  SHAVE: 'classic',
  COMBO: 'fade',
  COLOUR: 'curly',
  KIDS: 'buzz',
};

export const servicePhoto = (imageUrl: string | null, category: string) =>
  imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : photo(categoryTag[category] ?? 'crop');

export const offerPhoto = (code: string) => photo(code === 'MIDWEEK50' ? 'fade' : 'beard');
