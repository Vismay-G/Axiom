declare const process: {
  env: Record<string, string | undefined>;
};

function getBackendUrl(): string {
  const url = (process.env.RENDER_BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!url) throw new Error('RENDER_BACKEND_URL is not configured.');
  return url;
}

export async function GET(): Promise<Response> {
  try {
    const upstream = await fetch(`${getBackendUrl()}/healthz`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(JSON.stringify({ status: 'offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
