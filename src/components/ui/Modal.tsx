import { HTMLAttributes, ReactNode, useEffect, useRef } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./Button";

interface ModalProps extends HTMLAttributes<HTMLDivElement> {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  showCloseButton?: boolean;
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  showCloseButton = true,
  className,
  ...props
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef<number | null>(null);

  // Prevent body scroll and browser gestures when modal is open
  useEffect(() => {
    if (!isOpen) return;

    const body = document.body;
    
    // Store original styles
    const originalBodyOverflow = body.style.overflow;
    const originalBodyPosition = body.style.position;
    const originalBodyWidth = body.style.width;
    const scrollY = window.scrollY;

    // Prevent body scroll
    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.width = "100%";
    body.style.top = `-${scrollY}px`;

    // Prevent pull-to-refresh and other touch gestures
    const handleTouchStart = (e: TouchEvent) => {
      touchStartY.current = e.touches[0].clientY;
    };

    const preventTouchMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      const modalContent = modalRef.current?.querySelector('[class*="overflow-y-auto"]');
      
      // Allow scrolling within the modal content
      if (modalContent && modalContent.contains(target)) {
        // Check if we're at the top or bottom of the scrollable area
        const element = modalContent as HTMLElement;
        const isAtTop = element.scrollTop === 0;
        const isAtBottom = element.scrollHeight - element.scrollTop <= element.clientHeight + 1;
        
        if (touchStartY.current !== null) {
          const touchY = e.touches[0].clientY;
          const deltaY = touchY - touchStartY.current;
          
          // Prevent pull-to-refresh when at top and scrolling up (swipe down)
          if (isAtTop && deltaY > 0) {
            e.preventDefault();
          }
          // Prevent overscroll bounce when at bottom and scrolling down (swipe up)
          if (isAtBottom && deltaY < 0) {
            e.preventDefault();
          }
        }
      } else {
        // Prevent all touch moves outside modal content (prevents pull-to-refresh on overlay)
        e.preventDefault();
      }
    };

    // Add event listeners with passive: false to allow preventDefault
    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", preventTouchMove, { passive: false });

    // Cleanup
    return () => {
      // Restore body styles
      body.style.overflow = originalBodyOverflow;
      body.style.position = originalBodyPosition;
      body.style.width = originalBodyWidth;
      body.style.top = "";
      
      // Restore scroll position
      window.scrollTo(0, scrollY);

      // Remove event listeners
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchmove", preventTouchMove);
      
      touchStartY.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      ref={modalRef}
      className={cn(
        "fixed inset-0 z-50 flex items-end md:items-center justify-center",
        "bg-black/50 dark:bg-black/70 backdrop-blur-sm"
      )}
      style={{
        animation: "fadeIn 0.3s ease-out",
        touchAction: "none", // Prevent browser touch gestures
      }}
      onTouchStart={(e) => {
        // Stop propagation to prevent browser gestures
        e.stopPropagation();
      }}
      onTouchMove={(e) => {
        // Stop propagation to prevent browser gestures
        e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      {...props}
    >
      <div
        className={cn(
          "bg-white dark:bg-slate-800 shadow-xl w-full",
          "md:rounded-lg md:max-w-md md:max-h-[90vh]",
          "max-h-[85vh] md:h-auto",
          "overflow-hidden border border-gray-200 dark:border-slate-700",
          "flex flex-col",
          "modal-content-mobile",
          className
        )}
        style={{
          touchAction: "pan-y", // Allow vertical scrolling within modal
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || showCloseButton) && (
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-800 z-10 flex-shrink-0">
            {title && (
              <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                {title}
              </h3>
            )}
            {showCloseButton && (
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                aria-label="Close"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
          </div>
        )}
        <div className="p-6 overflow-y-auto flex-1 pb-24">{children}</div>
      </div>
    </div>
  );
}

