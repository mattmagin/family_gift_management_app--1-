import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useFamilyMembers } from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { WishlistManager } from "./WishlistManager";
import { FamilyMembers } from "./FamilyMembers";
import { ProfileSettings } from "./ProfileSettings";
import { MyWishlist } from "./MyWishlist";
import { Sidebar } from "./Sidebar";
import { Card, Avatar } from "./ui";
import { imageCache } from "../lib/imageCache";

interface Family {
  id: FirestoreId;
  name: string;
  inviteCode: string;
  profileImageUrl?: string;
  role: "admin" | "member";
}

interface FamilyDashboardProps {
  families: Family[];
}

export function FamilyDashboard({ families }: FamilyDashboardProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Get state from URL params, with defaults
  const familyIdParam = searchParams.get("family");
  const tabParam = searchParams.get("tab") as "wishlists" | "myList" | "members" | "profile" | null;
  const personIdParam = searchParams.get("person");

  // Find selected family from URL param or default to first family
  const selectedFamily = families.find((f) => f.id === familyIdParam) || families[0];
  const activeTab = tabParam || "wishlists";
  const selectedPersonId = personIdParam || null;

  // Use hooks with safe fallback - must be called unconditionally
  const { members: familyMembers } = useFamilyMembers(selectedFamily?.id || "");
  const isAdmin = selectedFamily?.role === "admin" || false;

  // Initialize URL params if not set
  useEffect(() => {
    if (families.length > 0 && !familyIdParam) {
      setSearchParams({ family: families[0].id, tab: "wishlists" }, { replace: true });
    }
  }, [families, familyIdParam, setSearchParams]);

  // Update URL when families list changes (if current family no longer exists)
  useEffect(() => {
    if (families.length > 0 && familyIdParam) {
      const stillExists = families.find((f) => f.id === familyIdParam);
      if (!stillExists) {
        // Current family no longer exists, switch to first family
        setSearchParams({ family: families[0].id, tab: activeTab }, { replace: true });
      }
    }
  }, [families, familyIdParam, activeTab, setSearchParams]);

  // Redirect away from members tab if user is not an admin
  useEffect(() => {
    if (selectedFamily && activeTab === "members" && !isAdmin) {
      setSearchParams({ family: selectedFamily.id, tab: "wishlists" }, { replace: true });
    }
  }, [selectedFamily, isAdmin, activeTab, setSearchParams]);

  // Preload family avatars when families are loaded
  useEffect(() => {
    if (families && families.length > 0) {
      const avatarUrls = families
        .map((family) => family.profileImageUrl)
        .filter((url): url is string => !!url);
      
      if (avatarUrls.length > 0) {
        imageCache.preloadBatch(avatarUrls).catch(() => {
          // Silently fail - images will load normally
        });
      }
    }
  }, [families]);

  // Safety check: if no families or no selected family, return null (shouldn't happen but prevents crashes)
  if (!selectedFamily || families.length === 0) {
    return null;
  }

  const handleFamilySelect = (familyId: FirestoreId) => {
    const family = families.find((f) => f.id === familyId);
    if (family) {
      // Reset to wishlists tab when switching families
      setSearchParams({ family: familyId, tab: "wishlists" }, { replace: false });
    }
  };

  const handleTabChange = (tab: "wishlists" | "myList" | "members" | "profile") => {
    setSearchParams({ family: selectedFamily.id, tab }, { replace: false });
  };

  const handleFamilyTabChange = (familyId: FirestoreId, tab: "wishlists" | "members") => {
    const params = new URLSearchParams();
    params.set("family", familyId);
    params.set("tab", tab);
    // Clear person param when switching tabs
    if (tab === "wishlists") {
      params.delete("person");
    }
    setSearchParams(params, { replace: false });
  };

  const handlePersonSelect = (familyId: FirestoreId, personId: FirestoreId) => {
    setSearchParams({ family: familyId, tab: "wishlists", person: personId }, { replace: false });
  };

  const handleClearPerson = () => {
    const params = new URLSearchParams(searchParams);
    params.delete("person");
    setSearchParams(params, { replace: false });
  };

  return (
    <>
      <div className="flex h-screen overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onTabChange={handleTabChange}
          families={families}
          selectedFamilyId={selectedFamily.id}
          selectedPersonId={selectedPersonId}
          onFamilyTabChange={handleFamilyTabChange}
          onPersonSelect={handlePersonSelect}
        />

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto lg:ml-64">
          <div className="space-y-6 p-4 lg:p-6">
            {/* Family Header */}
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Avatar
                    src={selectedFamily.profileImageUrl}
                    alt={selectedFamily.name}
                    name={selectedFamily.name}
                    size="md"
                  />
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">{selectedFamily.name}</h1>
                    {families.length > 1 && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        You are part of {families.length} {families.length === 1 ? "family" : "families"}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* Tab Content */}
            {activeTab === "wishlists" && (
              <WishlistManager
                familyId={selectedFamily.id}
                familyMembers={familyMembers || []}
                selectedPersonId={selectedPersonId}
                onClearPerson={handleClearPerson}
              />
            )}

            {activeTab === "myList" && <MyWishlist />}

            {activeTab === "members" && <FamilyMembers familyId={selectedFamily.id} />}

            {activeTab === "profile" && <ProfileSettings />}
          </div>
        </div>
      </div>
    </>
  );
}
