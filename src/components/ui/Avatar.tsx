import { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";
import { CachedImage } from "./CachedImage";

interface AvatarProps extends HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  alt: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
}

export function Avatar({ src, alt, name, size = "md", className, ...props }: AvatarProps) {
  const sizes = {
    xs: "w-8 h-8 text-xs",
    sm: "w-10 h-10 text-sm",
    md: "w-16 h-16 text-xl",
    lg: "w-24 h-24 text-2xl",
  };

  const initials = name.charAt(0).toUpperCase();

  return (
    <div className={cn("relative", className)} {...props}>
      {src ? (
        <CachedImage
          src={src}
          alt={alt}
          preload={true}
          className={cn(
            "rounded-full object-cover border-2 border-gray-300 dark:border-slate-600",
            sizes[size]
          )}
          fallback={
            <div
              className={cn(
                "rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center border-2 border-gray-300 dark:border-slate-600 text-gray-500 dark:text-gray-400",
                sizes[size]
              )}
            >
              {initials}
            </div>
          }
        />
      ) : (
        <div
          className={cn(
            "rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center border-2 border-gray-300 dark:border-slate-600 text-gray-500 dark:text-gray-400",
            sizes[size]
          )}
        >
          {initials}
        </div>
      )}
    </div>
  );
}

