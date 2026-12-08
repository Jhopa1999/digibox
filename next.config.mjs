/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["sharp", "@prisma/client", "bcryptjs"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};
export default nextConfig;
