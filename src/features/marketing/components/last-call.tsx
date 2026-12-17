import Link from "next/link";
import { useTranslations } from "next-intl";
import { publicContainer } from "@/components/layout/public-page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The last thing on a public page: one sentence and one button. */
export function LastCall() {
  const t = useTranslations("landing");
  return (
    <section className="bg-block text-block-foreground">
      <div className={cn(publicContainer, "flex flex-col items-start gap-9 py-20 md:py-28")}>
        <h2 className="heading text-display">
          <span className="block">{t("lastTitlePick")}</span>{" "}
          <span className="block">{t("lastTitleKeep")}</span>
        </h2>
        <Button asChild size="lg" variant="onBlock">
          <Link href="/signup">{t("lastCta")}</Link>
        </Button>
      </div>
    </section>
  );
}
