import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
};

const VARIANTS = {
  primary:
    "bg-action text-on-action ring-1 ring-action-dark shadow-[0_3px_0_var(--color-action-dark)] hover:brightness-110 active:translate-y-px active:shadow-none",
  secondary: "bg-white text-ink ring-2 ring-ink shadow-[0_4px_0_var(--color-ink)] hover:bg-paper active:translate-y-px active:shadow-none",
  ghost: "border-2 border-line bg-panel text-text hover:border-brass",
  danger: "bg-group-red text-white shadow-[0_2px_0_#7d211c] hover:brightness-110 active:translate-y-px active:shadow-none",
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 @max-[21rem]:px-[3.9cqw] @max-[21rem]:py-[1.9cqw] @max-[21rem]:text-[3.9cqw] @xl:px-4 @xl:py-2 @xl:text-sm ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
