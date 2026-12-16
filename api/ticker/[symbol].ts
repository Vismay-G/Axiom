declare const process: {
  env: Record<string, string | undefined>;
};

const TICKER_REGEX = /^[A-Z0-9.\-]{1,12}$/;

export async function GET(request: Request): Promise<Response> {
  const baseUrl = (process.env.RENDER_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const secret = (process.env.INTERNAL_PROXY_SECRET || '').trim();

  if (!baseUrl || !secret) {
    return new Response(
      JSON.stringify({ detail: 'Server proxy environment is not configured.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const url = new URL(request.url);
  const segments = url.pathname.split('/').filter(Boolean);
  const rawSymbol = decodeURIComponent(segments[segments.length - 1] || '')
    .trim()
    .toUpperCase();

  if (!TICKER_REGEX.test(rawSymbol)) {
    return new Response(
      JSON.stringify({ detail: 'Invalid ticker symbol.' }),
      { status: 422, headers: { 'Content-Type': 'application/json' } },
    );
  }

  try {
    const upstream = await fetch(
      `${baseUrl}/ticker/${encodeURIComponent(rawSymbol)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Internal-Proxy-Secret': secret,
        },
      },
    );

    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': upstream.ok ? 's-maxage=300, stale-while-revalidate=900' : 'no-store',
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ detail: 'Upstream valuation engine unreachable.' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
