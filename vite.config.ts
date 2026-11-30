import { defineConfig, type Plugin } from 'vite';

/**
 * Dev-only stand-in for a CORS proxy. thisisnthappiness.com doesn't send
 * `Access-Control-Allow-Origin`, so the browser can't read it directly.
 * `GET /__fetch?url=<target>` fetches the target server-side (following
 * redirects) and returns its body, with the post-redirect URL in
 * `X-Final-Url`.
 */
function devFetchProxy(): Plugin {
  return {
    name: 'dev-fetch-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__fetch', (req, res) => {
        void (async () => {
          const target = new URL(req.url ?? '', 'http://localhost').searchParams.get('url');
          if (!target || !/^https?:\/\//i.test(target)) {
            res.statusCode = 400;
            res.end('Missing or invalid "url" parameter');
            return;
          }
          try {
            const upstream = await fetch(target, { redirect: 'follow' });
            res.statusCode = upstream.status;
            res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'text/html');
            res.setHeader('X-Final-Url', upstream.url);
            res.end(await upstream.text());
          } catch (error) {
            res.statusCode = 502;
            res.end(error instanceof Error ? error.message : 'Upstream fetch failed');
          }
        })();
      });
    },
  };
}

// Served from https://<user>.github.io/tih-tumblr-prs/ — update this if the
// repo is ever renamed or moved to a custom domain / user page.
export default defineConfig({
  base: '/tih-tumblr-prs/',
  plugins: [devFetchProxy()],
});
