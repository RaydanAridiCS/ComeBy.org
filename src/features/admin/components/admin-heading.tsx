/** The title of an admin page and one line about it. */
export function AdminHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="heading text-headline">{title}</h1>
      <p className="text-muted-foreground">{subtitle}</p>
    </div>
  );
}
