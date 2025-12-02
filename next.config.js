/** @type {import('next').NextConfig} */
const nextConfig = {
  // Increase API route timeout for large file uploads
  experimental: {
    serverActions: {
      bodySizeLimit: '2gb',
    },
  },
  // For API routes, we'll handle timeout in the route itself
};

module.exports = nextConfig;

