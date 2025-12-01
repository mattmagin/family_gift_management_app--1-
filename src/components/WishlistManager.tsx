import { useState, useEffect } from "react";
import { useAuth } from "../lib/firebaseAuth";
import { FirestoreId } from "../lib/firebase";
import { UserWishlist } from "./UserWishlist";
import { Card, Avatar, EmptyState } from "./ui";

interface FamilyMember {
  id: FirestoreId;
  userId: FirestoreId;
  name?: string;
  email?: string;
  role: "admin" | "member";
}

interface WishlistManagerProps {
  familyId: FirestoreId;
  familyMembers: FamilyMember[];
  selectedPersonId?: FirestoreId | null;
  onClearPerson?: () => void;
}

export function WishlistManager({ familyId, familyMembers, selectedPersonId, onClearPerson }: WishlistManagerProps) {
  const [selectedUserId, setSelectedUserId] = useState<FirestoreId | null>(selectedPersonId || null);
  const [openAddForm, setOpenAddForm] = useState(false);
  const { user } = useAuth();

  // Update selectedUserId when selectedPersonId prop changes
  useEffect(() => {
    if (selectedPersonId) {
      setSelectedUserId(selectedPersonId);
    } else {
      setSelectedUserId(null);
    }
  }, [selectedPersonId]);

  if (selectedUserId) {
    const selectedMember = familyMembers.find((m) => m.userId === selectedUserId);
    if (selectedMember) {
      return (
        <UserWishlist
          userId={selectedUserId}
          familyId={familyId}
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

  // Filter out current user's wishlist - only show other family members
  const otherMembers =
    user && user.uid ? familyMembers.filter((member) => String(member.userId) !== String(user.uid)) : familyMembers;

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100">Family Wishlists</h2>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {otherMembers.map((member) => {
          const userName = member.name || member.email || "Unknown User";

          return (
            <Card
              key={member.id}
              onClick={() => setSelectedUserId(member.userId)}
              className="hover:shadow-md transition-shadow cursor-pointer"
            >
              <div className="flex items-center gap-3 mb-4">
                <Avatar
                  src={null}
                  alt={userName}
                  name={userName}
                  size="sm"
                />
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-slate-100">{userName}'s Wishlist</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{userName}</p>
                </div>
              </div>

              <div className="bg-gray-50 dark:bg-slate-700/50 text-gray-600 dark:text-gray-400 text-sm px-3 py-2 rounded-lg">
                Click to view and shop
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
