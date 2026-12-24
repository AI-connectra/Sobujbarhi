import '@fontsource-variable/dm-sans'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/noto-sans-bengali'
import './globals.css'
export const metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL || 'http://localhost:3000'),
  title: 'Verdant Root · Plants and organic nutrition',
  description:
    'Find indoor plants, flowering plants and organic fertilizers for your home in Bangladesh.',
  icons: { icon: '/leaf.svg' },
}
export const viewport = { themeColor: '#163f32' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
