import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-[#dff0f4] text-[#1f556e]",
        success: "bg-[#d7e9df] text-[#285148]",
        warning: "bg-[#f4e4c8] text-[#6d4e24]",
        danger: "bg-[#fae4dc] text-[#7c3c33]",
        neutral: "bg-[#e9f0f3] text-[#4c6573]",
        info: "bg-[#d8ecf3] text-[#1d5673]",
        simulation: "bg-[#d8edf0] text-[#24566d]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
