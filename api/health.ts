export async function GET(): Promise<Response> {
  return new Response(
    JSON.stringify({ status: 'ok', runtime: 'vercel' }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
}
