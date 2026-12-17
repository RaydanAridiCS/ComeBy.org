/** A list of things with one sentence each: a large name, the rest beside it. */
export function TextRows({ rows }: { rows: { title: string; body: string }[] }) {
  return (
    <dl className="border-t">
      {rows.map((row) => (
        <div
          key={row.title}
          className="grid gap-x-10 gap-y-2 border-b py-6 md:grid-cols-[1fr_1.1fr] md:items-baseline md:py-7"
        >
          <dt className="heading text-headline">{row.title}</dt>
          <dd className="max-w-xl text-lg text-muted-foreground">{row.body}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A link that stands on its own line on a public page. */
export const textLinkClass =
  "inline-flex min-h-11 items-center self-start rounded-sm font-semibold text-brand-700 text-lg underline decoration-2 underline-offset-4 hover:no-underline";
