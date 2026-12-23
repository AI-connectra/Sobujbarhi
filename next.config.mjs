const config = {
  devIndicators: false,
  outputFileTracingIncludes: {
    '/api/invoice': [
      './node_modules/@fontsource/noto-sans-bengali/files/*-bengali-400-normal.woff',
      './node_modules/pdfkit/js/data/*',
    ],
  },
  poweredByHeader: false,
  serverExternalPackages: ['pg', 'better-auth', 'sharp', 'pdfkit'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
    ]
  },
}
export default config
