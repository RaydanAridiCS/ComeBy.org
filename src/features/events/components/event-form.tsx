"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Eye, Globe, HelpCircle, MapPin, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Controller, type FieldPath, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { fieldA11y } from "@/components/forms/field-a11y";
import { useFocusFirstInvalid } from "@/components/forms/use-focus-first-invalid";
import { useTranslateError } from "@/components/forms/use-translate-error";
import { NAV_BACK, NAV_FORWARD } from "@/components/motion/nav-direction";
import { useUnsavedChanges } from "@/components/navigation/navigation-guard";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FIELD_LIMITS, LIMITS } from "@/config/limits";
import { SITE } from "@/config/site";
import type { ActionResult } from "@/lib/result";
import { useServerCall } from "@/lib/use-server-call";
import { cn } from "@/lib/utils";
import {
  createEventAction,
  dismissFirstEventTipAction,
  removeCoverAction,
  updateEventAction,
  uploadCoverAction,
} from "../actions";
import { clearEventDraft, readEventDraft } from "../event-draft";
import { type EventFormInput, eventFormSchema, isThemeId } from "../schema";
import { CoverPicker } from "./cover-picker";
import { CustomQuestionsField } from "./custom-questions-field";
import { InvitePreview } from "./invite-preview";
import { ThemePicker } from "./theme-picker";

type EventFormProps =
  | {
      mode: "create";
      defaultValues: EventFormInput;
      /** Show the "name and a time is enough" tip: a host's first event, until closed. */
      firstEventTip?: boolean;
    }
  | {
      mode: "edit";
      eventId: string;
      defaultValues: EventFormInput;
      coverUrl: string | null;
      /** People coming (+1s included) and guests on the waitlist, for the guest limit's hints. */
      headcount: { coming: number; waiting: number };
      updateEmailsRemaining: number;
    };

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-card px-3.5 text-base outline-none transition-colors hover:border-foreground/70 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-ring/35 sm:h-10 md:text-sm";

const optionCardClass =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border bg-card px-3.5 py-2.5 text-sm press hover:border-input has-data-checked:border-brand has-data-checked:bg-brand-50";

// On a phone three side-by-side options are about 96 px each: the icon sits above the label,
// or "Shared later" would run from border to border.
const locationOptionClass =
  "h-auto min-w-0 flex-col gap-1 px-1.5 py-2.5 text-[0.8125rem] tracking-tight data-[state=on]:border-brand data-[state=on]:bg-brand-50 data-[state=on]:text-brand-900 sm:h-10 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-sm sm:tracking-normal";

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-3xl border bg-card p-5 sm:p-6">
      <h2 className="heading flex items-baseline gap-2.5 text-xl">
        <span className="text-muted-foreground tabular-nums">{step}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** What the guest limit starts at when the host switches it on. They change it right there. */
const STARTING_CAPACITY = 20;

/** An optional section that stays collapsed (with a one-line summary) until opened. */
function OptionalSection({
  title,
  summary,
  forceOpen,
  children,
}: {
  title: string;
  summary: string;
  forceOpen: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("eventForm");
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open || forceOpen}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-3xl border bg-card [&_summary::-webkit-details-marker]:hidden"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-3xl p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:px-6">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className="heading text-xl">{title}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              {t("optionalSection")}
            </span>
          </span>
          <span className="truncate text-muted-foreground text-sm">{summary}</span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col gap-5 px-5 pb-6 sm:px-6">{children}</div>
    </details>
  );
}

function useTimeZones(): string[] {
  return useMemo(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return ["UTC"];
    }
  }, []);
}

/** Create and edit form for events. Validation is shared with the server (../schema). */
export function EventForm(props: EventFormProps) {
  const t = useTranslations("eventForm");
  const call = useServerCall();
  const tCommon = useTranslations("common");
  const translateError = useTranslateError();
  const router = useRouter();
  const searchParams = useSearchParams();
  const timeZones = useTimeZones();
  const [pending, startTransition] = useTransition();
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUrl, setCoverUrl] = useState(props.mode === "edit" ? props.coverUrl : null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [notifyGuests, setNotifyGuests] = useState(true);
  const [tipClosed, setTipClosed] = useState(false);
  const showTip = props.mode === "create" && props.firstEventTip === true && !tipClosed;

  // A quick-start link (/dashboard/events/new?theme=wild) preselects the theme.
  const [initialValues] = useState<EventFormInput>(() => {
    const requested = searchParams.get("theme");
    return props.mode === "create" && isThemeId(requested)
      ? { ...props.defaultValues, theme: requested }
      : props.defaultValues;
  });

  const form = useForm<EventFormInput>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: initialValues,
    mode: "onTouched",
    // Focus is handled below, so it also works for server errors and collapsed sections.
    shouldFocusError: false,
  });
  const { control, register, formState, setValue, setError } = form;
  const { errors, isDirty } = formState;
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstInvalid = useFocusFirstInvalid(formRef);
  // A cover picked for a new event is only uploaded on save, so it counts as unsaved too.
  const releaseUnsaved = useUnsavedChanges(
    isDirty || (props.mode === "create" && coverFile !== null),
  );

  // Next keeps this page alive, hidden, after the host leaves it, and shows it again the
  // next time they come here. So once a save has gone through, the form is put in order
  // the moment the page is hidden: a new-event form goes back to blank (or the next
  // "New event" would open with this event's details), an edit form takes the saved
  // values as its starting point. An unsaved draft is left alone and is still there.
  const afterSave = useRef<(() => void) | null>(null);
  useLayoutEffect(
    () => () => {
      afterSave.current?.();
      afterSave.current = null;
    },
    [],
  );

  // New events default to the host's own time zone. It becomes the field's starting value,
  // so the form doesn't count as edited before the host has touched it.
  useEffect(() => {
    if (props.mode === "create" && !form.getValues("timezone")) {
      form.resetField("timezone", {
        defaultValue: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    }
  }, [props.mode, form]);

  // An invite started on a public page: its name, look and words become the starting values too.
  // A look in the address (a quick start) wins over the one in the draft.
  useEffect(() => {
    if (props.mode !== "create" || form.getValues("title")) return;
    const draft = readEventDraft();
    if (!draft) return;
    if (draft.title) form.resetField("title", { defaultValue: draft.title });
    if (draft.description) {
      form.resetField("description", { defaultValue: draft.description });
    }
    if (!searchParams.get("theme")) form.resetField("theme", { defaultValue: draft.theme });
  }, [props.mode, form, searchParams]);

  const watched = useWatch({ control });
  const locationType = watched.locationType ?? "physical";
  const allowPlusOnes = watched.allowPlusOnes ?? false;
  const description = watched.description ?? "";
  const timezone = watched.timezone ?? "";

  const previewValues = {
    title: watched.title ?? "",
    hostName: watched.hostName ?? "",
    description,
    startsAt: watched.startsAt ?? "",
    endsAt: watched.endsAt ?? "",
    timezone,
    locationType,
    locationName: watched.locationName ?? "",
    locationAddress: watched.locationAddress ?? "",
    theme: watched.theme ?? "confetti",
  };

  const phoneModeLabel = (mode: EventFormInput["phoneMode"] | undefined) =>
    mode === "required"
      ? t("phoneRequired")
      : mode === "hidden"
        ? t("phoneHidden")
        : t("phoneOptional");
  const visibilityLabel = (visibility: EventFormInput["guestListVisibility"] | undefined) =>
    visibility === "names"
      ? t("visibilityNames")
      : visibility === "hidden"
        ? t("visibilityHidden")
        : t("visibilityCount");

  const guestFormSummary = [
    t("summaryPhone", { mode: phoneModeLabel(watched.phoneMode) }),
    watched.allowMessage ? t("summaryMessagesOn") : t("summaryMessagesOff"),
    allowPlusOnes
      ? t("summaryPlusOnesOn", { count: watched.maxPlusOnes ?? 1 })
      : t("summaryPlusOnesOff"),
    t("summaryQuestions", { count: watched.customQuestions?.length ?? 0 }),
    ...(watched.reminderEnabled === false ? [t("summaryReminderOff")] : []),
  ].join(" · ");
  // The wall needs names on the guest list: every comment shows who wrote it.
  const namesShown = watched.guestListVisibility === "names";
  const commentsOnNow = namesShown && watched.commentsEnabled === true;
  const privacySummary = [
    visibilityLabel(watched.guestListVisibility),
    ...(commentsOnNow ? [t("summaryComments")] : []),
  ].join(" · ");
  const linkSummary = [
    watched.slug ? `${SITE.domain}/${watched.slug}` : t("summaryAutoLink"),
    watched.rsvpDeadline ? t("summaryDeadline") : t("summaryNoDeadline"),
    watched.capacity ? t("summaryLimit", { count: watched.capacity }) : t("summaryNoLimit"),
  ].join(" · ");
  // Null is "no limit". A cleared field is not a number, but the limit is still on.
  const limited = (watched.capacity ?? null) !== null;
  const { coming, waiting } = props.mode === "edit" ? props.headcount : { coming: 0, waiting: 0 };

  function applyServerErrors(result: ActionResult<unknown>) {
    if (result.ok) return;
    for (const [path, message] of Object.entries(result.error.fieldErrors ?? {})) {
      setError(path.replace(/^values\./, "") as FieldPath<EventFormInput>, { message });
    }
    toast.error(result.error.message);
    focusFirstInvalid();
  }

  async function uploadCover(eventId: string, file: File): Promise<boolean> {
    const data = new FormData();
    data.set("eventId", eventId);
    data.set("file", file);
    const result = await call(() => uploadCoverAction(data));
    if (!result.ok) toast.error(result.error.message);
    return result.ok;
  }

  const onSubmit = form.handleSubmit((values) => {
    startTransition(async () => {
      if (props.mode === "create") {
        const result = await call(() => createEventAction(values));
        if (!result.ok) return applyServerErrors(result);
        releaseUnsaved();
        clearEventDraft();
        afterSave.current = () => {
          form.reset(initialValues);
          setCoverFile(null);
        };
        if (coverFile) await uploadCover(result.data.id, coverFile);
        // No toast: the event page greets the host with the "your invite is ready" panel.
        // Creating goes on to the new event; saving goes back up to it.
        router.push(`/dashboard/events/${result.data.id}?created=1`, {
          transitionTypes: NAV_FORWARD,
        });
        return;
      }
      const result = await call(() =>
        updateEventAction({ eventId: props.eventId, values, notifyGuests }),
      );
      if (!result.ok) return applyServerErrors(result);
      releaseUnsaved();
      afterSave.current = () => form.reset(form.getValues());
      const { promoted } = result.data;
      toast.success(promoted > 0 ? t("savedPromoted", { count: promoted }) : t("saved"));
      router.push(`/dashboard/events/${props.eventId}`, { transitionTypes: NAV_BACK });
    });
  }, focusFirstInvalid);

  async function handleCoverChange(file: File | null) {
    if (props.mode === "create") {
      setCoverFile(file);
      return;
    }
    if (!file) return;
    setCoverBusy(true);
    setCoverFile(file);
    const ok = await uploadCover(props.eventId, file);
    setCoverBusy(false);
    if (!ok) setCoverFile(null);
  }

  async function handleCoverRemove() {
    if (props.mode !== "edit") return;
    setCoverBusy(true);
    const result = await call(() => removeCoverAction(props.eventId));
    setCoverBusy(false);
    if (result.ok) setCoverUrl(null);
    else toast.error(result.error.message);
  }

  const err = (message: string | undefined, params?: Record<string, number>) =>
    translateError(message, params);
  /** Ties one control to its error (and to its hint, if it has one). */
  const a11y = (name: keyof EventFormInput & string, hint = false) =>
    fieldA11y(name, { invalid: Boolean(errors[name]), hint });
  const titleField = a11y("title");
  const hostNameField = a11y("hostName");
  const descriptionField = a11y("description", true);
  const startsAtField = a11y("startsAt");
  const endsAtField = a11y("endsAt");
  const timezoneField = a11y("timezone", !errors.timezone);
  const locationNameField = a11y("locationName");
  const locationAddressField = a11y("locationAddress");
  const onlineUrlField = a11y("onlineUrl");
  const slugField = a11y("slug", !errors.slug);
  const rsvpDeadlineField = a11y("rsvpDeadline", !errors.rsvpDeadline);
  const capacityField = a11y("capacity", true);
  const preview = (
    <InvitePreview
      values={previewValues}
      coverFile={coverFile}
      coverUrl={coverUrl}
      className="rounded-3xl"
    />
  );

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]"
    >
      <div className="flex min-w-0 flex-col gap-5">
        {showTip ? (
          // Room for the one small close button, not a wide action.
          <Alert className="animate-rise py-3.5 has-data-[slot=alert-action]:pe-11">
            <AlertDescription className="text-brand-900">{t("firstEventTip")}</AlertDescription>
            <AlertAction className="top-1/2 -translate-y-1/2">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t("firstEventTipClose")}
                className="text-brand-800 hover:bg-brand-100"
                onClick={() => {
                  setTipClosed(true);
                  // The button is gone: carry on where the tip pointed.
                  form.setFocus("title");
                  void dismissFirstEventTipAction();
                }}
              >
                <X aria-hidden="true" />
              </Button>
            </AlertAction>
          </Alert>
        ) : null}
        <Section step={1} title={t("sectionBasics")}>
          <FieldGroup>
            <Field data-invalid={Boolean(errors.title)}>
              <FieldLabel htmlFor="title">{t("title")}</FieldLabel>
              <Input
                {...titleField.control}
                placeholder={t("titlePlaceholder")}
                {...register("title")}
              />
              <FieldError id={titleField.errorId}>{err(errors.title?.message)}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.hostName)}>
              <FieldLabel htmlFor="hostName">{t("hostName")}</FieldLabel>
              <Input
                {...hostNameField.control}
                placeholder={t("hostNamePlaceholder")}
                {...register("hostName")}
              />
              <FieldError id={hostNameField.errorId}>{err(errors.hostName?.message)}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="description">{t("description")}</FieldLabel>
              <Textarea
                {...descriptionField.control}
                rows={4}
                maxLength={LIMITS.descriptionMaxLength}
                placeholder={t("descriptionPlaceholder")}
                {...register("description")}
              />
              <FieldError id={descriptionField.errorId}>
                {err(errors.description?.message)}
              </FieldError>
              <FieldDescription id={descriptionField.hintId} className="text-end tabular-nums">
                {t("charactersLeft", { count: LIMITS.descriptionMaxLength - description.length })}
              </FieldDescription>
            </Field>
          </FieldGroup>
        </Section>

        <Section step={2} title={t("sectionWhen")}>
          <FieldGroup className="grid gap-5 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.startsAt)}>
              <FieldLabel htmlFor="startsAt">{t("startsAt")}</FieldLabel>
              <Input {...startsAtField.control} type="datetime-local" {...register("startsAt")} />
              <FieldError id={startsAtField.errorId}>{err(errors.startsAt?.message)}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.endsAt)}>
              <FieldLabel htmlFor="endsAt">
                {t("endsAt")}{" "}
                <span className="font-normal text-muted-foreground">
                  ({tCommon("optional").toLowerCase()})
                </span>
              </FieldLabel>
              <Input {...endsAtField.control} type="datetime-local" {...register("endsAt")} />
              <FieldError id={endsAtField.errorId}>{err(errors.endsAt?.message)}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.timezone)} className="sm:col-span-2">
              <FieldLabel htmlFor="timezone">{t("timezone")}</FieldLabel>
              <select {...timezoneField.control} className={selectClass} {...register("timezone")}>
                {timezone && !timeZones.includes(timezone) ? (
                  <option value={timezone}>{timezone}</option>
                ) : null}
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              {errors.timezone ? (
                <FieldError id={timezoneField.errorId}>{err(errors.timezone.message)}</FieldError>
              ) : (
                <FieldDescription id={timezoneField.hintId}>{t("timezoneHint")}</FieldDescription>
              )}
            </Field>
          </FieldGroup>
        </Section>

        <Section step={3} title={t("sectionWhere")}>
          <Controller
            control={control}
            name="locationType"
            render={({ field }) => (
              <ToggleGroup
                type="single"
                variant="outline"
                value={field.value}
                onValueChange={(value) => value && field.onChange(value)}
                className="grid w-full grid-cols-3"
                aria-label={t("locationType")}
              >
                <ToggleGroupItem value="physical" className={locationOptionClass}>
                  <MapPin /> {t("locationPhysical")}
                </ToggleGroupItem>
                <ToggleGroupItem value="online" className={locationOptionClass}>
                  <Globe /> {t("locationOnline")}
                </ToggleGroupItem>
                <ToggleGroupItem value="tbd" className={locationOptionClass}>
                  <HelpCircle /> {t("locationTbd")}
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          />
          {locationType === "physical" ? (
            <FieldGroup className="animate-pop">
              <Field data-invalid={Boolean(errors.locationName)}>
                <FieldLabel htmlFor="locationName">{t("locationName")}</FieldLabel>
                <Input
                  {...locationNameField.control}
                  placeholder={t("locationNamePlaceholder")}
                  {...register("locationName")}
                />
                <FieldError id={locationNameField.errorId}>
                  {err(errors.locationName?.message)}
                </FieldError>
              </Field>
              <Field data-invalid={Boolean(errors.locationAddress)}>
                <FieldLabel htmlFor="locationAddress">{t("locationAddress")}</FieldLabel>
                <Input
                  {...locationAddressField.control}
                  placeholder={t("locationAddressPlaceholder")}
                  {...register("locationAddress")}
                />
                <FieldError id={locationAddressField.errorId}>
                  {err(errors.locationAddress?.message)}
                </FieldError>
              </Field>
            </FieldGroup>
          ) : null}
          {locationType === "online" ? (
            <Field data-invalid={Boolean(errors.onlineUrl)} className="animate-pop">
              <FieldLabel htmlFor="onlineUrl">{t("onlineUrl")}</FieldLabel>
              <Input
                {...onlineUrlField.control}
                type="url"
                inputMode="url"
                placeholder={t("onlineUrlPlaceholder")}
                {...register("onlineUrl")}
              />
              <FieldError id={onlineUrlField.errorId}>{err(errors.onlineUrl?.message)}</FieldError>
            </Field>
          ) : null}
        </Section>

        <Section step={4} title={t("sectionLook")}>
          <Field>
            <FieldTitle id="theme-label">{t("theme")}</FieldTitle>
            <Controller
              control={control}
              name="theme"
              render={({ field }) => (
                <ThemePicker
                  labelledBy="theme-label"
                  value={field.value}
                  onChange={field.onChange}
                  previewTitle={watched.title?.trim() || undefined}
                />
              )}
            />
          </Field>
          <Field>
            <FieldTitle id="cover-label">{t("cover")}</FieldTitle>
            <CoverPicker
              labelledBy="cover-label"
              currentUrl={coverUrl}
              file={coverFile}
              onFileChange={handleCoverChange}
              onRemoveCurrent={handleCoverRemove}
              busy={coverBusy}
            />
          </Field>
        </Section>

        <OptionalSection
          title={t("sectionGuestForm")}
          summary={guestFormSummary}
          forceOpen={Boolean(errors.customQuestions || errors.maxPlusOnes)}
        >
          <Field>
            <FieldTitle id="phone-mode-label">{t("phoneMode")}</FieldTitle>
            <Controller
              control={control}
              name="phoneMode"
              render={({ field }) => (
                <RadioGroup
                  aria-labelledby="phone-mode-label"
                  value={field.value}
                  onValueChange={field.onChange}
                  className="grid gap-2 sm:grid-cols-3"
                >
                  {(["required", "optional", "hidden"] as const).map((mode) => (
                    <label key={mode} className={optionCardClass}>
                      <RadioGroupItem value={mode} />
                      {phoneModeLabel(mode)}
                    </label>
                  ))}
                </RadioGroup>
              )}
            />
          </Field>
          <div className="flex flex-col divide-y rounded-2xl border">
            <Controller
              control={control}
              name="allowMessage"
              render={({ field }) => (
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 text-sm">
                  {t("allowMessage")}
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
            <Controller
              control={control}
              name="allowPlusOnes"
              render={({ field }) => (
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 text-sm">
                  {t("allowPlusOnes")}
                  <Switch
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (checked && form.getValues("maxPlusOnes") < 1) setValue("maxPlusOnes", 1);
                    }}
                  />
                </label>
              )}
            />
            {allowPlusOnes ? (
              <Controller
                control={control}
                name="maxPlusOnes"
                render={({ field }) => (
                  <Field
                    orientation="horizontal"
                    className="min-h-14 animate-pop justify-between px-4 py-2"
                  >
                    <FieldTitle>{t("maxPlusOnes")}</FieldTitle>
                    <Select
                      value={String(field.value)}
                      onValueChange={(value) => field.onChange(Number(value))}
                    >
                      <SelectTrigger className="w-24" aria-label={t("maxPlusOnes")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: LIMITS.maxPlusOnesPerGuest }, (_, i) => i + 1).map(
                          (n) => (
                            <SelectItem key={n} value={String(n)}>
                              +{n}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            ) : null}
            <Controller
              control={control}
              name="reminderEnabled"
              render={({ field }) => (
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-2 text-sm">
                  {t("reminderEnabled")}
                  <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>
          <Field>
            <FieldTitle>{t("customQuestions")}</FieldTitle>
            <FieldDescription>
              {t("customQuestionsHint", { max: LIMITS.customQuestionsPerEvent })}
            </FieldDescription>
            <CustomQuestionsField
              control={control}
              register={register}
              setValue={setValue}
              errors={errors.customQuestions as never}
            />
          </Field>
        </OptionalSection>

        <OptionalSection
          title={t("sectionPrivacy")}
          summary={privacySummary}
          forceOpen={Boolean(errors.guestListVisibility)}
        >
          <Field>
            <FieldTitle id="guest-list-label">{t("guestListVisibility")}</FieldTitle>
            <Controller
              control={control}
              name="guestListVisibility"
              render={({ field }) => (
                <RadioGroup
                  aria-labelledby="guest-list-label"
                  value={field.value}
                  onValueChange={field.onChange}
                  className="grid gap-2"
                >
                  {(["names", "count", "hidden"] as const).map((visibility) => (
                    <label key={visibility} className={optionCardClass}>
                      <RadioGroupItem value={visibility} />
                      {visibilityLabel(visibility)}
                    </label>
                  ))}
                </RadioGroup>
              )}
            />
          </Field>
          <Controller
            control={control}
            name="commentsEnabled"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5 rounded-2xl border px-4 py-3">
                <label
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-4 text-sm",
                    namesShown ? "cursor-pointer" : "cursor-not-allowed text-muted-foreground",
                  )}
                >
                  {t("commentsEnabled")}
                  <Switch
                    checked={namesShown && field.value === true}
                    onCheckedChange={field.onChange}
                    disabled={!namesShown}
                    aria-describedby="comments-hint"
                  />
                </label>
                <p id="comments-hint" className="text-muted-foreground text-sm">
                  {namesShown ? t("commentsHint") : t("commentsNeedNames")}
                </p>
              </div>
            )}
          />
        </OptionalSection>

        <OptionalSection
          title={t("sectionLink")}
          summary={linkSummary}
          forceOpen={Boolean(errors.slug || errors.rsvpDeadline || errors.capacity)}
        >
          <FieldGroup>
            <Field data-invalid={Boolean(errors.slug)}>
              <FieldLabel htmlFor="slug">{t("slug")}</FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <InputGroupText>{SITE.domain}/</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  {...slugField.control}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="linas-bday"
                  {...register("slug")}
                />
              </InputGroup>
              {errors.slug ? (
                <FieldError id={slugField.errorId}>
                  {err(errors.slug.message, {
                    min: FIELD_LIMITS.slugMinLength,
                    max: FIELD_LIMITS.slugMaxLength,
                  })}
                </FieldError>
              ) : (
                <FieldDescription id={slugField.hintId}>{t("slugHint")}</FieldDescription>
              )}
            </Field>
            <Field data-invalid={Boolean(errors.rsvpDeadline)}>
              <FieldLabel htmlFor="rsvpDeadline">{t("rsvpDeadline")}</FieldLabel>
              <Input
                {...rsvpDeadlineField.control}
                type="datetime-local"
                {...register("rsvpDeadline")}
              />
              {errors.rsvpDeadline ? (
                <FieldError id={rsvpDeadlineField.errorId}>
                  {err(errors.rsvpDeadline.message)}
                </FieldError>
              ) : (
                <FieldDescription id={rsvpDeadlineField.hintId}>
                  {t("rsvpDeadlineHint")}
                </FieldDescription>
              )}
            </Field>
            <div className="flex flex-col divide-y rounded-2xl border">
              <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-2 text-sm">
                {t("limitGuests")}
                <Switch
                  checked={limited}
                  onCheckedChange={(checked) =>
                    setValue("capacity", checked ? STARTING_CAPACITY : null, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                />
              </label>
              {limited ? (
                <Field
                  data-invalid={Boolean(errors.capacity)}
                  className="animate-pop gap-2 px-4 py-4"
                >
                  <FieldLabel htmlFor="capacity">{t("capacity")}</FieldLabel>
                  <Input
                    {...capacityField.control}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={FIELD_LIMITS.capacityMax}
                    step={1}
                    className="w-28 tabular-nums"
                    {...register("capacity", { valueAsNumber: true })}
                  />
                  <FieldError id={capacityField.errorId}>
                    {err(errors.capacity?.message, { max: FIELD_LIMITS.capacityMax })}
                  </FieldError>
                  <FieldDescription id={capacityField.hintId}>
                    {watched.capacity && watched.capacity < coming
                      ? t("capacityBelowGoing", { count: coming })
                      : t("capacityHint")}
                  </FieldDescription>
                </Field>
              ) : null}
              {waiting > 0 ? (
                <p className="px-4 py-3 text-muted-foreground text-sm">
                  {t("capacityWaiting", { count: waiting })}
                </p>
              ) : null}
            </div>
          </FieldGroup>
        </OptionalSection>

        {props.mode === "edit" ? (
          <div className="flex items-start gap-3 rounded-3xl border bg-brand-50 p-5">
            <Checkbox
              id="notifyGuests"
              checked={notifyGuests && props.updateEmailsRemaining > 0}
              disabled={props.updateEmailsRemaining === 0}
              onCheckedChange={(checked) => setNotifyGuests(checked === true)}
            />
            <div className="flex flex-col gap-1">
              <label htmlFor="notifyGuests" className="font-semibold text-sm">
                {t("notifyGuests")}
              </label>
              <p className="text-muted-foreground text-sm">
                {props.updateEmailsRemaining > 0
                  ? t("notifyGuestsHint", {
                      remaining: props.updateEmailsRemaining,
                      max: LIMITS.updateEmailsPerEvent,
                    })
                  : t("notifyGuestsNoneLeft", { max: LIMITS.updateEmailsPerEvent })}
              </p>
            </div>
          </div>
        ) : null}

        {/* A solid bar on the bottom edge that stays above a phone's home bar. */}
        <div className="sticky bottom-0 z-20 -mx-4 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+var(--safe-bottom))] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          <div className="flex items-center gap-2 lg:justify-end">
            <Sheet>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" size="lg" className="lg:hidden">
                  <Eye aria-hidden="true" />
                  {t("previewOpen")}
                </Button>
              </SheetTrigger>
              <SheetContent
                side="bottom"
                className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-[2rem] p-0"
              >
                <SheetHeader className="px-5 pt-5 pb-3">
                  <SheetTitle className="heading text-lg">{t("previewTitle")}</SheetTitle>
                  <SheetDescription>{t("previewHint")}</SheetDescription>
                </SheetHeader>
                <div className="px-3 pb-6">{preview}</div>
              </SheetContent>
            </Sheet>
            <Button type="submit" size="lg" disabled={pending} className="flex-1 lg:flex-none">
              {pending ? <Spinner /> : null}
              {props.mode === "create" ? t("submitCreate") : t("submitEdit")}
            </Button>
          </div>
        </div>
      </div>

      <aside className="sticky top-24 hidden flex-col gap-3 lg:flex" aria-label={t("previewTitle")}>
        <div className="flex items-center justify-between px-1">
          <p className="flex items-center gap-2 font-semibold text-sm">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inset-0 animate-ping-soft rounded-full bg-brand" />
              <span className="relative size-2 rounded-full bg-brand" />
            </span>
            {t("previewTitle")}
          </p>
          <p className="text-muted-foreground text-xs">{t("previewHint")}</p>
        </div>
        {/* Focusable so keyboard users can scroll the preview too (WCAG 2.1.1). */}
        <section
          aria-label={t("previewTitle")}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard-focusable
          tabIndex={0}
          className={cn(
            "max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-3xl border [scrollbar-width:none]",
          )}
        >
          {preview}
        </section>
      </aside>
    </form>
  );
}
