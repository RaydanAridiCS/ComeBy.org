import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-xl border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform,scale] duration-200 ease-(--ease-out-soft) outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline:
          "border-input bg-card hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        secondary:
          "bg-brand-50 text-brand-800 hover:bg-brand-100 aria-expanded:bg-brand-100 aria-expanded:text-brand-900",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        // White on a cobalt area (bg-block), the same in light and dark.
        onBlock: "bg-block-foreground text-block hover:bg-block-muted focus-visible:ring-white/60",
        // Quiet, on a cobalt area.
        ghostOnBlock:
          "text-block-foreground hover:bg-white/15 hover:text-block-foreground focus-visible:ring-white/60",
        destructive:
          "bg-danger-soft text-danger-ink hover:bg-danger/15 focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-brand-700 underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-11 gap-2 px-4 sm:h-10 has-data-[icon=inline-end]:pe-3 has-data-[icon=inline-start]:ps-3",
        // xs stays small to the eye; hit-area gives it a 44 px target for a thumb.
        xs: "relative hit-area h-8 gap-1 rounded-lg px-2.5 text-xs has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3",
        // 44 px on phones, compact from sm up.
        sm: "h-11 gap-1.5 rounded-lg px-3 text-[0.8125rem] sm:h-9 has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 rounded-2xl px-6 text-base has-data-[icon=inline-end]:pe-5 has-data-[icon=inline-start]:ps-5",
        icon: "size-11 sm:size-10",
        "icon-xs": "relative hit-area size-8 rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-11 rounded-lg sm:size-9 in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12 rounded-2xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
