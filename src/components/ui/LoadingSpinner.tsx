import { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

interface LoadingSpinnerProps extends HTMLAttributes<HTMLDivElement> {
  size?: "sm" | "md" | "lg";
}

export function LoadingSpinner({ size = "md", className, ...props }: LoadingSpinnerProps) {
  const sizes = {
    sm: "h-4 w-4",
    md: "h-6 w-6",
    lg: "h-8 w-8",
  };

  return (
    <div className={cn("flex justify-center items-center py-8", className)} {...props}>
      <div
        className={cn(
          "animate-spin rounded-full border-b-2 border-primary",
          sizes[size]
        )}
      />
    </div>
  );
}

