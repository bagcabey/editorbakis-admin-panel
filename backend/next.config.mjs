import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  turbopack: { root: projectRoot },
  // Chrome ile 127.0.0.1 üzerinden yapılan yerel UI denetiminde Next'in
  // HMR kaynağını reddetmesini önler. Üretim davranışını değiştirmez.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
};

export default nextConfig;
