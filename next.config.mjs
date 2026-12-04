/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // A portal page fetched as the pointer reaches its link is used for at most
    // 30 seconds (the default is 5 minutes), so a coach never opens an old record.
    // The marketing site's links are not fetched this way and are unaffected.
    staleTimes: { static: 30 },
  },
  images: {
    formats: ['image/avif', 'image/webp'],
  },
}

export default nextConfig
