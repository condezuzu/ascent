/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  // Dos procesos de Next sobre la MISMA carpeta la corrompen —es la misma
  // razón por la que no se buildea con el dev server prendido—. `npm run
  // capturas` levanta su propio servidor, así que corre con su propia carpeta
  // y el dev server del humano puede quedar tranquilo donde está.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // La imagen de «Mi año» lee estos archivos en el servidor: sin esto Vercel no los sube con la función.
  outputFileTracingIncludes: { '/compartir/anio': ['./movil/assets/fuentes/*.ttf', './src/app/compartir/anio/cuerpos/*.png'] },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
