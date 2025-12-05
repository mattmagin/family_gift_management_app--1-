import { useState } from "react";
import Icon from "@mdi/react";
import { mdiGiftOutline, mdiFileDocumentOutline, mdiCartOutline } from "@mdi/js";
import { BottomNavMenu } from "./BottomNavMenu";
import { FirestoreId } from "../lib/firestore";

interface Family {
  id: FirestoreId;
  name: string;
}

interface BottomNavigationProps {
  activeTab: "wishlists" | "myList" | "shoppingList" | "members" | "profile";
  onTabChange: (tab: "wishlists" | "myList" | "shoppingList" | "members" | "profile") => void;
  onAddGift: () => void;
  onMyProfile: () => void;
  onFamilySettings: (familyId: FirestoreId) => void;
  families: Family[];
}

interface NavItem {
  id: "wishlists" | "myList" | "shoppingList" | "add" | "more";
  icon: React.ReactNode;
  isAddButton?: boolean;
}

export function BottomNavigation({
  activeTab,
  onTabChange,
  onAddGift,
  onMyProfile,
  onFamilySettings,
  families,
}: BottomNavigationProps) {
  const [showMenu, setShowMenu] = useState(false);

  const navItems: NavItem[] = [
    {
      id: "wishlists",
      icon: <Icon path={mdiGiftOutline} size={1} />,
    },
    {
      id: "myList",
      icon: <Icon path={mdiFileDocumentOutline} size={1} />,
    },
    {
      id: "shoppingList",
      icon: <Icon path={mdiCartOutline} size={1} />,
    },
    // {
    //   id: "add",
    //   icon: <span className="material-icons text-2xl">add</span>,
    // },
    {
      id: "more",
      icon: <span className="material-icons text-2xl">more_horiz</span>,
    },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50">
      <div className="bg-white dark:bg-slate-800 rounded-t-3xl shadow-2xl">
        <div className="flex items-center justify-around px-2 py-4 pb-safe">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const isMore = item.id === "more";

            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === "add") {
                    onAddGift();
                  } else if (isMore) {
                    setShowMenu(true);
                  } else if (item.id === "wishlists" || item.id === "myList" || item.id === "shoppingList") {
                    onTabChange(item.id);
                  }
                }}
                className={`flex items-center justify-center transition-all relative ${
                  isActive
                    ? "bg-black dark:bg-white rounded-full p-3 text-white dark:text-black"
                    : "text-gray-600 dark:text-gray-400 p-3 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
                aria-label={item.id === "more" ? "More options" : item.id}
              >
                {item.icon}
              </button>
            );
          })}
        </div>
        {/* Safe area spacer for devices with home indicator */}
        <div className="h-safe bg-white dark:bg-slate-800" />
      </div>

      {/* Bottom Navigation Menu */}
      <BottomNavMenu
        isOpen={showMenu}
        onClose={() => setShowMenu(false)}
        onMyProfile={onMyProfile}
        onFamilySettings={onFamilySettings}
        families={families}
      />
    </nav>
  );
}
