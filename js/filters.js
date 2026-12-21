/**
 * LUMINA GALLERY — Filtering, Sorting & Optical Look Engine
 * Handles category filtering, search queries, sort orders,
 * and CSS darkroom look presets + custom fine-tuning.
 */

export const OPTICAL_LOOKS = [
  {
    id: 'original',
    label: 'Original',
    swatch: 'linear-gradient(135deg, #e0b56c, #6894b8)',
    filter: 'none',
    sliders: { brightness: 100, contrast: 100, saturate: 100, sepia: 0 }
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    swatch: 'linear-gradient(135deg, #f0f0f0, #191919)',
    filter: 'grayscale(100%) contrast(122%) brightness(98%)',
    sliders: { brightness: 98, contrast: 122, saturate: 0, sepia: 0 }
  },
  {
    id: 'kodak',
    label: 'Kodak Warm',
    swatch: 'linear-gradient(135deg, #f2b063, #8f4725)',
    filter: 'sepia(24%) saturate(124%) contrast(106%) brightness(102%)',
    sliders: { brightness: 102, contrast: 106, saturate: 124, sepia: 24 }
  },
  {
    id: 'cine',
    label: 'Cine Teal',
    swatch: 'linear-gradient(135deg, #56b6c2, #d19a66)',
    filter: 'contrast(112%) saturate(110%) hue-rotate(-8deg) brightness(97%)',
    sliders: { brightness: 97, contrast: 112, saturate: 110, sepia: 0 }
  },
  {
    id: 'silver',
    label: 'Silver Halide',
    swatch: 'linear-gradient(135deg, #d8dde6, #4b5263)',
    filter: 'grayscale(82%) contrast(116%) sepia(10%) brightness(103%)',
    sliders: { brightness: 103, contrast: 116, saturate: 18, sepia: 10 }
  },
  {
    id: 'vivid',
    label: 'Vivid Chrome',
    swatch: 'linear-gradient(135deg, #ff7eb3, #43d9ad)',
    filter: 'saturate(138%) contrast(110%) brightness(102%)',
    sliders: { brightness: 102, contrast: 110, saturate: 138, sepia: 0 }
  }
];

/**
 * Filter and sort artworks based on active UI state.
 * @param {Array<Object>} artworks
 * @param {Object} criteria
 * @returns {Array<Object>}
 */
export function filterAndSortArtworks(artworks, { category, query, sort, favorites }) {
  const normalizedQuery = query.trim().toLowerCase();

  const filtered = artworks.filter((item) => {
    if (category === 'favorites') {
      if (!favorites.has(item.id)) return false;
    } else if (category !== 'all' && item.category !== category) {
      return false;
    }

    if (!normalizedQuery) return true;

    const haystack = [
      item.title,
      item.artist,
      item.categoryLabel,
      item.location,
      item.camera,
      item.description,
      ...(item.tags || [])
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  const sorted = [...filtered];

  switch (sort) {
    case 'newest':
      sorted.sort((a, b) => b.year - a.year || a.order - b.order);
      break;
    case 'oldest':
      sorted.sort((a, b) => a.year - b.year || a.order - b.order);
      break;
    case 'title':
      sorted.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case 'curated':
    default:
      sorted.sort((a, b) => a.order - b.order);
      break;
  }

  return sorted;
}

/**
 * Count artworks per category plus total and favorites.
 * @param {Array<Object>} artworks
 * @param {Set<string>} favorites
 * @returns {Record<string, number>}
 */
export function computeCategoryCounts(artworks, favorites) {
  const counts = {
    all: artworks.length,
    favorites: 0
  };

  for (const item of artworks) {
    counts[item.category] = (counts[item.category] || 0) + 1;
    if (favorites.has(item.id)) {
      counts.favorites += 1;
    }
  }

  return counts;
}

/**
 * Build a CSS filter string from look preset + fine-tuned darkroom sliders.
 * @param {string} lookId
 * @param {{brightness: number, contrast: number, saturate: number, sepia: number}|null} customSliders
 * @returns {string}
 */
export function buildOpticalFilterCss(lookId, customSliders) {
  if (customSliders) {
    const { brightness, contrast, saturate, sepia } = customSliders;
    const isNeutral =
      brightness === 100 && contrast === 100 && saturate === 100 && sepia === 0;
    if (isNeutral && lookId === 'original') return 'none';
    const huePart = lookId === 'cine' ? ' hue-rotate(-8deg)' : '';
    return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%)${huePart}`;
  }

  const preset = OPTICAL_LOOKS.find((look) => look.id === lookId);
  return preset ? preset.filter : 'none';
}
