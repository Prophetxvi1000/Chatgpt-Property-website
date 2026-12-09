const origin = "https://tiles.openfreemap.org";

const resources = [
  /^styles\/liberty$/,
  /^planet$/,
  /^planet\/\d{8}_\d{6}_pt\/\d{1,2}\/\d{1,6}\/\d{1,6}\.pbf$/,
  /^sprites\/ofm_[a-z0-9]+\/ofm(?:@2x)?\.(?:png|json)$/,
  /^fonts\/[\w ,+-]{1,120}\/\d+-\d+\.pbf$/,
  /^natural_earth\/ne2sr\/\d{1,2}\/\d{1,6}\/\d{1,6}\.png$/,
];

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ resource: string[] }> },
) {
  const { resource } = await params;
  if (!resources.some((pattern) => pattern.test(resource.join("/")))) {
    return new Response(null, { status: 404 });
  }

  const path = resource.map(encodeURIComponent).join("/");
  try {
    const upstream = await fetch(`${origin}/${path}`, {
      next: { revalidate: resource.length === 1 ? 3600 : 86400 },
      signal: AbortSignal.timeout(10000),
    });
    if (!upstream.ok) return new Response(null, { status: upstream.status === 404 ? 404 : 502 });

    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
        "Cache-Control": upstream.headers.get("cache-control") ?? "public, max-age=3600",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
