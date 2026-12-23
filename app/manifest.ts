import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Verdant Root',
    short_name: 'Verdant',
    start_url: '/',
    display: 'standalone',
    theme_color: '#163f32',
    background_color: '#fcfbf5',
    icons: [192, 512].map((n) => ({
      src: '/icon-' + n + '.png',
      sizes: n + 'x' + n,
      type: 'image/png',
    })),
  }
}
