import { useEffect, useState } from "react";
import { useAuth } from "./firebaseAuth";
import {
  Family,
  FamilyMember,
  UserProfile,
  Gift,
  OwnedItem,
  SecretSantaGame,
  FirestoreId,
  createFamily,
  joinFamily,
  leaveFamily,
  removeFamilyMember,
  getUserFamilies,
  getFamilyMembers,
  getAllUserFamilyMembers,
  getFamilyPassword,
  updateFamilyPassword,
  updateFamily,
  updateMemberRole,
  getUserProfile,
  subscribeToUserProfile,
  updateProfile,
  addGift,
  removeGift,
  updateGift,
  getUserGifts,
  getAllUserGifts,
  getUserPurchasedGifts,
  markGiftAsPurchased,
  unmarkGiftAsPurchased,
  deleteAccount,
  addOwnedItem,
  removeOwnedItem,
  updateOwnedItem,
  createSecretSantaGame,
  startSecretSantaGame,
  getSecretSantaAssignment,
  getSecretSantaGames,
  completeSecretSantaGame,
} from "./firestore";

// Families hooks
export function useUserFamilies() {
  const { user } = useAuth();
  const [families, setFamilies] = useState<(Family & { role: "admin" | "member" })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setFamilies([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getUserFamilies(user.uid, (data) => {
      setFamilies(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { families, loading };
}

export function useCreateFamily() {
  const { user } = useAuth();
  return async (name: string, password: string) => {
    if (!user) throw new Error("Not authenticated");
    return createFamily(user.uid, name, password);
  };
}

export function useJoinFamily() {
  const { user } = useAuth();
  return async (inviteCode: string, password: string) => {
    if (!user) throw new Error("Not authenticated");
    return joinFamily(user.uid, inviteCode, password);
  };
}

export function useLeaveFamily() {
  const { user } = useAuth();
  return async (familyId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return leaveFamily(user.uid, familyId);
  };
}

export function useRemoveFamilyMember() {
  const { user } = useAuth();
  return async (familyId: FirestoreId, memberId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return removeFamilyMember(user.uid, familyId, memberId);
  };
}

export function useFamilyMembers(familyId: FirestoreId | null) {
  const [members, setMembers] = useState<(FamilyMember & { name?: string; email?: string; profileImageUrl?: string })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!familyId) {
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getFamilyMembers(familyId, (data) => {
      setMembers(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [familyId]);

  return { members, loading };
}

export function useAllUserFamilyMembers() {
  const { user } = useAuth();
  const [members, setMembers] = useState<(FamilyMember & { name?: string; email?: string; profileImageUrl?: string; partnerId?: FirestoreId | null })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getAllUserFamilyMembers(user.uid, (data) => {
      setMembers(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { members, loading };
}

export function useFamilyPassword(familyId: FirestoreId | null) {
  const { user } = useAuth();
  const [password, setPassword] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!familyId || !user) {
      setPassword(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    getFamilyPassword(user.uid, familyId)
      .then(setPassword)
      .catch(() => setPassword(null))
      .finally(() => setLoading(false));
  }, [familyId, user]);

  return { password, loading };
}

export function useUpdateFamilyPassword() {
  const { user } = useAuth();
  return async (familyId: FirestoreId, newPassword: string) => {
    if (!user) throw new Error("Not authenticated");
    return updateFamilyPassword(user.uid, familyId, newPassword);
  };
}

export function useUpdateFamily() {
  const { user } = useAuth();
  return async (
    familyId: FirestoreId,
    data: {
      name?: string;
      password?: string;
      profileImageUrl?: string;
    }
  ) => {
    if (!user) throw new Error("Not authenticated");
    return updateFamily(user.uid, familyId, data);
  };
}

export function useUpdateMemberRole() {
  const { user } = useAuth();
  return async (familyId: FirestoreId, memberId: FirestoreId, newRole: "admin" | "member") => {
    if (!user) throw new Error("Not authenticated");
    return updateMemberRole(user.uid, familyId, memberId, newRole);
  };
}

// User Profile hooks
export function useUserProfile(userId?: FirestoreId) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<{
    user: { id: string; name?: string; email?: string };
    profile: UserProfile | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    const targetUserId = userId || user.uid;
    setLoading(true);

    // Use subscription for real-time updates
    const unsubscribe = subscribeToUserProfile(targetUserId, (profileData) => {
      setProfile({
        user: { id: targetUserId },
        profile: profileData,
      });
      setLoading(false);
    });

    return unsubscribe;
  }, [user, userId]);

  return { profile, loading };
}

export function useUpdateProfile() {
  const { user } = useAuth();
  return async (data: {
    displayName?: string;
    birthday?: string;
    favoriteColor?: string;
    interests?: string;
    theme?: "light" | "dark";
    profileImageUrl?: string;
    isProfileComplete?: boolean;
    partnerId?: FirestoreId | null;
  }) => {
    if (!user) throw new Error("Not authenticated");
    return updateProfile(user.uid, data);
  };
}

export function useProfileComplete() {
  const { user } = useAuth();
  const [isComplete, setIsComplete] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsComplete(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    // Use real-time listener to automatically update when profile changes
    const unsubscribe = subscribeToUserProfile(user.uid, (profile) => {
      setIsComplete(profile?.isProfileComplete ?? false);
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { isComplete, loading };
}

// Gifts hooks
export function useUserGifts(userId: FirestoreId | null, familyId: FirestoreId | null) {
  const { user } = useAuth();
  const [gifts, setGifts] = useState<(Gift & { isPurchased: boolean; purchasedBy: string | null; isOwner: boolean })[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId || !familyId || !user) {
      setGifts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getUserGifts(user.uid, userId, familyId, (data) => {
      console.log(data);
      setGifts(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [userId, familyId, user]);

  return { gifts, loading };
}

export function useAddGift() {
  const { user } = useAuth();
  return async (data: {
    name: string;
    description?: string;
    url?: string;
    price?: string;
    imageUrl?: string;
    sharedWithFamilies: FirestoreId[];
    isShared?: boolean;
  }) => {
    if (!user) throw new Error("Not authenticated");
    return addGift(user.uid, data);
  };
}

export function useRemoveGift() {
  const { user } = useAuth();
  return async (giftId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return removeGift(user.uid, giftId);
  };
}

export function useUpdateGift() {
  const { user } = useAuth();
  return async (
    giftId: FirestoreId,
    data: {
      name?: string;
      description?: string;
      url?: string;
      price?: string;
      imageUrl?: string;
      sharedWithFamilies?: FirestoreId[];
      isShared?: boolean;
    }
  ) => {
    if (!user) throw new Error("Not authenticated");
    return updateGift(user.uid, giftId, data);
  };
}

export function useMarkGiftAsPurchased() {
  const { user } = useAuth();
  return async (giftId: FirestoreId, notes?: string) => {
    if (!user) throw new Error("Not authenticated");
    return markGiftAsPurchased(user.uid, giftId, notes);
  };
}

export function useUnmarkGiftAsPurchased() {
  const { user } = useAuth();
  return async (giftId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return unmarkGiftAsPurchased(user.uid, giftId);
  };
}

export function useAllUserGifts() {
  const { user } = useAuth();
  const [gifts, setGifts] = useState<
    (Gift & { isPurchased: boolean; purchasedBy: string | null; sharedWithFamilyNames: string[] })[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setGifts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getAllUserGifts(user.uid, (data) => {
      setGifts(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { gifts, loading };
}

export function usePurchasedGifts() {
  const { user } = useAuth();
  const [gifts, setGifts] = useState<
    (Gift & {
      purchaseId: FirestoreId;
      purchaseNotes?: string;
      purchaseDate: number;
      ownerName: string;
      ownerProfileImageUrl?: string;
    })[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setGifts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getUserPurchasedGifts(user.uid, (data) => {
      setGifts(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { gifts, loading };
}

export function useDeleteAccount() {
  const { user } = useAuth();
  return async () => {
    if (!user) throw new Error("Not authenticated");
    return deleteAccount(user.uid);
  };
}

// Owned Items hooks
export function useAddOwnedItem() {
  const { user } = useAuth();
  return async (data: {
    name: string;
    description?: string;
    imageUrl?: string;
    url?: string;
  }) => {
    if (!user) throw new Error("Not authenticated");
    return addOwnedItem(user.uid, data);
  };
}

export function useRemoveOwnedItem() {
  const { user } = useAuth();
  return async (itemId: string) => {
    if (!user) throw new Error("Not authenticated");
    return removeOwnedItem(user.uid, itemId);
  };
}

export function useUpdateOwnedItem() {
  const { user } = useAuth();
  return async (
    itemId: string,
    data: {
      name?: string;
      description?: string;
      imageUrl?: string;
      url?: string;
    }
  ) => {
    if (!user) throw new Error("Not authenticated");
    return updateOwnedItem(user.uid, itemId, data);
  };
}

// Secret Santa hooks
export function useCreateSecretSantaGame() {
  const { user } = useAuth();
  return async (
    familyId: FirestoreId,
    name?: string,
    gameMode: "secret-santa" | "bad-santa" = "secret-santa",
    budget?: number,
    manualSpendingAmounts?: number[]
  ) => {
    if (!user) throw new Error("Not authenticated");
    return createSecretSantaGame(user.uid, familyId, name, gameMode, budget, manualSpendingAmounts);
  };
}

export function useStartSecretSantaGame() {
  const { user } = useAuth();
  return async (gameId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return startSecretSantaGame(user.uid, gameId);
  };
}

export function useCompleteSecretSantaGame() {
  const { user } = useAuth();
  return async (gameId: FirestoreId) => {
    if (!user) throw new Error("Not authenticated");
    return completeSecretSantaGame(user.uid, gameId);
  };
}

export function useSecretSantaGames(familyId: FirestoreId | null) {
  const [games, setGames] = useState<SecretSantaGame[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!familyId) {
      setGames([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = getSecretSantaGames(familyId, (data) => {
      setGames(data);
      setLoading(false);
    });

    return unsubscribe;
  }, [familyId]);

  return { games, loading };
}

export function useSecretSantaAssignment(familyId: FirestoreId | null) {
  const { user } = useAuth();
  const [assignment, setAssignment] = useState<
    | {
        assignedTo: FirestoreId;
        assignedToName: string;
        assignedToImageUrl?: string;
        spendingAmount?: undefined;
      }
    | {
        spendingAmount: number;
        assignedTo?: undefined;
        assignedToName?: undefined;
        assignedToImageUrl?: undefined;
      }
    | null
  >(null);
  const [loading, setLoading] = useState(true);

  // Also subscribe to secret santa games to refresh assignment when active game changes
  const { games } = useSecretSantaGames(familyId);
  const activeGameId = games.find((g) => g.status === "active")?.id || null;

  useEffect(() => {
    if (!familyId || !user) {
      setAssignment(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    getSecretSantaAssignment(user.uid, familyId)
      .then((result) => {
        setAssignment(result);
        setLoading(false);
      })
      .catch(() => {
        setAssignment(null);
        setLoading(false);
      });
  }, [familyId, user, activeGameId]); // Refresh when active game changes

  return { assignment, loading };
}
