import { cn } from "@/shared/utils";
import { Slot } from "radix-ui";
import { type ButtonHTMLAttributes, forwardRef } from "react";

export type ButtonVariant = "primary";
export type ButtonSize = "sm" | "md" | "lg";

export interface RippleButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const sizeClasses = {
  sm: "px-3 py-1.5 text-sm",
  md: "px-4 py-2 text-base",
  lg: "px-6 py-3 text-lg",
};

const variantClasses = {
  primary: "bg-gray-900 text-gray-50 hover:bg-gray-800 active:bg-gray-950",
};

export const RippleButton = forwardRef<HTMLButtonElement, RippleButtonProps>(
  (
    { className, variant = "primary", size = "md", asChild = false, ...props },
    ref
  ) => {
    const Comp = asChild ? Slot.Root : "button";

    return (
      <Comp
        ref={ref}
        className={cn(
          "relative overflow-hidden rounded-md font-medium cursor-pointer transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed",
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);

RippleButton.displayName = "RippleButton";
