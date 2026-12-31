export type FloorCategory = 'hardwood' | 'laminate' | 'vinyl' | 'tile' | 'carpet' | 'concrete';

export type FloorPattern =
  | 'oak'
  | 'walnut'
  | 'laminate'
  | 'herringbone'
  | 'lvp'
  | 'sheet'
  | 'tile-wood'
  | 'tile-stone'
  | 'carpet'
  | 'carpet-tile'
  | 'concrete';

export type SaleUnit = 'case' | 'linear ft' | 'sq ft' | 'bag';

export interface FlooringProduct {
  id: string;
  category: FloorCategory;
  brand: string;
  name: string;
  shortName: string;
  description: string;
  dimensions: string;
  thickness: string;
  /** Square feet covered by one purchase unit. */
  coverageSqft: number;
  coverageLabel: string;
  saleUnit: SaleUnit;
  /** Estimated price for one purchase unit. */
  price: number;
  /** Home Depot search link for this product line. */
  link: string;
  pattern: FloorPattern;
  palette: [string, string, string, string];
  recommendedWaste: number;
  badge?: string;
  note?: string;
}

export interface FloorCategoryMeta {
  id: FloorCategory | 'all';
  label: string;
  blurb: string;
}

export const FLOOR_CATEGORIES: FloorCategoryMeta[] = [
  { id: 'all', label: 'All floors', blurb: 'Every finish in the catalog' },
  { id: 'hardwood', label: 'Hardwood', blurb: 'Solid and engineered planks' },
  { id: 'laminate', label: 'Laminate', blurb: 'Click-lock wood looks' },
  { id: 'vinyl', label: 'Vinyl & linoleum', blurb: 'Waterproof LVP and sheet goods' },
  { id: 'tile', label: 'Tile', blurb: 'Porcelain and ceramic' },
  { id: 'carpet', label: 'Carpet', blurb: 'Roll goods and carpet tile' },
  { id: 'concrete', label: 'Concrete', blurb: 'Overlay and slab mixes' },
];

export function homeDepotSearchLink(query: string): string {
  return `https://www.homedepot.com/s/${encodeURIComponent(query)}`;
}

export const FLOORING_PRODUCTS: FlooringProduct[] = [
  {
    id: 'hardwood-oak-natural',
    category: 'hardwood',
    brand: 'Home Legend',
    name: 'Oak Natural Solid Hardwood Flooring',
    shortName: 'Oak Natural hardwood',
    description:
      'A warm, light oak that works in living rooms, dining rooms and bedrooms. Solid 3/4 in. planks can be sanded and refinished later.',
    dimensions: '3/4 in. thick × 5 in. wide · random lengths',
    thickness: '3/4 in.',
    coverageSqft: 23.5,
    coverageLabel: '23.5 sq ft per case',
    saleUnit: 'case',
    price: 119,
    link: homeDepotSearchLink('Home Legend Oak Natural 3/4 in. x 5 in. Solid Hardwood Flooring 23.5 sq ft case'),
    pattern: 'oak',
    palette: ['#c99a62', '#b78750', '#ddb987', '#a17440'],
    recommendedWaste: 10,
    badge: 'Most recommended',
  },
  {
    id: 'hardwood-walnut-engineered',
    category: 'hardwood',
    brand: 'Bruce',
    name: 'Natural Reflections Walnut Engineered Hardwood',
    shortName: 'Walnut engineered hardwood',
    description:
      'A deeper brown engineered plank with a smooth finish. Good for main rooms and hallways where a richer tone is wanted.',
    dimensions: '3/8 in. thick × 5 in. wide · varying lengths',
    thickness: '3/8 in.',
    coverageSqft: 25.92,
    coverageLabel: '25.92 sq ft per case',
    saleUnit: 'case',
    price: 112,
    link: homeDepotSearchLink('Bruce Natural Reflections engineered hardwood 5 in. 25.92 sq ft case'),
    pattern: 'walnut',
    palette: ['#805b41', '#6d4b34', '#9c7658', '#5d402d'],
    recommendedWaste: 10,
  },
  {
    id: 'laminate-gray-oak',
    category: 'laminate',
    brand: 'Home Decorators Collection',
    name: 'Gray Oak Click-Lock Laminate Flooring',
    shortName: 'Gray Oak laminate',
    description:
      'A cool gray-brown laminate that hides dust and footprints. The click-lock edge is a practical choice for busy family rooms.',
    dimensions: '12 mm thick × 7.5 in. wide × 50.75 in. long',
    thickness: '12 mm',
    coverageSqft: 22.84,
    coverageLabel: '22.84 sq ft per case',
    saleUnit: 'case',
    price: 64,
    link: homeDepotSearchLink('Home Decorators Collection Gray Oak 12 mm 7.5 in. laminate flooring 22.84 sq ft case'),
    pattern: 'laminate',
    palette: ['#a49a8c', '#8f8578', '#b9b0a3', '#7c7368'],
    recommendedWaste: 8,
    badge: 'Best value',
  },
  {
    id: 'laminate-honey-oak',
    category: 'laminate',
    brand: 'Mohawk',
    name: 'RevWood Honey Oak Waterproof Laminate',
    shortName: 'Honey Oak laminate',
    description:
      'A golden oak laminate with a water-resistant core. A budget-friendly look for rentals, hallways and family rooms.',
    dimensions: '9.5 in. wide × 54.3 in. long · 12 mm thick',
    thickness: '12 mm',
    coverageSqft: 26.2,
    coverageLabel: '26.2 sq ft per case',
    saleUnit: 'case',
    price: 91,
    link: homeDepotSearchLink('Mohawk RevWood Honey Oak waterproof laminate flooring case'),
    pattern: 'laminate',
    palette: ['#c5965d', '#b2834c', '#d7ae7a', '#9b6e3e'],
    recommendedWaste: 8,
  },
  {
    id: 'vinyl-sterling-oak',
    category: 'vinyl',
    brand: 'LifeProof',
    name: 'Sterling Oak Luxury Vinyl Plank',
    shortName: 'Sterling Oak LVP',
    description:
      'A waterproof rigid-core plank with a soft gray-brown oak look. Good for kitchens, baths, laundry rooms and basements.',
    dimensions: '8.7 in. wide × 52.8 in. long · 7 mm thick',
    thickness: '7 mm',
    coverageSqft: 30.5,
    coverageLabel: '30.5 sq ft per case',
    saleUnit: 'case',
    price: 113,
    link: homeDepotSearchLink('LifeProof Sterling Oak 8.7 in. x 52.8 in. Luxury Vinyl Plank Flooring 30.5 sq ft case'),
    pattern: 'lvp',
    palette: ['#b9ad9c', '#a79a88', '#cec3b4', '#958877'],
    recommendedWaste: 8,
    badge: 'Most popular',
  },
  {
    id: 'vinyl-limestone-tile',
    category: 'vinyl',
    brand: 'LifeProof',
    name: 'Limestone Groutable Luxury Vinyl Tile',
    shortName: 'Limestone vinyl tile',
    description:
      'A stone-look vinyl tile with grout lines. A quiet, warm choice for basements and utility rooms.',
    dimensions: '12 in. × 24 in. · 6 mm thick',
    thickness: '6 mm',
    coverageSqft: 24,
    coverageLabel: '24 sq ft per case',
    saleUnit: 'case',
    price: 72,
    link: homeDepotSearchLink('LifeProof limestone 12 in. x 24 in. groutable luxury vinyl tile case'),
    pattern: 'tile-stone',
    palette: ['#b7b3a8', '#a39e92', '#c9c5ba', '#8d887c'],
    recommendedWaste: 10,
  },
  {
    id: 'vinyl-sheet-permastone',
    category: 'vinyl',
    brand: 'Tarkett',
    name: 'Permastone Sheet Vinyl (12 ft. roll)',
    shortName: 'Permastone sheet vinyl',
    description:
      'A single-sheet vinyl floor with a stone-look print. Fewer seams than tile and easy to clean. Rooms wider than 12 ft. need a seam plan.',
    dimensions: '12 ft. wide roll · cut to length',
    thickness: '0.08 in.',
    coverageSqft: 12,
    coverageLabel: '12 sq ft per linear ft (12 ft. roll)',
    saleUnit: 'linear ft',
    price: 29.9,
    link: homeDepotSearchLink('Tarkett Permastone 12 ft. sheet vinyl flooring cut to length'),
    pattern: 'sheet',
    palette: ['#d8cfbf', '#c8bda9', '#e7dfd2', '#b8ab96'],
    recommendedWaste: 10,
    note: 'Sheet goods are estimated by roll width. Confirm seams and cut direction before ordering.',
  },
  {
    id: 'tile-wood-look',
    category: 'tile',
    brand: 'Marazzi',
    name: 'Montagna Wood Vintage Chic Porcelain Tile',
    shortName: 'Wood-look porcelain',
    description:
      'A wood-grain porcelain plank that handles water, pets and heavy traffic. A strong pick for kitchens, halls and mudrooms.',
    dimensions: '6 in. × 24 in. · 3/8 in. thick',
    thickness: '3/8 in.',
    coverageSqft: 15.36,
    coverageLabel: '15.36 sq ft per case',
    saleUnit: 'case',
    price: 51,
    link: homeDepotSearchLink('Marazzi Montagna Wood Vintage Chic 6 in. x 24 in. porcelain tile 15.36 sq ft case'),
    pattern: 'tile-wood',
    palette: ['#a78662', '#92734f', '#bea07d', '#7e6243'],
    recommendedWaste: 12,
    badge: 'Most recommended',
  },
  {
    id: 'tile-castle-gray',
    category: 'tile',
    brand: 'TrafficMaster',
    name: 'Castle Gray Glazed Porcelain Floor Tile',
    shortName: 'Castle Gray porcelain',
    description:
      'A large-format stone-look tile for bathrooms, entries and laundry rooms. Use a grout color that matches the tile for a calm look.',
    dimensions: '12 in. × 24 in. · 3/8 in. thick',
    thickness: '3/8 in.',
    coverageSqft: 16,
    coverageLabel: '16 sq ft per case',
    saleUnit: 'case',
    price: 35,
    link: homeDepotSearchLink('TrafficMaster Castle Gray 12 in. x 24 in. glazed porcelain floor tile case'),
    pattern: 'tile-stone',
    palette: ['#a8a7a1', '#96958f', '#bdbcb6', '#82817b'],
    recommendedWaste: 12,
  },
  {
    id: 'carpet-soft-taupe',
    category: 'carpet',
    brand: 'STAINMASTER',
    name: 'Essentials Soft Charm Textured Carpet',
    shortName: 'Soft Charm carpet',
    description:
      'A soft, low-pattern carpet sold cut to length. Good for bedrooms, closets and family rooms. Stain-resistant fibers suit busy homes.',
    dimensions: '12 ft. roll width · cut to length',
    thickness: 'Plush textured pile',
    coverageSqft: 1,
    coverageLabel: 'Priced and cut per sq ft',
    saleUnit: 'sq ft',
    price: 2.79,
    link: homeDepotSearchLink('STAINMASTER Essentials Soft Charm textured carpet per sq ft'),
    pattern: 'carpet',
    palette: ['#b8ab9c', '#a89a8b', '#c9bdaf', '#978a7c'],
    recommendedWaste: 12,
    badge: 'Most recommended',
    note: 'Carpet is estimated by area. The installer will confirm roll width, seams and stretch direction.',
  },
  {
    id: 'carpet-plush-cream',
    category: 'carpet',
    brand: 'Mohawk',
    name: 'SmartStrand Silk Plush Carpet',
    shortName: 'SmartStrand plush',
    description:
      'A denser, softer carpet with a light cream tone. A comfortable upgrade for primary bedrooms and stairs.',
    dimensions: '12 ft. roll width · cut to length',
    thickness: 'Deep plush pile',
    coverageSqft: 1,
    coverageLabel: 'Priced and cut per sq ft',
    saleUnit: 'sq ft',
    price: 4.29,
    link: homeDepotSearchLink('Mohawk SmartStrand Silk plush carpet per sq ft'),
    pattern: 'carpet',
    palette: ['#d8cdbc', '#c9bdab', '#e6dccd', '#b9ad9b'],
    recommendedWaste: 12,
  },
  {
    id: 'carpet-tile-greige',
    category: 'carpet',
    brand: 'Home Decorators Collection',
    name: 'Skyline Greige Peel-and-Stick Carpet Tile',
    shortName: 'Skyline carpet tile',
    description:
      'A DIY-friendly carpet tile for basements, playrooms and home offices. Replace one tile instead of the whole room after a spill.',
    dimensions: '24 in. × 24 in. tiles · 19 tiles per case',
    thickness: 'Peel-and-stick backing',
    coverageSqft: 16.15,
    coverageLabel: '16.15 sq ft per case',
    saleUnit: 'case',
    price: 24,
    link: homeDepotSearchLink('Home Decorators Collection Skyline greige 24 in. x 24 in. carpet tile 16.15 sq ft case'),
    pattern: 'carpet-tile',
    palette: ['#a79e92', '#958c80', '#bbb2a6', '#81796e'],
    recommendedWaste: 10,
  },
  {
    id: 'concrete-overlay',
    category: 'concrete',
    brand: 'Deco-Crete',
    name: 'Concrete Overlay Finishing Mix (40 lb. bag)',
    shortName: 'Concrete overlay',
    description:
      'A trowel-on cement overlay for giving an existing slab a fresh, smooth finish. Decorative stains and sealers are sold separately.',
    dimensions: '40 lb. bag · covers about 40 sq ft at 1/8 in.',
    thickness: '1/8 in. finish coat',
    coverageSqft: 40,
    coverageLabel: '≈40 sq ft per 40 lb. bag at 1/8 in.',
    saleUnit: 'bag',
    price: 35,
    link: homeDepotSearchLink('Deco-Crete 40 lb. concrete overlay finishing mix'),
    pattern: 'concrete',
    palette: ['#b8b6b0', '#a5a39d', '#cbc9c3', '#918f89'],
    recommendedWaste: 10,
    note: 'Finish overlay only. A structural slab, repair or pour is a separate contractor item.',
  },
  {
    id: 'concrete-slab-mix',
    category: 'concrete',
    brand: 'Quikrete',
    name: 'High Strength Concrete Mix (80 lb. bag)',
    shortName: 'Concrete slab mix',
    description:
      'Bagged concrete for a new floor slab. The calculation below assumes a 4 in. thick slab. Add rebar, forms and labor separately.',
    dimensions: '80 lb. bag · yields about 0.6 cu ft',
    thickness: '4 in. slab assumed',
    coverageSqft: 1.8,
    coverageLabel: '≈1.8 sq ft per bag at 4 in. thick',
    saleUnit: 'bag',
    price: 8,
    link: homeDepotSearchLink('Quikrete High Strength Concrete Mix 80 lb. bag'),
    pattern: 'concrete',
    palette: ['#b5b3ad', '#a3a19b', '#c8c6c0', '#8f8d87'],
    recommendedWaste: 10,
    note: 'For a new 4 in. slab. Most projects at this scale are poured and finished by a concrete contractor.',
  },
];

export const DEFAULT_FLOORING_ID = 'hardwood-oak-natural';

export function getFlooringProduct(id: string | undefined): FlooringProduct {
  return FLOORING_PRODUCTS.find((p) => p.id === id) ?? FLOORING_PRODUCTS[0];
}

export function flooringCategoryLabel(category: FloorCategory): string {
  return FLOOR_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

/** Short texture hint used by the 3D scene and the 2D patterns. */
export function floorTextureKey(product: FlooringProduct): string {
  return product.pattern;
}

export function takeoffFor(
  areaSqft: number,
  wastePct: number,
  product: FlooringProduct,
): {
  areaSqft: number;
  wasteSqft: number;
  requiredSqft: number;
  quantity: number;
  purchasedSqft: number;
  leftoverSqft: number;
  cost: number;
} {
  const wasteSqft = areaSqft * (wastePct / 100);
  const requiredSqft = areaSqft + wasteSqft;
  const rawQuantity = product.coverageSqft > 0 ? requiredSqft / product.coverageSqft : 0;
  const quantity = Math.max(0, Math.ceil(rawQuantity - 1e-9));
  const purchasedSqft = quantity * product.coverageSqft;
  return {
    areaSqft,
    wasteSqft,
    requiredSqft,
    quantity,
    purchasedSqft,
    leftoverSqft: purchasedSqft - requiredSqft,
    cost: quantity * product.price,
  };
}

export function quantityUnitLabel(product: FlooringProduct, quantity: number): string {
  switch (product.saleUnit) {
    case 'case':
      return quantity === 1 ? 'case' : 'cases';
    case 'bag':
      return quantity === 1 ? 'bag' : 'bags';
    case 'linear ft':
      return 'linear ft';
    case 'sq ft':
      return 'sq ft';
  }
}
