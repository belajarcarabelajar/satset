export const onRequest: PagesFunction = async ({ request, next, env }) => {
  try {
    const response = await next();
    if (response.status !== 404) {
      return response;
    }
  } catch {
    // static asset not found
  }

  const url = new URL(request.url);

  // Asset requests (.js, .css, etc.) should NEVER return index.html SPA fallback.
  // Returning index.html HTML text for a .js file causes SyntaxError: Unexpected token '<'
  // and breaks the application into a blank page when stale asset hashes are requested.
  if (url.pathname.startsWith('/assets/') || /\.(js|css|json|png|jpg|jpeg|gif|ico|svg|woff2?)$/i.test(url.pathname)) {
    return new Response('Asset Not Found', { status: 404 });
  }

  const indexUrl = new URL('/index.html', request.url);
  const asset = await env.ASSETS.fetch(indexUrl);

  return new Response(asset.body, {
    status: 200,
    headers: asset.headers,
  });
};