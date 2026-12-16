declare const process: {
  env: Record<string, string | undefined>;
};

export async function POST(request: Request): Promise<Response> {
  const baseUrl = (process.env.RENDER_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const secret = (process.env.INTERNAL_PROXY_SECRET || '').trim();

  if (!baseUrl || !secret) {
    return new Response(
      JSON.stringify({ detail: 'Server proxy environment is not configured.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  try {
    const payload = await request.text();
    const upstream = await fetch(`${baseUrl}/export/xlsx`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Proxy-Secret': secret,
      },
      body: payload,
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return new Response(errText, {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const buffer = await upstream.arrayBuffer();
    const contentDisposition =
      upstream.headers.get('content-disposition') ||
      'attachment; filename="AXIOM_DCF.xlsx"';

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': contentDisposition,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ detail: 'Excel export proxy failed.' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }
}
