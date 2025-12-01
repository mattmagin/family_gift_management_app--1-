import { useState, useRef, useEffect } from "react";
import { useAuth } from "../lib/firebaseAuth";
import { useUserProfile, useFamilyMembers } from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { CachedImage } from "./ui/CachedImage";
import { imageCache } from "../lib/imageCache";
import { Avatar } from "./ui/Avatar";

interface Family {
  id: FirestoreId;
  name: string;
  role: "admin" | "member";
}

interface SidebarProps {
  activeTab: "wishlists" | "myList" | "members" | "profile";
  onTabChange: (tab: "wishlists" | "myList" | "members" | "profile") => void;
  families: Family[];
  selectedFamilyId: FirestoreId;
  selectedPersonId?: FirestoreId | null;
  onFamilyTabChange: (familyId: FirestoreId, tab: "wishlists" | "members") => void;
  onPersonSelect: (familyId: FirestoreId, personId: FirestoreId) => void;
}

interface FamilySectionProps {
  family: Family;
  isFamilySelected: boolean;
  isWishlistsActive: boolean;
  isSettingsActive: boolean;
  selectedPersonId?: FirestoreId | null;
  onFamilyTabChange: (familyId: FirestoreId, tab: "wishlists" | "members") => void;
  onPersonSelect: (familyId: FirestoreId, personId: FirestoreId) => void;
  onClose: () => void;
}

function FamilySection({
  family,
  isFamilySelected,
  isWishlistsActive,
  isSettingsActive,
  selectedPersonId,
  onFamilyTabChange,
  onPersonSelect,
  onClose,
}: FamilySectionProps) {
  const { user } = useAuth();
  const { members, loading } = useFamilyMembers(family.id);

  // Filter out current user from the members list
  const otherMembers = members.filter((member) => member.userId !== user?.uid);

  return (
    <div className="space-y-2">
      {/* Family Name Subheading */}
      <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider px-4">
        {family.name}
      </h3>

      {/* Wishlists Button */}
      <button
        onClick={() => {
          onFamilyTabChange(family.id, "wishlists");
          onClose();
        }}
        className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-left transition-colors ${
          isWishlistsActive && !selectedPersonId
            ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-medium"
            : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700"
        }`}
      >
        <span className="text-lg">📋</span>
        <span className="text-sm">Wishlists</span>
      </button>

      {/* Family Members - Quick Access */}
      {!loading && otherMembers.length > 0 && (
        <div className="pl-4 space-y-1">
          {otherMembers.map((member) => {
            const userName = member.name || member.email || "Unknown User";
            const isPersonSelected = selectedPersonId === member.userId && isFamilySelected;

            return (
              <button
                key={member.userId}
                onClick={() => {
                  onPersonSelect(family.id, member.userId);
                  onClose();
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-left transition-colors ${
                  isPersonSelected
                    ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-medium"
                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700"
                }`}
              >
                <Avatar
                  src={member.profileImageUrl}
                  alt={userName}
                  name={userName}
                  size="sm"
                  className="flex-shrink-0"
                />
                <span className="text-xs truncate">{userName}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Family Settings Button - Only for admins */}
      {family.role === "admin" && (
        <button
          onClick={() => {
            onFamilyTabChange(family.id, "members");
            onClose();
          }}
          className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-left transition-colors ${
            isSettingsActive
              ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-medium"
              : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700"
          }`}
        >
          <span className="text-lg">⚙️</span>
          <span className="text-sm">Family Settings</span>
        </button>
      )}
    </div>
  );
}

export function Sidebar({
  activeTab,
  onTabChange,
  families,
  selectedFamilyId,
  selectedPersonId,
  onFamilyTabChange,
  onPersonSelect,
}: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const kebabRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { profile } = useUserProfile();

  const displayName = profile?.profile?.displayName || user?.displayName || user?.email || "User";
  const userInitials = displayName.charAt(0).toUpperCase();

  // Preload profile image when it's available
  useEffect(() => {
    if (profile?.profile?.profileImageUrl) {
      imageCache.preload(profile.profile.profileImageUrl).catch(() => {
        // Silently fail
      });
    }
  }, [profile?.profile?.profileImageUrl]);

  return (
    <>
      {/* Kebab Menu Button - Only visible on mobile */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="lg:hidden fixed left-4 top-4 z-50 p-2 rounded-lg bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 shadow-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
        aria-label="Toggle menu"
      >
        <svg
          className="w-6 h-6 text-gray-700 dark:text-slate-200"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          {isOpen ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
            />
          )}
        </svg>
      </button>

      {/* Overlay - Only on mobile */}
      {isOpen && (
        <div className="lg:hidden fixed inset-0 bg-black/20 dark:bg-black/40 z-40" onClick={() => setIsOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 h-screen z-40 bg-white dark:bg-slate-800 border-r border-gray-200 dark:border-slate-700 shadow-xl transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:shadow-none lg:z-auto`}
      >
        <div className="flex flex-col h-full w-64">
          {/* Header with Logo */}
          <div className="p-6 border-b border-gray-200 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🎁</span>
              <h2 className="text-xl font-semibold text-primary">Wishlist</h2>
            </div>
          </div>

          {/* Scrollable Navigation Area */}
          <div className="flex-1 flex flex-col min-h-0">
            <nav className="flex-1 p-4 space-y-4 overflow-y-auto">
              {/* My List Button */}
              <button
                onClick={() => {
                  onTabChange("myList");
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors ${
                  activeTab === "myList"
                    ? "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 font-medium"
                    : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700"
                }`}
              >
                <span className="text-xl">🎁</span>
                <span className="text-sm">My List</span>
              </button>

              {/* Family Sections */}
              {families.map((family) => (
                <FamilySection
                  key={family.id}
                  family={family}
                  isFamilySelected={family.id === selectedFamilyId}
                  isWishlistsActive={family.id === selectedFamilyId && activeTab === "wishlists"}
                  isSettingsActive={family.id === selectedFamilyId && activeTab === "members"}
                  selectedPersonId={selectedPersonId}
                  onFamilyTabChange={onFamilyTabChange}
                  onPersonSelect={onPersonSelect}
                  onClose={() => setIsOpen(false)}
                />
              ))}
            </nav>
          </div>

          {/* Footer with User Profile Card */}
          <div className="p-4 border-t border-gray-200 dark:border-slate-700 flex-shrink-0">
            <div className="relative" ref={kebabRef}>
              {/* User Profile Card - Clickable */}
              <div
                onClick={() => {
                  onTabChange("profile");
                  setIsOpen(false);
                }}
                className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50 hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
              >
                {profile?.profile?.profileImageUrl ? (
                  <CachedImage
                    src={profile.profile.profileImageUrl}
                    alt={displayName}
                    preload={true}
                    className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                    fallback={
                      <div className="w-10 h-10 bg-primary/20 dark:bg-primary/30 rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-primary font-semibold text-sm">{userInitials}</span>
                      </div>
                    }
                  />
                ) : (
                  <div className="w-10 h-10 bg-primary/20 dark:bg-primary/30 rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="text-primary font-semibold text-sm">{userInitials}</span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-slate-100 text-sm truncate">{displayName}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
