import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const localApi = 'http://localhost:31846';
if (process.env.NODE_ENV === 'development') {
  const expected = process.env.CUIDARTE_PREVIEW === '1' ? 'http://localhost:31847' : localApi;
  if (process.env.NEXT_PUBLIC_API_BASE && process.env.NEXT_PUBLIC_API_BASE.replace(/\/+$/, '') !== expected) throw new Error('La API de desarrollo debe apuntar al entorno local independiente.');
  process.env.NEXT_PUBLIC_API_BASE = expected;
}
const nextConfig = {
  async headers(){
    return ['admin','cliente','profesional','panel','login','cambiar-password','restablecer-password'].map(section=>({
      source:'/'+section+'/:path*', headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]
    }));
  },
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)) };

export default nextConfig;
