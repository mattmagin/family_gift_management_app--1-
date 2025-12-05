import { useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import { FirestoreId } from "../lib/firestore";

interface Family {
  id: FirestoreId;
  name: string;
}

interface BottomNavMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onMyProfile: () => void;
  onFamilySettings: (familyId: FirestoreId) => void;
  families: Family[];
}

export function BottomNavMenu({ isOpen, onClose, onMyProfile, onFamilySettings, families }: BottomNavMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    // Prevent body scroll when menu is open
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMyProfile = () => {
    onMyProfile();
    onClose();
  };

  const handleFamilySettings = (familyId: FirestoreId) => {
    onFamilySettings(familyId);
    onClose();
  };

  return (
    <>
      {/* Backdrop - excludes bottom navigation area */}
      <div
        className="fixed left-0 right-0 top-0 z-[60] bg-black/50 dark:bg-black/70 backdrop-blur-sm"
        style={{
          bottom: "calc(5rem + env(safe-area-inset-bottom, 0px))",
          animation: "fadeIn 0.3s ease-out",
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Menu */}
      <div
        ref={menuRef}
        role="dialog"
        aria-modal="true"
        aria-label="More options menu"
        className={cn(
          "fixed left-0 right-0 z-[70]",
          "bg-white dark:bg-slate-800",
          "rounded-t-3xl shadow-2xl",
          "border-t border-gray-200 dark:border-slate-700",
          "pb-safe"
        )}
        style={{
          bottom: "calc(5rem + env(safe-area-inset-bottom, 0px))",
          maxHeight: "calc(100vh - 5rem - env(safe-area-inset-bottom, 0px) - 1rem)",
          animation: "slideUp 0.3s ease-out, fadeIn 0.3s ease-out",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2 overflow-y-auto max-h-full">
          {/* Drag handle */}
          <div className="flex justify-center py-2">
            <div className="w-12 h-1 bg-gray-300 dark:bg-slate-600 rounded-full" />
          </div>

          {/* Menu Items */}
          <div className="space-y-1 pb-4">
            <button
              onClick={handleMyProfile}
              className="w-full px-4 py-3 text-left transition-colors text-gray-900 dark:text-slate-100 hover:opacity-70"
              aria-label="Go to My Profile"
            >
              <span className="text-base font-bold">My Profile</span>
            </button>

            {families.length > 1
              ? // Show individual family settings if more than 1 family
                families.map((family) => (
                  <button
                    key={family.id}
                    onClick={() => handleFamilySettings(family.id)}
                    className="w-full px-4 py-3 text-left transition-colors text-gray-900 dark:text-slate-100 hover:opacity-70"
                    aria-label={`Go to ${family.name} Settings`}
                  >
                    <span className="text-base font-bold">{family.name} Settings</span>
                  </button>
                ))
              : // Show single "Family Settings" if 1 or 0 families
                families.length === 1 && (
                  <button
                    onClick={() => handleFamilySettings(families[0].id)}
                    className="w-full px-4 py-3 text-left transition-colors text-gray-900 dark:text-slate-100 hover:opacity-70"
                    aria-label="Go to Family Settings"
                  >
                    <span className="text-base font-bold">Family Settings</span>
                  </button>
                )}
          </div>
        </div>

        {/* Safe area spacer */}
        <div className="h-safe bg-white dark:bg-slate-800" />
      </div>
    </>
  );
}
