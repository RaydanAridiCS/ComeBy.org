"use client";

import { CalendarDays, LogOut, MessageSquareText, Settings, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { APPEARANCE_ICONS } from "@/components/appearance/appearance-switch";
import { useColorMode } from "@/components/appearance/use-color-mode";
import { useTranslateError } from "@/components/forms/use-translate-error";
import { GuardedLink, useNavigationGuard } from "@/components/navigation/navigation-guard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authErrorKey, signOut } from "@/lib/auth-client";
import { COLOR_MODES, type ColorMode, setColorMode } from "@/lib/color-mode";
import { feedbackHref } from "@/lib/feedback";

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function UserMenuClient({
  name,
  email,
  image,
  showAdmin,
}: {
  name: string;
  email: string;
  image: string | null;
  showAdmin: boolean;
}) {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const colorMode = useColorMode();
  const translateError = useTranslateError();
  const router = useRouter();
  const guard = useNavigationGuard();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label={name}>
          <Avatar className="size-9">
            {image ? <AvatarImage src={image} alt="" /> : null}
            <AvatarFallback className="bg-brand-100 font-semibold text-brand-800">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col">
          <span className="truncate">{name}</span>
          <span className="truncate font-normal text-muted-foreground text-xs">{email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <GuardedLink href="/dashboard">
            <CalendarDays />
            {t("myEvents")}
          </GuardedLink>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <GuardedLink href="/dashboard/settings">
            <Settings />
            {t("settings")}
          </GuardedLink>
        </DropdownMenuItem>
        {showAdmin ? (
          <DropdownMenuItem asChild>
            <GuardedLink href="/admin">
              <ShieldCheck />
              {t("moderation")}
            </GuardedLink>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          {/* Opens the mail app; the page stays put, so no unsaved-changes guard is needed. */}
          <a href={feedbackHref(t("feedbackSubject"), t("feedbackBody"))}>
            <MessageSquareText />
            {t("feedback")}
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel id="appearance-label">{tCommon("appearance")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          aria-labelledby="appearance-label"
          value={colorMode ?? undefined}
          onValueChange={(mode) => setColorMode(mode as ColorMode)}
        >
          {COLOR_MODES.map((mode) => {
            const Icon = APPEARANCE_ICONS[mode];
            return (
              // The menu stays open, so the change can be seen and undone.
              <DropdownMenuRadioItem
                key={mode}
                value={mode}
                onSelect={(event) => event.preventDefault()}
              >
                <Icon />
                {tCommon(`appearance_${mode}`)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            guard.attempt(async () => {
              const { error } = await signOut();
              // Leaving now would look signed out on a device that still isn't.
              if (error) return void toast.error(translateError(authErrorKey(error)));
              router.replace("/");
              router.refresh();
            })
          }
        >
          <LogOut />
          {t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
