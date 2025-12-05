import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../lib/firebaseAuth";
import { FirestoreId } from "../lib/firebase";
import { useAllUserFamilyMembers, useUserFamilies } from "../lib/useFirestore";
import { UserWishlist } from "./UserWishlist";
import { Card, Avatar, EmptyState, LoadingSpinner } from "./ui";

interface WishlistManagerProps {
  selectedPersonId?: FirestoreId | null;
  onClearPerson?: () => void;
}

type FamilyFilterId = FirestoreId | null;

export function WishlistManager({ selectedPersonId, onClearPerson }: WishlistManagerProps) {
  const [selectedUserId, setSelectedUserId] = useState<FirestoreId | null>(selectedPersonId || null);
  const [openAddForm, setOpenAddForm] = useState(false);
  const [selectedFamilyId, setSelectedFamilyId] = useState<FamilyFilterId>(null);
  const { user } = useAuth();
  const { members: allMembers, loading: membersLoading } = useAllUserFamilyMembers();
  const { families: userFamilies, loading: familiesLoading } = useUserFamilies();

  // Update selectedUserId when selectedPersonId prop changes
  useEffect(() => {
    if (selectedPersonId) {
      setSelectedUserId(selectedPersonId);
    } else {
      setSelectedUserId(null);
    }
  }, [selectedPersonId]);

  // Deduplicate members by userId (should already be done by getAllUserFamilyMembers, but ensure it)
  const uniqueMembers = useMemo(() => {
    const seen = new Set<FirestoreId>();
    return allMembers.filter((member) => {
      if (seen.has(member.userId)) {
        return false;
      }
      seen.add(member.userId);
      return true;
    });
  }, [allMembers]);

  // Filter out current user's wishlist - only show other members
  const allOtherMembers = useMemo(() => {
    return user && user.uid
      ? uniqueMembers.filter((member) => String(member.userId) !== String(user.uid))
      : uniqueMembers;
  }, [uniqueMembers, user]);

  // Filter by selected family
  const otherMembers = useMemo(() => {
    if (selectedFamilyId === null) {
      return allOtherMembers;
    }
    return allOtherMembers.filter((member) => String(member.familyId) === String(selectedFamilyId));
  }, [allOtherMembers, selectedFamilyId]);

  // Only show filter if user is part of more than 1 family
  const showFamilyFilter = userFamilies && userFamilies.length > 1;

  // Find a shared familyId between current user and selected user
  // Since getAllUserFamilyMembers only returns users from families the current user belongs to,
  // we can use any family from the current user's families list
  const getSharedFamilyId = (_targetUserId: FirestoreId): FirestoreId | null => {
    if (!user || !userFamilies.length) return null;

    // Use the first family - getUserGifts will handle filtering appropriately
    // When viewing someone else's wishlist, it shows all their gifts if they're in the same family
    return userFamilies[0]?.id || null;
  };

  if (selectedUserId) {
    const selectedMember = uniqueMembers.find((m) => m.userId === selectedUserId);
    if (selectedMember) {
      const sharedFamilyId = getSharedFamilyId(selectedUserId);
      if (sharedFamilyId) {
        return (
          <UserWishlist
            userId={selectedUserId}
            familyId={sharedFamilyId}
            userName={selectedMember.name || selectedMember.email || "Unknown User"}
            isOwnList={selectedUserId === user?.uid}
            onBack={() => {
              setSelectedUserId(null);
              setOpenAddForm(false);
              onClearPerson?.();
            }}
            openAddForm={openAddForm}
          />
        );
      }
    }
  }

  if (membersLoading || familiesLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 mt-4 sm:mt-6 px-2 sm:px-0">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-slate-100">Wishlists</h2>
      </div>

      {/* Family Filter Pills */}
      {showFamilyFilter && (
        <div className="overflow-x-auto -mx-2 sm:mx-0 px-2 sm:px-0">
          <div className="flex items-center gap-2 min-w-max pb-2">
            <button
              onClick={() => setSelectedFamilyId(null)}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                selectedFamilyId === null
                  ? "bg-primary text-white shadow-sm"
                  : "bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600"
              }`}
            >
              All
            </button>
            {userFamilies.map((family) => (
              <button
                key={family.id}
                onClick={() => setSelectedFamilyId(family.id)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                  selectedFamilyId === family.id
                    ? "bg-primary text-white shadow-sm"
                    : "bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600"
                }`}
                title={family.name}
              >
                <span className="max-w-[120px] sm:max-w-[200px] truncate inline-block">{family.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3">
        {otherMembers.map((member) => {
          const userName = member.name || member.email || "Unknown User";

          return (
            <Card
              key={member.userId}
              onClick={() => setSelectedUserId(member.userId)}
              className="hover:shadow-md transition-shadow cursor-pointer min-h-[80px] !p-2"
            >
              <div className="flex items-center gap-3 p-2">
                <Avatar src={member.profileImageUrl || null} alt={userName} name={userName} size="sm" />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-sm sm:text-base text-gray-900 dark:text-slate-100 truncate">
                    {userName}'s Wishlist
                  </h3>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {otherMembers.length === 0 && (
        <EmptyState
          icon="👥"
          title="No other family members yet"
          description="Invite family members to start sharing wishlists!"
        />
      )}
    </div>
  );
}
