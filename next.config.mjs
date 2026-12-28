/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["sharp", "archiver"],
  poweredByHeader: false,
};

export default nextConfig;
