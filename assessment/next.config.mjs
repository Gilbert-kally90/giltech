/** @type {import('next').NextConfig} */
const nextConfig = {
  // firebase-admin runs only in the API routes on the server.
  serverExternalPackages: ['firebase-admin'],
};
export default nextConfig;
