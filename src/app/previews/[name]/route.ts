import { PREVIEWED_PATHS, previewPath } from "@/config/seo";
import { pagePreview } from "@/features/marketing/page-previews";
import { previewCard } from "@/features/marketing/preview-card";

const nameOf = (path: (typeof PREVIEWED_PATHS)[number]) => previewPath(path).split("/").pop() ?? "";

export function generateStaticParams() {
  return PREVIEWED_PATHS.map((path) => ({ name: nameOf(path) }));
}

/** `/previews/compare-evite.png`: the link-preview image of a public page (src/config/seo.ts). */
export async function GET(_request: Request, context: RouteContext<"/previews/[name]">) {
  const { name } = await context.params;
  const path = PREVIEWED_PATHS.find((candidate) => nameOf(candidate) === name);
  const preview = path ? pagePreview(path) : null;
  if (!preview) return new Response(null, { status: 404 });
  return new Response(await previewCard(preview.title, preview.looks), {
    headers: { "Content-Type": "image/png" },
  });
}
