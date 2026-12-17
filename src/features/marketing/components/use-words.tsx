"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { type EventDraft, saveEventDraft } from "@/features/events/event-draft";

/** Keeps a sample invite as the visitor's draft and opens sign-up, where the form finds it. */
export function UseWords({
  draft,
  label,
  about,
}: {
  draft: EventDraft;
  label: string;
  about: string;
}) {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      aria-describedby={about}
      onClick={() => {
        saveEventDraft(draft);
        router.push("/signup");
      }}
    >
      {label}
    </Button>
  );
}
