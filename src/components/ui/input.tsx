import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex h-9 w-full rounded-[12px] border border-[#cfe0e6] bg-white px-3 py-1.5 text-base text-[#17394c] sm:text-sm transition-colors placeholder:text-[#78919e] focus-visible:border-[#3c9bbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c9bbd]/20 disabled:cursor-not-allowed disabled:bg-[#f2f7f9] disabled:text-[#7b929f]",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[86px] w-full rounded-[14px] border border-[#cfe0e6] bg-white px-3.5 py-2.5 text-base text-[#17394c] sm:text-sm transition-colors placeholder:text-[#78919e] focus-visible:border-[#3c9bbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c9bbd]/20 disabled:cursor-not-allowed disabled:bg-[#f2f7f9] disabled:text-[#7b929f]",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn(
      "text-xs font-bold text-[#355466] leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
      className,
    )}
    {...props}
  />
));
Label.displayName = "Label";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-9 w-full rounded-[12px] border border-[#cfe0e6] bg-white px-3 py-1.5 text-base text-[#17394c] sm:text-sm font-semibold transition-colors focus-visible:border-[#3c9bbd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3c9bbd]/20 disabled:cursor-not-allowed disabled:bg-[#f2f7f9] disabled:text-[#7b929f]",
      className,
    )}
    {...props}
  />
));
Select.displayName = "Select";
