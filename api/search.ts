declare const process: {
  env: Record<string, string | undefined>;
};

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
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) {
    return new Response(JSON.stringify({ quotes: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const upstream = await fetch(
      `${baseUrl}/search?q=${encodeURIComponent(q)}`,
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
        'Cache-Control': 's-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch {
    return new Response(JSON.stringify({ detail: 'Upstream search error.' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
