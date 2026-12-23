export const STUDIO_IMAGES = [
  { id: 'monstera', label: 'Monstera', src: '/images/monstera.jpg' },
  { id: 'snake', label: 'Snake Plant', src: '/images/snake-plant.jpg' },
  { id: 'jasmine', label: 'Jasmine', src: '/images/arabian-jasmine.jpg' },
  { id: 'vermicompost', label: 'Vermicompost', src: '/images/vermicompost.jpg' },
  { id: 'seaweed', label: 'Liquid Food', src: '/images/seaweed-plant-food.jpg' },
  { id: 'neemmix', label: 'Neem & Soil', src: '/images/neem-coco-mix.jpg' },
]

export const PLANT_CATEGORIES = ['Indoor Plants', 'Flowering Plants']
export const FERTILIZER_CATEGORIES = ['Organic Fertilizers', 'Liquid Plant Foods', 'Soil & Boosters']
export const ALL_CATEGORIES = [
  'All',
  'Indoor Plants',
  'Flowering Plants',
  'Organic Fertilizers',
  'Liquid Plant Foods',
  'Soil & Boosters',
]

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
