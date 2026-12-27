// The browser calls this now and then while someone is using a page (moving, typing, scrolling)
// without navigating. The proxy runs first and records the activity; nothing else to do here.
export function POST() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
