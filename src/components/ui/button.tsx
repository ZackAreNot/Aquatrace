import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#284c60] text-white hover:bg-[#203f51] active:bg-[#193342]",
        destructive:
          "bg-[#c77066] text-white hover:bg-[#b55e54] active:bg-[#9e4f46]",
        outline:
          "border border-[#cfe0e6] bg-white text-[#17394c] hover:border-[#9dc7d4] hover:bg-[#eef6f8]",
        secondary:
          "bg-[#e2f1f4] text-[#1f4e65] hover:bg-[#cfe7ec]",
        ghost: "text-[#526b79] hover:bg-[#e5f0f3] hover:text-[#17394c]",
        link: "text-[#226381] underline-offset-4 hover:underline",
        warning: "bg-[#d6964b] text-white hover:bg-[#c1833a]",
      },
      size: {
        default: "h-9 px-4 py-2 text-[13px]",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-10 px-5 text-sm",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
