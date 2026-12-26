export const STUDIO_IMAGES = [
  { id: 'monstera', label: 'Monstera', src: '/images/monstera.jpg' },
  { id: 'snake', label: 'Snake Plant', src: '/images/snake-plant.jpg' },
  { id: 'jasmine', label: 'Jasmine', src: '/images/arabian-jasmine.jpg' },
  { id: 'vermicompost', label: 'Vermicompost', src: '/images/vermicompost.jpg' },
  { id: 'seaweed', label: 'Liquid Food', src: '/images/seaweed-plant-food.jpg' },
  { id: 'neemmix', label: 'Neem & Soil', src: '/images/neem-coco-mix.jpg' },
]

export const PLANT_CATEGORIES = [
  'Indoor Plants',
  'Flowering Plants',
  'Fruit Saplings',
  'Vegetable Seedlings',
  'Herbs & Medicinal Plants',
  'Ornamental Plants',
  'Tree Saplings',
]
export const FERTILIZER_CATEGORIES = [
  'Organic Fertilizers',
  'Liquid Plant Foods',
  'Soil & Boosters',
  'Mineral Fertilizers',
  'Compost & Potting Mix',
]
export const DEPARTMENTS = [
  {
    name: 'Seeds',
    bn: 'বীজ',
    items: ['Vegetable Seeds', 'Flower Seeds', 'Fruit Seeds', 'Herb Seeds', 'Seed Starting Kits'],
  },
  { name: 'Plants & saplings', bn: 'গাছ ও চারা', items: PLANT_CATEGORIES },
  { name: 'Soil & fertilizers', bn: 'মাটি ও সার', items: FERTILIZER_CATEGORIES },
  {
    name: 'Plant protection',
    bn: 'গাছের ওষুধ ও সুরক্ষা',
    items: ['Plant Treatments', 'Pest Control', 'Disease Control', 'Traps & Nets'],
  },
  {
    name: 'Tools & pots',
    bn: 'সরঞ্জাম ও টব',
    items: ['Tools', 'Sprayers', 'Protective Gear', 'Pots', 'Grow Bags', 'Seedling Trays'],
  },
  {
    name: 'Roof garden supplies',
    bn: 'ছাদবাগানের উপকরণ',
    items: [
      'Raised Beds',
      'Plant Stands',
      'Trellises',
      'Shade Structures',
      'Irrigation',
      'Drainage',
      'Roof Protection',
      'Garden Decor',
    ],
  },
]
export const ALL_CATEGORIES = ['All', ...DEPARTMENTS.flatMap((d) => d.items)]
export const SERVICE_MENU = [
  ['Garden consultation', 'বাগান বিষয়ক পরামর্শ'],
  ['Roof survey and layout', 'ছাদ পরিদর্শন ও নকশা'],
  ['Roof garden installation', 'ছাদবাগান স্থাপন'],
  ['Raised beds and planters', 'বেড ও টব স্থাপন'],
  ['Irrigation and drainage', 'সেচ ও পানি নিষ্কাশন'],
  ['Shade and trellis installation', 'ছাউনি ও মাচা তৈরি'],
  ['Balcony and vertical garden', 'বারান্দা ও উল্লম্ব বাগান'],
  ['Plant health consultation', 'গাছের রোগ নিয়ে পরামর্শ'],
  ['Roof garden maintenance', 'ছাদবাগান পরিচর্যা'],
  ['Pruning and repotting', 'ডাল ছাঁটাই ও টব পরিবর্তন'],
  ['Other garden work', 'অন্যান্য বাগানের কাজ'],
] as const

export const COMBO_BUNDLES = [
  {
    id: 'bundle-indoor',
    title: 'Indoor Jungle Starter Kit',
    badge: 'Save ৳150',
    subtitle: 'Monstera Deliciosa + Organic Seaweed Liquid Plant Food',
    description:
      'Everything needed for glossy, fast-growing indoor foliage with 6 months of bio-active liquid nutrition.',
    productIds: ['p-101', 'p-202'],
    discountAmount: 150,
    image: '/images/monstera.jpg',
  },
  {
    id: 'bundle-bloom',
    title: 'Blooming Balcony Combo',
    badge: 'Save ৳90',
    subtitle: 'Fragrant Arabian Jasmine (Beli) + Pure Organic Vermicompost',
    description:
      'Pair our bud-loaded Beli plant with 2 kg of earthworm castings for nonstop fragrant evening blooms.',
    productIds: ['p-103', 'p-201'],
    discountAmount: 90,
    image: '/images/arabian-jasmine.jpg',
  },
  {
    id: 'bundle-organic',
    title: 'Complete Organic Nutrition Trio',
    badge: 'Save ৳140',
    subtitle: 'Vermicompost + Seaweed Liquid + Neem & Coco Peat Mix',
    description:
      'Full-cycle organic plant food system: root aeration, natural pest defense, and balanced NPK feeding.',
    productIds: ['p-201', 'p-202', 'p-203'],
    discountAmount: 140,
    image: '/images/vermicompost.jpg',
  },
]

export const fmtCurrency = (n: number) => '৳' + Number(n || 0).toLocaleString('en-IN')
