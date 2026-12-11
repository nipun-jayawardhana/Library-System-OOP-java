import { defineConfig } from 'vite';

export default defineConfig({
    server: {
        port: 3000,
        strictPort: true,
        headers: {
            'X-Content-Type-Options': 'nosniff',
            'Referrer-Policy': 'no-referrer',
            'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' ws://localhost:3000 ws://127.0.0.1:3000; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
        },
        // The trailing slash keeps /api.js (a frontend module) out of the API proxy.
        proxy: { '/api/': process.env.LIBRARY_API_TARGET || 'http://127.0.0.1:8080' }
    }
});
