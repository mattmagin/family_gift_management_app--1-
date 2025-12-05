import { db, FirestoreId, timestampToNumber, numberToTimestamp } from "./firebase";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  addDoc,
  onSnapshot,
  Timestamp,
  QuerySnapshot,
  DocumentData,
  writeBatch,
} from "firebase/firestore";

// Re-export FirestoreId for convenience
export type { FirestoreId };

// Types
export interface Family {
  id: FirestoreId;
  name: string;
  inviteCode: string;
  password?: string;
  createdBy: FirestoreId;
  createdAt: number;
}

export interface FamilyMember {
  id: FirestoreId;
  familyId: FirestoreId;
  userId: FirestoreId;
  role: "admin" | "member";
}

export interface OwnedItem {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  url?: string;
  createdAt: number;
}

export interface UserProfile {
  id: FirestoreId;
  userId: FirestoreId;
  displayName?: string;
  birthday?: string;
  favoriteColor?: string;
  interests?: string;
  theme?: "light" | "dark";
  profileImageUrl?: string;
  isProfileComplete?: boolean;
  partnerId?: FirestoreId;
  ownedItems?: OwnedItem[];
}

export interface Gift {
  id: FirestoreId;
  name: string;
  description?: string;
  url?: string;
  price?: string;
  imageUrl?: string;
  ownerId: FirestoreId;
  familyId?: FirestoreId; // Legacy support
  sharedWithFamilies?: FirestoreId[];
  giftListId?: FirestoreId; // Legacy support
  isRemoved: boolean;
  removedAt?: number;
  createdAt: number;
  isShared?: boolean; // Shared with partner
}

export interface GiftPurchase {
  id: FirestoreId;
  giftId: FirestoreId;
  purchasedBy: FirestoreId;
  notes?: string;
  createdAt: number;
}

export interface SecretSantaGame {
  id: FirestoreId;
  familyId: FirestoreId;
  createdBy: FirestoreId;
  createdAt: number;
  status: "pending" | "active" | "completed";
  gameMode?: "secret-santa" | "bad-santa"; // Game mode type (optional for backward compatibility)
  assignments: Record<FirestoreId, FirestoreId | number>; // Map of giver -> receiver (secret santa) or giver -> spending amount (bad santa)
  budget?: number; // Total budget amount (bad santa mode only)
  manualSpendingAmounts?: number[]; // Manually defined spending amounts for bad santa (if provided, these are used instead of random distribution)
  year?: number;
  name?: string; // Optional name for the game (e.g., "Christmas 2024")
}

// Helper function to convert Firestore document to typed object
function docToData<T extends { id: string }>(docSnap: DocumentData, idField: string = "id"): T {
  const data = docSnap.data();
  const result = {
    ...data,
    [idField]: docSnap.id,
    createdAt: timestampToNumber(data.createdAt),
    removedAt: timestampToNumber(data.removedAt),
  } as T;
  
  // Handle ownedItems array if present (convert timestamps in items)
  if (data.ownedItems && Array.isArray(data.ownedItems)) {
    (result as any).ownedItems = data.ownedItems.map((item: any) => ({
      ...item,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : timestampToNumber(item.createdAt) || Date.now(),
    }));
  }
  
  // Handle SecretSantaGame assignments (keep as Record)
  if (data.assignments && typeof data.assignments === 'object') {
    (result as any).assignments = data.assignments;
  }
  
  return result;
}

// ============ FAMILIES ============

function generateInviteCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export async function createFamily(userId: FirestoreId, name: string, password: string): Promise<FirestoreId> {
  if (!name || !name.trim()) {
    throw new Error("Family name is required");
  }
  if (!password || !password.trim()) {
    throw new Error("Family password is required");
  }

  // Check if user already has 5 families (max limit)
  const userFamiliesQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));
  const userFamiliesSnapshot = await getDocs(userFamiliesQuery);

  if (userFamiliesSnapshot.size >= 5) {
    throw new Error("You can only be a member of up to 5 families");
  }

  // Generate unique invite code
  let inviteCode: string;
  let existingFamily;
  do {
    inviteCode = generateInviteCode();
    const q = query(collection(db, "families"), where("inviteCode", "==", inviteCode));
    const snapshot = await getDocs(q);
    existingFamily = !snapshot.empty;
  } while (existingFamily);

  const familyData = {
    name: name.trim(),
    inviteCode,
    password: password.trim(),
    createdBy: userId,
    createdAt: Timestamp.now(),
  };

  const familyRef = await addDoc(collection(db, "families"), familyData);
  const familyId = familyRef.id;

  // Add creator as admin member
  await addDoc(collection(db, "familyMembers"), {
    familyId,
    userId,
    role: "admin",
  });

  return familyId;
}

export async function joinFamily(userId: FirestoreId, inviteCode: string, password: string): Promise<FirestoreId> {
  const q = query(collection(db, "families"), where("inviteCode", "==", inviteCode.toUpperCase()));
  const snapshot = await getDocs(q);

  if (snapshot.empty) {
    throw new Error("Invalid invite code");
  }

  const familyDoc = snapshot.docs[0];
  const family = familyDoc.data() as Family;

  if (family.password && family.password !== password) {
    throw new Error("Incorrect family password");
  }

  // Check if user is already a member
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyDoc.id),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (!memberSnapshot.empty) {
    throw new Error("You are already a member of this family");
  }

  // Check if user already has 5 families (max limit)
  const userFamiliesQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));
  const userFamiliesSnapshot = await getDocs(userFamiliesQuery);

  if (userFamiliesSnapshot.size >= 5) {
    throw new Error("You can only be a member of up to 5 families");
  }

  await addDoc(collection(db, "familyMembers"), {
    familyId: familyDoc.id,
    userId,
    role: "member",
  });

  return familyDoc.id;
}

export async function leaveFamily(userId: FirestoreId, familyId: FirestoreId): Promise<void> {
  // Find the familyMembers document for this user and family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("You are not a member of this family");
  }

  const memberDoc = memberSnapshot.docs[0];
  const memberData = memberDoc.data();

  // If user is an admin, check if there are other admins
  if (memberData.role === "admin") {
    const allMembersQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));
    const allMembersSnapshot = await getDocs(allMembersQuery);

    const adminCount = allMembersSnapshot.docs.filter((doc) => doc.data().role === "admin").length;

    if (adminCount <= 1) {
      throw new Error("Cannot leave family as the last admin. Please transfer admin role to another member first.");
    }
  }

  // Delete the familyMembers document
  await deleteDoc(memberDoc.ref);
}

export async function removeFamilyMember(
  adminUserId: FirestoreId,
  familyId: FirestoreId,
  memberId: FirestoreId
): Promise<void> {
  // Verify admin is a member of the family and is an admin
  const adminMemberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", adminUserId)
  );
  const adminMemberSnapshot = await getDocs(adminMemberQuery);

  if (adminMemberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const adminMemberData = adminMemberSnapshot.docs[0].data();
  if (adminMemberData.role !== "admin") {
    throw new Error("Only admins can remove members from the family");
  }

  // Get the member document to remove
  const memberDoc = await getDoc(doc(db, "familyMembers", memberId));
  if (!memberDoc.exists()) {
    throw new Error("Member not found");
  }

  const memberData = memberDoc.data();
  if (memberData.familyId !== familyId) {
    throw new Error("Member does not belong to this family");
  }

  // Prevent removing yourself (use leaveFamily instead)
  if (memberData.userId === adminUserId) {
    throw new Error("Cannot remove yourself. Use 'Leave Family' instead.");
  }

  // If removing an admin, check that there's at least one other admin
  if (memberData.role === "admin") {
    const allMembersQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));
    const allMembersSnapshot = await getDocs(allMembersQuery);

    const adminCount = allMembersSnapshot.docs.filter((doc) => doc.data().role === "admin").length;

    if (adminCount <= 1) {
      throw new Error("Cannot remove the last admin. At least one admin is required.");
    }
  }

  // Delete the member document
  await deleteDoc(memberDoc.ref);
}

export function getUserFamilies(
  userId: FirestoreId,
  callback: (families: (Family & { role: "admin" | "member" })[]) => void
): () => void {
  const memberQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));

  return onSnapshot(memberQuery, (memberSnapshot) => {
    void (async () => {
      const familyPromises = memberSnapshot.docs.map(async (memberDoc) => {
        const memberData = memberDoc.data();
        const familyDoc = await getDoc(doc(db, "families", memberData.familyId));
        if (!familyDoc.exists()) {
          return null;
        }
        return {
          ...docToData<Family>(familyDoc, "id"),
          role: memberData.role as "admin" | "member",
        };
      });

      const families = (await Promise.all(familyPromises)).filter((f) => f !== null) as (Family & {
        role: "admin" | "member";
      })[];
      callback(families);
    })();
  });
}

// Helper to sync user data to Firestore
export async function syncUserData(userId: FirestoreId, email: string, displayName?: string): Promise<void> {
  const userRef = doc(db, "users", userId);
  const userDoc = await getDoc(userRef);

  if (!userDoc.exists()) {
    await setDoc(userRef, {
      email,
      name: displayName || email,
      createdAt: Timestamp.now(),
    });
  } else {
    // Update if name changed
    const existingData = userDoc.data();
    if (displayName && existingData.name !== displayName) {
      await updateDoc(userRef, {
        name: displayName,
        email, // Update email in case it changed
      });
    }
  }
}

export function getFamilyMembers(
  familyId: FirestoreId,
  callback: (members: (FamilyMember & { name?: string; email?: string; profileImageUrl?: string })[]) => void
): () => void {
  const memberQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));

  return onSnapshot(memberQuery, (memberSnapshot) => {
    void (async () => {
      const memberPromises = memberSnapshot.docs.map(async (memberDoc) => {
        const memberData = docToData<FamilyMember>(memberDoc, "id");

        // Get user data
        let userName: string | undefined;
        let userEmail: string | undefined;

        try {
          const userDoc = await getDoc(doc(db, "users", memberData.userId));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            userName = userData.name;
            userEmail = userData.email;
          }
        } catch (_error) {
          // If user doc doesn't exist, continue without it
        }

        // Try to get user profile for display name and image (preferred)
        let profileImageUrl: string | undefined;
        try {
          const profileDoc = await getDoc(doc(db, "userProfiles", memberData.userId));
          if (profileDoc.exists()) {
            const profile = profileDoc.data() as UserProfile;
            if (profile.displayName) {
              userName = profile.displayName;
            }
            if (profile.profileImageUrl) {
              profileImageUrl = profile.profileImageUrl;
            }
          }
        } catch (_error) {
          // If profile doesn't exist, continue without it
        }

        return {
          ...memberData,
          name: userName,
          email: userEmail,
          profileImageUrl,
        };
      });

      const members = await Promise.all(memberPromises);
      callback(members);
    })();
  });
}

export function getAllUserFamilyMembers(
  userId: FirestoreId,
  callback: (
    members: (FamilyMember & {
      name?: string;
      email?: string;
      profileImageUrl?: string;
      partnerId?: FirestoreId | null;
    })[]
  ) => void
): () => void {
  const memberQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));
  const profileUnsubscribes = new Map<FirestoreId, () => void>();
  let familyMemberUnsubscribe: (() => void) | null = null;

  // Store members map at module level so profile subscriptions can access it
  const allMembersMap = new Map<
    FirestoreId,
    FamilyMember & { name?: string; email?: string; profileImageUrl?: string; partnerId?: FirestoreId | null }
  >();

  const triggerCallback = () => {
    callback(Array.from(allMembersMap.values()));
  };

  const updateMembers = async (familyIds: FirestoreId[]) => {
    // Track which user IDs we need to subscribe to
    const userIdsToSubscribe = new Set<FirestoreId>();

    // Clear existing members and rebuild
    allMembersMap.clear();

    for (const familyId of familyIds) {
      const familyMemberQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));
      const familyMemberSnapshot = await getDocs(familyMemberQuery);

      const memberPromises = familyMemberSnapshot.docs.map(async (memberDoc) => {
        const memberData = docToData<FamilyMember>(memberDoc, "id");

        // Skip the current user
        if (memberData.userId === userId) {
          return null;
        }

        userIdsToSubscribe.add(memberData.userId);

        // Get user data
        let userName: string | undefined;
        let userEmail: string | undefined;

        try {
          const userDoc = await getDoc(doc(db, "users", memberData.userId));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            userName = userData.name;
            userEmail = userData.email;
          }
        } catch (_error) {
          // If user doc doesn't exist, continue without it
        }

        // Try to get user profile for display name, image, and partnerId (preferred)
        let profileImageUrl: string | undefined;
        let partnerId: FirestoreId | null | undefined;
        try {
          const profileDoc = await getDoc(doc(db, "userProfiles", memberData.userId));
          if (profileDoc.exists()) {
            const profile = profileDoc.data() as UserProfile;
            if (profile.displayName) {
              userName = profile.displayName;
            }
            if (profile.profileImageUrl) {
              profileImageUrl = profile.profileImageUrl;
            }
            if (profile.partnerId !== undefined) {
              partnerId = profile.partnerId || null;
            }
          }
        } catch (_error) {
          // If profile doesn't exist, continue without it
        }

        return {
          ...memberData,
          name: userName,
          email: userEmail,
          profileImageUrl,
          partnerId,
        };
      });

      const members = await Promise.all(memberPromises);
      // Add to map (will deduplicate by userId)
      members.forEach((member) => {
        if (member) {
          allMembersMap.set(member.userId, member);
        }
      });
    }

    // Subscribe to profile changes for all family members
    userIdsToSubscribe.forEach((memberUserId) => {
      if (!profileUnsubscribes.has(memberUserId)) {
        const unsubscribe = subscribeToUserProfile(memberUserId, (profile) => {
          // When a profile changes, update the member data and trigger callback
          const member = allMembersMap.get(memberUserId);
          if (member) {
            if (profile) {
              if (profile.displayName) {
                member.name = profile.displayName;
              }
              if (profile.profileImageUrl) {
                member.profileImageUrl = profile.profileImageUrl;
              }
              if (profile.partnerId !== undefined) {
                member.partnerId = profile.partnerId || null;
              }
            } else {
              // Profile was deleted, clear profile-related fields
              member.name = undefined;
              member.profileImageUrl = undefined;
              member.partnerId = undefined;
            }
            // Trigger callback with updated members
            triggerCallback();
          }
        });
        profileUnsubscribes.set(memberUserId, unsubscribe);
      }
    });

    // Unsubscribe from profiles that are no longer in the family
    const currentUserIds = new Set(userIdsToSubscribe);
    profileUnsubscribes.forEach((unsubscribe, memberUserId) => {
      if (!currentUserIds.has(memberUserId)) {
        unsubscribe();
        profileUnsubscribes.delete(memberUserId);
      }
    });

    triggerCallback();
  };

  familyMemberUnsubscribe = onSnapshot(memberQuery, (memberSnapshot) => {
    void (async () => {
      // Get all family IDs the user belongs to
      const familyIds = memberSnapshot.docs.map((doc) => doc.data().familyId);
      await updateMembers(familyIds);
    })();
  });

  return () => {
    if (familyMemberUnsubscribe) {
      familyMemberUnsubscribe();
    }
    // Unsubscribe from all profile subscriptions
    profileUnsubscribes.forEach((unsubscribe) => unsubscribe());
    profileUnsubscribes.clear();
    allMembersMap.clear();
  };
}

export async function getFamilyPassword(userId: FirestoreId, familyId: FirestoreId): Promise<string | null> {
  // Verify user is an admin
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can view the family password");
  }

  const familyDoc = await getDoc(doc(db, "families", familyId));
  if (!familyDoc.exists()) {
    return null;
  }

  const family = familyDoc.data() as Family;
  return family.password || null;
}

export async function updateFamilyPassword(
  userId: FirestoreId,
  familyId: FirestoreId,
  newPassword: string
): Promise<void> {
  // Verify user is an admin
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can update the family password");
  }

  await updateDoc(doc(db, "families", familyId), {
    password: newPassword,
  });
}

export async function updateFamily(
  userId: FirestoreId,
  familyId: FirestoreId,
  data: {
    name?: string;
    password?: string;
    profileImageUrl?: string;
  }
): Promise<void> {
  // Verify user is an admin
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can update family details");
  }

  const updateData: Record<string, any> = {};

  if (data.name !== undefined) {
    if (!data.name || !data.name.trim()) {
      throw new Error("Family name cannot be empty");
    }
    updateData.name = data.name.trim();
  }

  if (data.password !== undefined) {
    if (!data.password || !data.password.trim()) {
      throw new Error("Family password cannot be empty");
    }
    updateData.password = data.password.trim();
  }

  if (data.profileImageUrl !== undefined) {
    updateData.profileImageUrl = data.profileImageUrl;
  }

  if (Object.keys(updateData).length === 0) {
    return; // Nothing to update
  }

  await updateDoc(doc(db, "families", familyId), updateData);
}

export async function updateMemberRole(
  userId: FirestoreId,
  familyId: FirestoreId,
  memberId: FirestoreId,
  newRole: "admin" | "member"
): Promise<void> {
  // Verify user is a member of the family
  const userMemberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const userMemberSnapshot = await getDocs(userMemberQuery);

  if (userMemberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const userMemberData = userMemberSnapshot.docs[0].data();
  const isUserAdmin = userMemberData.role === "admin";

  // Get the member document to update
  const memberDoc = await getDoc(doc(db, "familyMembers", memberId));
  if (!memberDoc.exists()) {
    throw new Error("Member not found");
  }

  const memberData = memberDoc.data();
  if (memberData.familyId !== familyId) {
    throw new Error("Member does not belong to this family");
  }

  // Check permissions: admins can change any role, members can only change their own
  const isChangingOwnRole = memberData.userId === userId;
  if (!isUserAdmin && !isChangingOwnRole) {
    throw new Error("Only admins can update other members' roles");
  }

  // If changing from admin to member, check that there's at least one other admin
  if (memberData.role === "admin" && newRole === "member") {
    const allMembersQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));
    const allMembersSnapshot = await getDocs(allMembersQuery);

    const adminCount = allMembersSnapshot.docs.filter((doc) => doc.data().role === "admin").length;

    if (adminCount <= 1) {
      throw new Error("Cannot remove the last admin. At least one admin is required.");
    }
  }

  // Update the member's role
  await updateDoc(doc(db, "familyMembers", memberId), {
    role: newRole,
  });
}

// ============ USER PROFILES ============

export function getUserProfile(
  currentUserId: FirestoreId,
  targetUserId?: FirestoreId
): Promise<{ user: { id: string; name?: string; email?: string }; profile: UserProfile | null } | null> {
  const userId = targetUserId || currentUserId;

  // If requesting another user's profile, verify they're in the same family
  if (userId !== currentUserId) {
    // This check would need to be done separately
    // For now, we'll allow it and handle authorization in the component
  }

  return getDoc(doc(db, "userProfiles", userId)).then((profileDoc) => {
    if (!profileDoc.exists()) {
      return {
        user: { id: userId },
        profile: null,
      };
    }

    return {
      user: { id: userId },
      profile: docToData<UserProfile>(profileDoc, "id"),
    };
  });
}

export function subscribeToUserProfile(
  userId: FirestoreId,
  callback: (profile: UserProfile | null) => void
): () => void {
  return onSnapshot(doc(db, "userProfiles", userId), (docSnap) => {
    if (docSnap.exists()) {
      callback(docToData<UserProfile>(docSnap, "id"));
    } else {
      callback(null);
    }
  });
}

export async function updateProfile(
  userId: FirestoreId,
  data: {
    displayName?: string;
    birthday?: string;
    favoriteColor?: string;
    interests?: string;
    theme?: "light" | "dark";
    profileImageUrl?: string;
    isProfileComplete?: boolean;
    partnerId?: FirestoreId | null;
  }
): Promise<void> {
  const profileRef = doc(db, "userProfiles", userId);
  const profileDoc = await getDoc(profileRef);

  // Build profile data object, only including fields that are not undefined
  const profileData: Record<string, any> = {
    userId,
  };

  // Only add fields that are not undefined
  // Empty strings are valid and will clear the field
  if (data.displayName !== undefined) {
    profileData.displayName = data.displayName;
  }
  if (data.birthday !== undefined) {
    profileData.birthday = data.birthday;
  }
  if (data.favoriteColor !== undefined) {
    profileData.favoriteColor = data.favoriteColor;
  }
  if (data.interests !== undefined) {
    profileData.interests = data.interests;
  }
  if (data.theme !== undefined) {
    profileData.theme = data.theme;
  }
  if (data.profileImageUrl !== undefined) {
    profileData.profileImageUrl = data.profileImageUrl;
  }
  if (data.isProfileComplete !== undefined) {
    profileData.isProfileComplete = data.isProfileComplete;
  } else if (!profileDoc.exists()) {
    // Only set default for new profiles
    profileData.isProfileComplete = true;
  }

  // Handle bidirectional partner relationship updates
  const oldPartnerId = profileDoc.exists()
    ? (profileDoc.data().partnerId as FirestoreId | null | undefined)
    : undefined;
  // Normalize: undefined means no partner, null means no partner
  const normalizedOldPartnerId = oldPartnerId || null;
  const newPartnerId = data.partnerId !== undefined ? data.partnerId || null : undefined;

  if (data.partnerId !== undefined) {
    // null means remove partner, undefined means don't change
    profileData.partnerId = data.partnerId || null;
  }

  // Ensure we never send undefined values to Firestore
  Object.keys(profileData).forEach((key) => {
    if (profileData[key] === undefined) {
      delete profileData[key];
    }
  });

  // If partner relationship is changing, update both profiles atomically using a batch
  if (data.partnerId !== undefined && normalizedOldPartnerId !== newPartnerId) {
    const batch = writeBatch(db);

    // Update current user's profile
    if (profileDoc.exists()) {
      batch.update(profileRef, profileData);
    } else {
      batch.set(profileRef, profileData);
    }

    // Remove old partner relationship if exists
    if (normalizedOldPartnerId) {
      const oldPartnerRef = doc(db, "userProfiles", normalizedOldPartnerId);
      const oldPartnerDoc = await getDoc(oldPartnerRef);
      // Only remove if the old partner still has this user as their partner
      if (oldPartnerDoc.exists() && oldPartnerDoc.data().partnerId === userId) {
        batch.update(oldPartnerRef, { partnerId: null });
      }
    }

    // Set new partner relationship if exists
    if (newPartnerId) {
      const newPartnerRef = doc(db, "userProfiles", newPartnerId);
      const newPartnerDoc = await getDoc(newPartnerRef);
      if (newPartnerDoc.exists()) {
        // Update existing partner's profile
        batch.update(newPartnerRef, { partnerId: userId });
      } else {
        // Create partner's profile if it doesn't exist
        batch.set(newPartnerRef, { userId: newPartnerId, partnerId: userId });
      }
    }

    // Commit all updates atomically
    await batch.commit();

    // If removing a partner, unshare all shared gifts for both users
    if (!newPartnerId && normalizedOldPartnerId) {
      await unshareGiftsForUser(userId);
      await unshareGiftsForUser(normalizedOldPartnerId);
    }
  } else {
    // No partner change, just update the profile normally
    if (profileDoc.exists()) {
      await updateDoc(profileRef, profileData);
    } else {
      await setDoc(profileRef, profileData);
    }
  }
}

/**
 * Unshare all gifts that are shared with a partner for a given user
 */
async function unshareGiftsForUser(userId: FirestoreId): Promise<void> {
  // Query all gifts owned by this user
  const giftsQuery = query(collection(db, "gifts"), where("ownerId", "==", userId));
  const giftsSnapshot = await getDocs(giftsQuery);

  // Filter for gifts that are shared and not removed
  const sharedGifts = giftsSnapshot.docs.filter((doc) => {
    const gift = doc.data() as Gift;
    return gift.isShared === true && !gift.isRemoved;
  });

  // Update all shared gifts to unshare them
  // Firestore batch limit is 500, so we need to batch in chunks if needed
  const BATCH_SIZE = 500;
  for (let i = 0; i < sharedGifts.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    const chunk = sharedGifts.slice(i, i + BATCH_SIZE);
    chunk.forEach((giftDoc) => {
      batch.update(giftDoc.ref, { isShared: null });
    });
    await batch.commit();
  }
}

export async function checkProfileComplete(userId: FirestoreId): Promise<boolean> {
  const profileDoc = await getDoc(doc(db, "userProfiles", userId));
  if (!profileDoc.exists()) {
    return false;
  }
  const profile = profileDoc.data() as UserProfile;
  return profile.isProfileComplete ?? false;
}

// ============ OWNED ITEMS ============

export async function addOwnedItem(
  userId: FirestoreId,
  data: {
    name: string;
    description?: string;
    imageUrl?: string;
    url?: string;
  }
): Promise<string> {
  if (!data.name || !data.name.trim()) {
    throw new Error("Item name is required");
  }

  const profileRef = doc(db, "userProfiles", userId);
  const profileDoc = await getDoc(profileRef);

  const newItem: OwnedItem = {
    id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    name: data.name.trim(),
    description: data.description?.trim() || undefined,
    imageUrl: data.imageUrl?.trim() || undefined,
    url: data.url?.trim() || undefined,
    createdAt: Date.now(),
  };

  const existingItems: OwnedItem[] = profileDoc.exists()
    ? (profileDoc.data().ownedItems || []).map((item: any) => {
        const mappedItem: OwnedItem = {
          id: item.id,
          name: item.name,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : (timestampToNumber(item.createdAt) || Date.now()),
        };
        // Only include optional fields if they exist and are not undefined
        if (item.description !== undefined && item.description !== null) {
          mappedItem.description = item.description;
        }
        if (item.imageUrl !== undefined && item.imageUrl !== null) {
          mappedItem.imageUrl = item.imageUrl;
        }
        if (item.url !== undefined && item.url !== null) {
          mappedItem.url = item.url;
        }
        return mappedItem;
      })
    : [];

  const updatedItems = [...existingItems, newItem];

  // Clean up undefined values from items before saving to Firestore
  const cleanedItems = updatedItems.map((item) => {
    const cleaned: any = {
      id: item.id,
      name: item.name,
      createdAt: item.createdAt,
    };
    if (item.description !== undefined && item.description !== null) {
      cleaned.description = item.description;
    }
    if (item.imageUrl !== undefined && item.imageUrl !== null) {
      cleaned.imageUrl = item.imageUrl;
    }
    if (item.url !== undefined && item.url !== null) {
      cleaned.url = item.url;
    }
    return cleaned;
  });

  try {
    // Use the same pattern as updateProfile: setDoc for create, updateDoc for update
    if (profileDoc.exists()) {
      await updateDoc(profileRef, { ownedItems: cleanedItems });
    } else {
      // Create profile document - Firestore rules allow owners to create their profile
      await setDoc(profileRef, { userId, ownedItems: cleanedItems });
    }
  } catch (error) {
    console.error("Error in addOwnedItem:", error);
    console.error("Profile exists:", profileDoc.exists());
    console.error("User ID:", userId);
    throw error;
  }

  return newItem.id;
}

export async function removeOwnedItem(userId: FirestoreId, itemId: string): Promise<void> {
  const profileRef = doc(db, "userProfiles", userId);
  const profileDoc = await getDoc(profileRef);

  if (!profileDoc.exists()) {
    throw new Error("Profile not found");
  }

  const existingItems: OwnedItem[] = (profileDoc.data().ownedItems || []).map((item: any) => {
    const mappedItem: OwnedItem = {
      id: item.id,
      name: item.name,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : (timestampToNumber(item.createdAt) || Date.now()),
    };
    if (item.description !== undefined && item.description !== null) {
      mappedItem.description = item.description;
    }
    if (item.imageUrl !== undefined && item.imageUrl !== null) {
      mappedItem.imageUrl = item.imageUrl;
    }
    if (item.url !== undefined && item.url !== null) {
      mappedItem.url = item.url;
    }
    return mappedItem;
  });

  const updatedItems = existingItems.filter((item) => item.id !== itemId);

  // Clean up undefined values before saving
  const cleanedItems = updatedItems.map((item) => {
    const cleaned: any = {
      id: item.id,
      name: item.name,
      createdAt: item.createdAt,
    };
    if (item.description !== undefined && item.description !== null) {
      cleaned.description = item.description;
    }
    if (item.imageUrl !== undefined && item.imageUrl !== null) {
      cleaned.imageUrl = item.imageUrl;
    }
    if (item.url !== undefined && item.url !== null) {
      cleaned.url = item.url;
    }
    return cleaned;
  });

  await updateDoc(profileRef, { ownedItems: cleanedItems });
}

export async function updateOwnedItem(
  userId: FirestoreId,
  itemId: string,
  data: {
    name?: string;
    description?: string;
    imageUrl?: string;
    url?: string;
  }
): Promise<void> {
  const profileRef = doc(db, "userProfiles", userId);
  const profileDoc = await getDoc(profileRef);

  if (!profileDoc.exists()) {
    throw new Error("Profile not found");
  }

  const existingItems: OwnedItem[] = (profileDoc.data().ownedItems || []).map((item: any) => {
    const mappedItem: OwnedItem = {
      id: item.id,
      name: item.name,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : (timestampToNumber(item.createdAt) || Date.now()),
    };
    if (item.description !== undefined && item.description !== null) {
      mappedItem.description = item.description;
    }
    if (item.imageUrl !== undefined && item.imageUrl !== null) {
      mappedItem.imageUrl = item.imageUrl;
    }
    if (item.url !== undefined && item.url !== null) {
      mappedItem.url = item.url;
    }
    return mappedItem;
  });

  const itemIndex = existingItems.findIndex((item) => item.id === itemId);
  if (itemIndex === -1) {
    throw new Error("Owned item not found");
  }

  const updatedItems = [...existingItems];
  const currentItem = updatedItems[itemIndex];
  
  // Update the item, only including fields that are provided
  updatedItems[itemIndex] = {
    id: currentItem.id,
    name: data.name !== undefined ? data.name.trim() : currentItem.name,
    createdAt: currentItem.createdAt,
  };
  
  // Only set optional fields if they're provided (even if empty string, convert to undefined/null for removal)
  if (data.description !== undefined) {
    const trimmedDesc = data.description.trim();
    if (trimmedDesc) {
      updatedItems[itemIndex].description = trimmedDesc;
    }
    // If empty string, don't include description field (removes it)
  } else if (currentItem.description !== undefined) {
    updatedItems[itemIndex].description = currentItem.description;
  }
  
  if (data.imageUrl !== undefined) {
    const trimmedImg = data.imageUrl.trim();
    if (trimmedImg) {
      updatedItems[itemIndex].imageUrl = trimmedImg;
    }
    // If empty string, don't include imageUrl field (removes it)
  } else if (currentItem.imageUrl !== undefined) {
    updatedItems[itemIndex].imageUrl = currentItem.imageUrl;
  }
  
  if (data.url !== undefined) {
    const trimmedUrl = data.url.trim();
    if (trimmedUrl) {
      updatedItems[itemIndex].url = trimmedUrl;
    }
    // If empty string, don't include url field (removes it)
  } else if (currentItem.url !== undefined) {
    updatedItems[itemIndex].url = currentItem.url;
  }

  // Clean up undefined values before saving
  const cleanedItems = updatedItems.map((item) => {
    const cleaned: any = {
      id: item.id,
      name: item.name,
      createdAt: item.createdAt,
    };
    if (item.description !== undefined && item.description !== null) {
      cleaned.description = item.description;
    }
    if (item.imageUrl !== undefined && item.imageUrl !== null) {
      cleaned.imageUrl = item.imageUrl;
    }
    if (item.url !== undefined && item.url !== null) {
      cleaned.url = item.url;
    }
    return cleaned;
  });

  await updateDoc(profileRef, { ownedItems: cleanedItems });
}

// ============ GIFTS ============

export async function addGift(
  userId: FirestoreId,
  data: {
    name: string;
    description?: string;
    url?: string;
    price?: string;
    imageUrl?: string;
    sharedWithFamilies: FirestoreId[];
    isShared?: boolean;
  }
): Promise<FirestoreId> {
  // Verify user is a member of all specified families
  for (const familyId of data.sharedWithFamilies) {
    const memberQuery = query(
      collection(db, "familyMembers"),
      where("familyId", "==", familyId),
      where("userId", "==", userId)
    );
    const memberSnapshot = await getDocs(memberQuery);
    if (memberSnapshot.empty) {
      throw new Error("Not a member of one or more specified families");
    }
  }

  const giftData: Record<string, any> = {
    name: data.name,
    ownerId: userId,
    sharedWithFamilies: data.sharedWithFamilies,
    isRemoved: false,
    createdAt: Timestamp.now(),
  };

  // Only include optional fields if they are defined (not undefined)
  if (data.description !== undefined) {
    giftData.description = data.description || null;
  }
  if (data.url !== undefined) {
    giftData.url = data.url || null;
  }
  if (data.price !== undefined) {
    giftData.price = data.price || null;
  }
  if (data.imageUrl !== undefined) {
    giftData.imageUrl = data.imageUrl || null;
  }

  // Only include isShared if it's explicitly set to true
  if (data.isShared === true) {
    giftData.isShared = true;
  }

  const giftRef = await addDoc(collection(db, "gifts"), giftData);
  return giftRef.id;
}

export async function removeGift(userId: FirestoreId, giftId: FirestoreId): Promise<void> {
  const giftDoc = await getDoc(doc(db, "gifts", giftId));
  if (!giftDoc.exists()) {
    throw new Error("Gift not found");
  }

  const gift = giftDoc.data() as Gift;
  if (gift.ownerId !== userId) {
    throw new Error("Not authorized to remove this gift");
  }

  await updateDoc(doc(db, "gifts", giftId), {
    isRemoved: true,
    removedAt: Timestamp.now(),
  });
}

export async function updateGift(
  userId: FirestoreId,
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
): Promise<void> {
  const giftDoc = await getDoc(doc(db, "gifts", giftId));
  if (!giftDoc.exists()) {
    throw new Error("Gift not found");
  }

  const gift = giftDoc.data() as Gift;
  if (gift.ownerId !== userId) {
    throw new Error("Not authorized to update this gift");
  }

  // Verify user is a member of all specified families if sharedWithFamilies is provided
  if (data.sharedWithFamilies && data.sharedWithFamilies.length > 0) {
    for (const familyId of data.sharedWithFamilies) {
      const memberQuery = query(
        collection(db, "familyMembers"),
        where("familyId", "==", familyId),
        where("userId", "==", userId)
      );
      const memberSnapshot = await getDocs(memberQuery);
      if (memberSnapshot.empty) {
        throw new Error("Not a member of one or more specified families");
      }
    }
  }

  const updateData: Record<string, any> = {};

  if (data.name !== undefined) {
    updateData.name = data.name;
  }
  if (data.description !== undefined) {
    updateData.description = data.description || null;
  }
  if (data.url !== undefined) {
    updateData.url = data.url || null;
  }
  if (data.price !== undefined) {
    updateData.price = data.price || null;
  }
  if (data.imageUrl !== undefined) {
    updateData.imageUrl = data.imageUrl || null;
  }
  if (data.sharedWithFamilies !== undefined) {
    updateData.sharedWithFamilies = data.sharedWithFamilies;
  }
  if (data.isShared !== undefined) {
    // Explicitly set to false to unset, or true to set
    updateData.isShared = data.isShared ? true : null;
  }

  await updateDoc(doc(db, "gifts", giftId), updateData);
}

export function getUserGifts(
  currentUserId: FirestoreId,
  userId: FirestoreId,
  familyId: FirestoreId,
  callback: (gifts: (Gift & { isPurchased: boolean; purchasedBy: string | null; isOwner: boolean })[]) => void
): () => void {
  // Verify current user is a member of this family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", currentUserId)
  );

  let unsubscribeGifts: (() => void) | null = null;
  let unsubscribePartnerGifts: (() => void) | null = null;
  const giftQuery = query(collection(db, "gifts"), where("ownerId", "==", userId));

  // Get user's profile to find partner ID for shared gifts
  let partnerId: FirestoreId | null | undefined = undefined;
  let profileUnsubscribe: (() => void) | null = null;

  const loadGiftsWithPurchaseInfo = async (giftSnapshot: QuerySnapshot) => {
    // Filter gifts that are shared with this family and not removed
    const normalizedFamilyId = String(familyId);
    const ownGifts = giftSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));

    // Get partner's shared gifts if viewing someone else's wishlist and they have a partner
    let partnerSharedGifts: Gift[] = [];
    if (userId !== currentUserId && partnerId) {
      try {
        const partnerGiftsSnapshot = await getDocs(
          query(
            collection(db, "gifts"),
            where("ownerId", "==", partnerId),
            where("isShared", "==", true)
          )
        );
        partnerSharedGifts = partnerGiftsSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));
      } catch (error) {
        console.error("Error fetching partner shared gifts:", error);
      }
    }

    // Combine own gifts and partner's shared gifts
    const allGifts = [...ownGifts, ...partnerSharedGifts];

    // Verify that the gift owner (userId) is also a member of this family
    // This ensures we only show gifts from family members
    const ownerMemberQuery = query(
      collection(db, "familyMembers"),
      where("familyId", "==", familyId),
      where("userId", "==", userId)
    );
    const ownerMemberSnapshot = await getDocs(ownerMemberQuery);
    const isOwnerInFamily = !ownerMemberSnapshot.empty;

    const gifts = allGifts.filter((gift) => {
      // Skip removed gifts
      if (gift.isRemoved) {
        return false;
      }

      // Normalize all IDs to strings for reliable comparison
      const normalizedFamilyIdStr = normalizedFamilyId;

      // If viewing someone else's wishlist and they're in the same family,
      // show their non-removed gifts INCLUDING shared gifts from their partner
      if (userId !== currentUserId && isOwnerInFamily) {
        // Include all non-removed gifts (including shared gifts from partner)
        return true;
      }

      // For own wishlist, check if gift is shared with this family
      // Check if gift is explicitly shared with this family
      if (gift.sharedWithFamilies && Array.isArray(gift.sharedWithFamilies) && gift.sharedWithFamilies.length > 0) {
        const isShared = gift.sharedWithFamilies.some((fid) => String(fid) === normalizedFamilyIdStr);
        if (isShared) return true;
      }

      // Legacy support: check familyId field (for older gifts that might not have sharedWithFamilies)
      if (gift.familyId) {
        if (String(gift.familyId) === normalizedFamilyIdStr) return true;
      }

      return false;
    });

    // Get purchase info for each gift
    // NOTE: Do NOT include purchase information when owner is viewing their own gifts
    // to maintain privacy - the owner should not know who purchased their gifts
    const giftsWithPurchaseInfo = await Promise.all(
      gifts.map(async (gift) => {
        const isOwner = gift.ownerId === currentUserId;
        let isPurchased = false;
        let purchasedBy: string | null = null;

        // Only check purchase status if NOT viewing own gifts (to filter shared purchased gifts)
        // If viewing own gifts, always set purchase info to false/null for privacy
        if (!isOwner) {
          const purchaseQuery = query(collection(db, "giftPurchases"), where("giftId", "==", gift.id));
          const purchaseSnapshot = await getDocs(purchaseQuery);
          if (!purchaseSnapshot.empty) {
            isPurchased = true;
            const purchase = purchaseSnapshot.docs[0].data();
            // Try to get purchaser's display name from profile
            try {
              const purchaserProfile = await getDoc(doc(db, "userProfiles", purchase.purchasedBy));
              if (purchaserProfile.exists()) {
                const profile = purchaserProfile.data() as UserProfile;
                purchasedBy = profile.displayName || "Someone";
              } else {
                purchasedBy = "Someone";
              }
            } catch {
              purchasedBy = "Someone";
            }
          }
        }

        return {
          ...gift,
          isPurchased,
          purchasedBy,
          isOwner,
        };
      })
    );

    // Filter out shared gifts that are purchased (only hide when viewing own wishlist)
    const filteredGifts = giftsWithPurchaseInfo.filter((gift) => {
      // If viewing own wishlist, hide purchased shared gifts (so owner doesn't see what partner got)
      // If viewing someone else's wishlist, show all gifts including purchased shared gifts
      if (userId === currentUserId && gift.isShared && gift.isPurchased) {
        return false;
      }
      return true;
    });

    callback(filteredGifts);
  };

  // Set up listener for purchases - this will trigger refresh when purchases change
  // When a purchase is added/removed, refresh the gift list to update purchase status
  const purchaseUnsubscribe = onSnapshot(collection(db, "giftPurchases"), () => {
    // When purchases change, re-fetch the gifts to update purchase status
    void (async () => {
      const giftSnapshot = await getDocs(giftQuery);
      await loadGiftsWithPurchaseInfo(giftSnapshot);
    })();
  });

  // Set up listener for user profile to get partner ID (only when viewing someone else's wishlist)
  if (userId !== currentUserId) {
    profileUnsubscribe = subscribeToUserProfile(userId, (profile) => {
      const newPartnerId = profile?.partnerId || null;
      
      // If partner changed, update the partner gifts query
      if (newPartnerId !== partnerId) {
        partnerId = newPartnerId;
        
        // Unsubscribe from old partner gifts query if it exists
        if (unsubscribePartnerGifts) {
          unsubscribePartnerGifts();
          unsubscribePartnerGifts = null;
        }
        
        // Set up new partner gifts query if partner exists
        if (partnerId) {
          const partnerGiftsQuery = query(
            collection(db, "gifts"),
            where("ownerId", "==", partnerId),
            where("isShared", "==", true)
          );
          
          // Set up listener for partner's shared gifts
          unsubscribePartnerGifts = onSnapshot(partnerGiftsQuery, () => {
            // Trigger refresh when partner's shared gifts change
            void (async () => {
              const giftSnapshot = await getDocs(giftQuery);
              await loadGiftsWithPurchaseInfo(giftSnapshot);
            })();
          });
        }
        
        // Trigger initial load
        void (async () => {
          const giftSnapshot = await getDocs(giftQuery);
          await loadGiftsWithPurchaseInfo(giftSnapshot);
        })();
      }
    });
  }

  // Set up listener for membership and gifts
  const memberUnsubscribe = onSnapshot(memberQuery, (memberSnapshot) => {
    if (memberSnapshot.empty) {
      callback([]);
      return;
    }

    // Membership verified, set up gift listener if not already set up
    if (!unsubscribeGifts) {
      unsubscribeGifts = onSnapshot(giftQuery, (giftSnapshot) => {
        void loadGiftsWithPurchaseInfo(giftSnapshot);
      });
    }
  });

  // Return cleanup function
  return () => {
    if (unsubscribeGifts) unsubscribeGifts();
    if (unsubscribePartnerGifts) unsubscribePartnerGifts();
    if (profileUnsubscribe) profileUnsubscribe();
    purchaseUnsubscribe();
    memberUnsubscribe();
  };
}

export async function markGiftAsPurchased(userId: FirestoreId, giftId: FirestoreId, notes?: string): Promise<void> {
  console.log("markGiftAsPurchased called:", { userId, giftId, notes });

  const giftDoc = await getDoc(doc(db, "gifts", giftId));
  if (!giftDoc.exists()) {
    console.error("Gift not found:", giftId);
    throw new Error("Gift not found");
  }

  const gift = giftDoc.data() as Gift;
  console.log("Gift data:", { ownerId: gift.ownerId, userId });

  if (gift.ownerId === userId) {
    console.error("Cannot purchase own gift");
    throw new Error("Cannot purchase your own gift");
  }

  // Check if already purchased
  const purchaseQuery = query(collection(db, "giftPurchases"), where("giftId", "==", giftId));
  const purchaseSnapshot = await getDocs(purchaseQuery);

  if (!purchaseSnapshot.empty) {
    console.error("Gift already purchased");
    throw new Error("Gift already purchased");
  }

  console.log("Creating purchase document in giftPurchases collection");
  const purchaseData: {
    giftId: FirestoreId;
    purchasedBy: FirestoreId;
    notes?: string;
    createdAt: Timestamp;
  } = {
    giftId,
    purchasedBy: userId,
    createdAt: Timestamp.now(),
  };

  // Only include notes if it's provided (not undefined)
  if (notes !== undefined && notes !== null) {
    purchaseData.notes = notes;
  }

  const purchaseRef = await addDoc(collection(db, "giftPurchases"), purchaseData);
  console.log("Purchase document created:", purchaseRef.id);
}

export async function unmarkGiftAsPurchased(userId: FirestoreId, giftId: FirestoreId): Promise<void> {
  const purchaseQuery = query(collection(db, "giftPurchases"), where("giftId", "==", giftId));
  const purchaseSnapshot = await getDocs(purchaseQuery);

  if (purchaseSnapshot.empty) {
    throw new Error("Gift not marked as purchased");
  }

  const purchase = purchaseSnapshot.docs[0];
  const purchaseData = purchase.data();

  if (purchaseData.purchasedBy !== userId) {
    throw new Error("Not authorized to unmark this gift");
  }

  await deleteDoc(purchase.ref);
}

export function getAllUserGifts(
  userId: FirestoreId,
  callback: (
    gifts: (Gift & { isPurchased: boolean; purchasedBy: string | null; sharedWithFamilyNames: string[] })[]
  ) => void
): () => void {
  const giftQuery = query(collection(db, "gifts"), where("ownerId", "==", userId));

  // Get user's profile to find partner ID
  let partnerId: FirestoreId | null | undefined = undefined;
  let unsubscribePartnerGifts: (() => void) | null = null;

  // Define the load function first so it can be called from subscriptions
  const loadGiftsWithPurchaseInfo = async (giftSnapshot: QuerySnapshot) => {
    // Get user's own gifts
    const ownGifts = giftSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));

    // Get partner's shared gifts if partner exists
    let partnerSharedGifts: Gift[] = [];
    if (partnerId) {
      try {
        const partnerGiftsSnapshot = await getDocs(
          query(
            collection(db, "gifts"),
            where("ownerId", "==", partnerId),
            where("isShared", "==", true)
          )
        );
        partnerSharedGifts = partnerGiftsSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));
      } catch (error) {
        console.error("Error fetching partner shared gifts:", error);
      }
    }

    // Combine own gifts and partner's shared gifts
    const allGifts = [...ownGifts, ...partnerSharedGifts];

    // Filter out removed gifts
    const activeGifts = allGifts.filter((gift) => !gift.isRemoved);

    // Get purchase info and family names for each gift
    // NOTE: We do NOT include purchase information for the owner's own gifts
    // to maintain privacy - the owner should not know who purchased their gifts
    const giftsWithInfo = await Promise.all(
      activeGifts.map(async (gift) => {
        // Always set purchase info to false/null for owner's own gifts
        // This ensures the owner cannot see purchase status of their own gifts
        const isPurchased = false;
        const purchasedBy: string | null = null;

        // Get family names for shared families
        const sharedWithFamilyNames: string[] = [];
        if (gift.sharedWithFamilies && Array.isArray(gift.sharedWithFamilies)) {
          const familyPromises = gift.sharedWithFamilies.map(async (familyId) => {
            try {
              const familyDoc = await getDoc(doc(db, "families", familyId));
              if (familyDoc.exists()) {
                const family = familyDoc.data() as Family;
                return family.name;
              }
            } catch {
              // Ignore errors
            }
            return null;
          });
          const familyNames = await Promise.all(familyPromises);
          sharedWithFamilyNames.push(...familyNames.filter((name): name is string => name !== null));
        }

        return {
          ...gift,
          isPurchased,
          purchasedBy,
          sharedWithFamilyNames,
        };
      })
    );

    // Filter out shared gifts that are purchased (both owner and partner shouldn't see them)
    const filteredGifts = giftsWithInfo.filter((gift) => {
      // If gift is shared and purchased, hide it
      if (gift.isShared && gift.isPurchased) {
        return false;
      }
      return true;
    });

    callback(filteredGifts);
  };

  // Get partner ID and set up partner gifts query
  const profileUnsubscribe = subscribeToUserProfile(userId, (profile) => {
    const newPartnerId = profile?.partnerId || null;
    
    // If partner changed, update the query
    if (newPartnerId !== partnerId) {
      partnerId = newPartnerId;
      
      // Unsubscribe from old partner gifts query if it exists
      if (unsubscribePartnerGifts) {
        unsubscribePartnerGifts();
        unsubscribePartnerGifts = null;
      }
      
      // Set up new partner gifts query if partner exists
      if (partnerId) {
        const partnerGiftsQuery = query(
          collection(db, "gifts"),
          where("ownerId", "==", partnerId),
          where("isShared", "==", true)
        );
        
        // Set up listener for partner's shared gifts
        unsubscribePartnerGifts = onSnapshot(partnerGiftsQuery, () => {
          // Trigger refresh when partner's shared gifts change
          void (async () => {
            const giftSnapshot = await getDocs(giftQuery);
            await loadGiftsWithPurchaseInfo(giftSnapshot);
          })();
        });
      }
      
      // Trigger initial load
      void (async () => {
        const giftSnapshot = await getDocs(giftQuery);
        await loadGiftsWithPurchaseInfo(giftSnapshot);
      })();
    }
  });

  // Set up listener for purchases
  const purchaseUnsubscribe = onSnapshot(collection(db, "giftPurchases"), () => {
    void (async () => {
      const giftSnapshot = await getDocs(giftQuery);
      await loadGiftsWithPurchaseInfo(giftSnapshot);
    })();
  });

  // Set up listener for own gifts
  const giftUnsubscribe = onSnapshot(giftQuery, (giftSnapshot) => {
    void loadGiftsWithPurchaseInfo(giftSnapshot);
  });

  // Return cleanup function
  return () => {
    profileUnsubscribe();
    giftUnsubscribe();
    purchaseUnsubscribe();
    if (unsubscribePartnerGifts) {
      unsubscribePartnerGifts();
    }
  };
}

export function getUserPurchasedGifts(
  userId: FirestoreId,
  callback: (
    gifts: (Gift & {
      purchaseId: FirestoreId;
      purchaseNotes?: string;
      purchaseDate: number;
      ownerName: string;
      ownerProfileImageUrl?: string;
    })[]
  ) => void
): () => void {
  const purchaseQuery = query(collection(db, "giftPurchases"), where("purchasedBy", "==", userId));

  const loadPurchasedGifts = async (purchaseSnapshot: QuerySnapshot) => {
    const purchases = purchaseSnapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        giftId: data.giftId as FirestoreId,
        purchasedBy: data.purchasedBy as FirestoreId,
        notes: data.notes as string | undefined,
        createdAt: timestampToNumber(data.createdAt),
      };
    });

    // Fetch gift details and owner info for each purchase
    const giftsWithInfo = await Promise.all(
      purchases.map(async (purchase) => {
        // Get the gift
        const giftDoc = await getDoc(doc(db, "gifts", purchase.giftId));
        if (!giftDoc.exists()) {
          return null; // Gift was deleted
        }

        const gift = docToData<Gift>(giftDoc, "id");

        // Skip if gift is removed
        if (gift.isRemoved) {
          return null;
        }

        // Get owner's profile for name and image
        let ownerName = "Unknown User";
        let ownerProfileImageUrl: string | undefined;
        try {
          const ownerProfileDoc = await getDoc(doc(db, "userProfiles", gift.ownerId));
          if (ownerProfileDoc.exists()) {
            const ownerProfile = ownerProfileDoc.data() as UserProfile;
            if (ownerProfile.displayName) {
              ownerName = ownerProfile.displayName;
            }
            if (ownerProfile.profileImageUrl) {
              ownerProfileImageUrl = ownerProfile.profileImageUrl;
            }
          }

          // Fallback to user document if profile doesn't exist
          if (ownerName === "Unknown User") {
            const userDoc = await getDoc(doc(db, "users", gift.ownerId));
            if (userDoc.exists()) {
              const userData = userDoc.data();
              ownerName = userData.name || userData.email || "Unknown User";
            }
          }
        } catch (error) {
          console.error("Error fetching owner profile:", error);
        }

        return {
          ...gift,
          purchaseId: purchase.id,
          purchaseNotes: purchase.notes,
          purchaseDate: purchase.createdAt,
          ownerName,
          ownerProfileImageUrl,
        };
      })
    );

    // Filter out null values (deleted or removed gifts)
    const validGifts = giftsWithInfo.filter((gift): gift is NonNullable<typeof gift> => gift !== null);

    callback(validGifts);
  };

  // Set up listener for purchases
  const purchaseUnsubscribe = onSnapshot(purchaseQuery, (purchaseSnapshot) => {
    void loadPurchasedGifts(purchaseSnapshot);
  });

  // Also listen to gifts collection to update when gifts change
  const giftUnsubscribe = onSnapshot(collection(db, "gifts"), () => {
    void (async () => {
      const purchaseSnapshot = await getDocs(purchaseQuery);
      await loadPurchasedGifts(purchaseSnapshot);
    })();
  });

  // Return cleanup function
  return () => {
    purchaseUnsubscribe();
    giftUnsubscribe();
  };
}

// ============ ACCOUNT DELETION ============

/**
 * Delete all user data and account
 * This function deletes:
 * - All gifts owned by the user (and their images)
 * - All gift purchases made by the user
 * - All family memberships
 * - User profile
 * - User document
 * - Profile images from storage
 */
export async function deleteAccount(userId: FirestoreId): Promise<void> {
  // Import deleteImage dynamically to avoid circular dependencies
  const { deleteImage } = await import("./storage");

  try {
    // 1. Delete all gifts owned by the user and their images
    const giftsQuery = query(collection(db, "gifts"), where("ownerId", "==", userId));
    const giftsSnapshot = await getDocs(giftsQuery);

    const giftDeletionPromises = giftsSnapshot.docs.map(async (giftDoc) => {
      const gift = giftDoc.data() as Gift;

      // Delete gift image if it exists
      if (gift.imageUrl) {
        try {
          await deleteImage(gift.imageUrl);
        } catch (error) {
          console.error(`Error deleting gift image ${gift.id}:`, error);
          // Continue even if image deletion fails
        }
      }

      // Delete the gift document
      return deleteDoc(giftDoc.ref);
    });
    await Promise.all(giftDeletionPromises);

    // 2. Delete all gift purchases made by the user
    const purchasesQuery = query(collection(db, "giftPurchases"), where("purchasedBy", "==", userId));
    const purchasesSnapshot = await getDocs(purchasesQuery);
    const purchaseDeletionPromises = purchasesSnapshot.docs.map((purchaseDoc) => deleteDoc(purchaseDoc.ref));
    await Promise.all(purchaseDeletionPromises);

    // 3. Delete all family memberships
    const membershipsQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));
    const membershipsSnapshot = await getDocs(membershipsQuery);
    const membershipDeletionPromises = membershipsSnapshot.docs.map((membershipDoc) => deleteDoc(membershipDoc.ref));
    await Promise.all(membershipDeletionPromises);

    // 4. Delete user profile and profile image
    const profileDoc = await getDoc(doc(db, "userProfiles", userId));
    if (profileDoc.exists()) {
      const profile = profileDoc.data() as UserProfile;

      // Delete profile image if it exists
      if (profile.profileImageUrl) {
        try {
          await deleteImage(profile.profileImageUrl);
        } catch (error) {
          console.error(`Error deleting profile image:`, error);
          // Continue even if image deletion fails
        }
      }

      // Delete the profile document
      await deleteDoc(profileDoc.ref);
    }

    // 5. Delete user document
    const userDoc = await getDoc(doc(db, "users", userId));
    if (userDoc.exists()) {
      await deleteDoc(userDoc.ref);
    }

    // Note: Firebase Auth account deletion is handled separately in the component
    // to ensure it happens after all Firestore data is deleted
  } catch (error) {
    console.error("Error deleting account data:", error);
    throw error;
  }
}

// ============ SECRET SANTA ============

/**
 * Shuffle array using Fisher-Yates algorithm
 */
function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Create a secret santa game for a family
 */
export async function createSecretSantaGame(
  userId: FirestoreId,
  familyId: FirestoreId,
  name?: string,
  gameMode: "secret-santa" | "bad-santa" = "secret-santa",
  budget?: number,
  manualSpendingAmounts?: number[]
): Promise<FirestoreId> {
  // Verify user is an admin of the family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can create secret santa games");
  }

  // Check if there's already an active game
  const activeGameQuery = query(
    collection(db, "secretSantaGames"),
    where("familyId", "==", familyId),
    where("status", "==", "active")
  );
  const activeGameSnapshot = await getDocs(activeGameQuery);
  if (!activeGameSnapshot.empty) {
    throw new Error("There is already an active secret santa game for this family");
  }

  // Validate budget for bad santa mode
  if (gameMode === "bad-santa") {
    if (!budget || typeof budget !== "number" || budget <= 0) {
      throw new Error("Bad Santa mode requires a valid positive budget amount");
    }
  }

  const gameData: Record<string, any> = {
    familyId,
    createdBy: userId,
    createdAt: Timestamp.now(),
    status: "pending",
    assignments: {},
    gameMode,
  };

  if (gameMode === "bad-santa" && budget) {
    gameData.budget = budget;
  }

  if (gameMode === "bad-santa" && manualSpendingAmounts && manualSpendingAmounts.length > 0) {
    gameData.manualSpendingAmounts = manualSpendingAmounts;
  }

  if (name) {
    gameData.name = name.trim();
  } else {
    const year = new Date().getFullYear();
    gameData.year = year;
    const modeLabel = gameMode === "bad-santa" ? "Bad Santa" : "Secret Santa";
    gameData.name = `${modeLabel} ${year}`;
  }

  const gameRef = await addDoc(collection(db, "secretSantaGames"), gameData);
  return gameRef.id;
}

/**
 * Start a secret santa game by shuffling and assigning pairs
 */
export async function startSecretSantaGame(
  userId: FirestoreId,
  gameId: FirestoreId
): Promise<void> {
  // Verify user is an admin
  const gameDoc = await getDoc(doc(db, "secretSantaGames", gameId));
  if (!gameDoc.exists()) {
    throw new Error("Secret santa game not found");
  }

  const game = gameDoc.data() as SecretSantaGame;
  const familyId = game.familyId;
  
  // Default to secret-santa for backward compatibility
  const gameMode = game.gameMode || "secret-santa";

  // Verify user is an admin of the family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can start secret santa games");
  }

  if (game.status !== "pending") {
    throw new Error("Game has already been started or completed");
  }

  // Get all family members
  const familyMembersQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId)
  );
  const familyMembersSnapshot = await getDocs(familyMembersQuery);

  if (familyMembersSnapshot.empty) {
    throw new Error("No family members found");
  }

  const memberIds = familyMembersSnapshot.docs.map((doc) => doc.data().userId as FirestoreId);

  if (memberIds.length < 2) {
    throw new Error("Need at least 2 family members for secret santa");
  }

  let assignments: Record<FirestoreId, FirestoreId | number> = {};

  if (gameMode === "bad-santa") {
    // Bad Santa mode: distribute total budget among participants
    if (!game.budget || typeof game.budget !== "number") {
      throw new Error("Bad Santa game requires a budget amount");
    }

    const totalBudget = game.budget;
    
    if (totalBudget <= 0) {
      throw new Error("Total budget must be greater than zero");
    }

    // Use manual spending amounts if provided, otherwise distribute randomly
    let spendingAmounts: number[];
    
    if (game.manualSpendingAmounts && game.manualSpendingAmounts.length > 0) {
      // Use manual spending amounts
      spendingAmounts = [...game.manualSpendingAmounts];
      
      // Validate that we have the right number of amounts
      if (spendingAmounts.length !== memberIds.length) {
        throw new Error(
          `Manual spending amounts count (${spendingAmounts.length}) doesn't match number of participants (${memberIds.length})`
        );
      }
      
      // Validate that the total matches
      const manualTotal = spendingAmounts.reduce((sum, amount) => sum + amount, 0);
      const difference = Math.abs(manualTotal - totalBudget);
      if (difference > 0.01) {
        throw new Error(
          `Manual spending amounts total ($${manualTotal.toFixed(2)}) doesn't match budget total ($${totalBudget.toFixed(2)})`
        );
      }
      
      // Shuffle the amounts so they're randomly assigned to participants
      spendingAmounts = shuffleArray(spendingAmounts);
    } else {
      // Distribute budget randomly among participants with variation
      // Strategy: Create varied amounts that sum to total budget
      const participantCount = memberIds.length;
      const averageAmount = totalBudget / participantCount;
      
      // Create varied spending amounts
      // Use a strategy that creates more interesting distributions
      spendingAmounts = [];
      let remainingBudget = totalBudget;
      
      // For each participant except the last, assign a random amount
      // that's within a reasonable range of the average
      for (let i = 0; i < participantCount - 1; i++) {
        const remainingParticipants = participantCount - i;
        const remainingAverage = remainingBudget / remainingParticipants;
        
        // Calculate a range: between 50% and 150% of remaining average
        // But ensure we don't go below a minimum (like $5) or above remaining budget
        const minAmount = Math.max(5, Math.floor(remainingAverage * 0.5));
        const maxAmount = Math.min(
          Math.floor(remainingAverage * 1.5),
          remainingBudget - (remainingParticipants - 1) * minAmount
        );
        
        // Generate random amount in range, rounded to nearest dollar
        const randomAmount = Math.floor(Math.random() * (maxAmount - minAmount + 1)) + minAmount;
        spendingAmounts.push(randomAmount);
        remainingBudget -= randomAmount;
      }
      
      // Last participant gets whatever is left (ensures exact total)
      spendingAmounts.push(Math.round(remainingBudget * 100) / 100); // Round to 2 decimals
      
      // Shuffle the amounts so they're randomly assigned
      spendingAmounts = shuffleArray(spendingAmounts);
    }
    
    // Assign spending amounts to participants
    for (let i = 0; i < memberIds.length; i++) {
      assignments[memberIds[i]] = Math.round(spendingAmounts[i] * 100) / 100; // Round to 2 decimals
    }
  } else {
    // Secret Santa mode: assign person to person
    let attempts = 0;
    const maxAttempts = 100;

    while (attempts < maxAttempts) {
      const shuffled = shuffleArray(memberIds);
      assignments = {};
      let valid = true;

      for (let i = 0; i < memberIds.length; i++) {
        const giver = memberIds[i];
        const receiver = shuffled[i];

        // Check if someone would get themselves
        if (giver === receiver) {
          valid = false;
          break;
        }

        assignments[giver] = receiver;
      }

      if (valid) {
        break;
      }

      attempts++;
    }

    if (attempts >= maxAttempts) {
      throw new Error("Failed to generate valid assignments. Please try again.");
    }
  }

  // Update game with assignments and set status to active
  await updateDoc(doc(db, "secretSantaGames", gameId), {
    status: "active",
    assignments,
  });
}

/**
 * Get secret santa assignment for a user
 */
export async function getSecretSantaAssignment(
  userId: FirestoreId,
  familyId: FirestoreId
): Promise<
  | { assignedTo: FirestoreId; assignedToName: string; assignedToImageUrl?: string; spendingAmount?: undefined }
  | { spendingAmount: number; assignedTo?: undefined; assignedToName?: undefined; assignedToImageUrl?: undefined }
  | null
> {
  // Verify user is a member of the family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  // Find active secret santa game for this family
  const gameQuery = query(
    collection(db, "secretSantaGames"),
    where("familyId", "==", familyId),
    where("status", "==", "active")
  );
  const gameSnapshot = await getDocs(gameQuery);

  if (gameSnapshot.empty) {
    return null;
  }

  const gameDoc = gameSnapshot.docs[0];
  const game = gameDoc.data() as SecretSantaGame;
  
  // Default to secret-santa for backward compatibility
  const gameMode = game.gameMode || "secret-santa";

  const assignment = game.assignments[userId];
  if (assignment === undefined || assignment === null) {
    return null;
  }

  // Handle Bad Santa mode (spending amount)
  if (gameMode === "bad-santa") {
    const spendingAmount = typeof assignment === "number" ? assignment : 0;
    if (spendingAmount <= 0) {
      return null;
    }
    return {
      spendingAmount,
    };
  }

  // Handle Secret Santa mode (person assignment)
  const assignedToId = assignment as FirestoreId;
  if (!assignedToId) {
    return null;
  }

  // Get assigned person's name and image
  let assignedToName = "Unknown";
  let assignedToImageUrl: string | undefined;

  try {
    const profileDoc = await getDoc(doc(db, "userProfiles", assignedToId));
    if (profileDoc.exists()) {
      const profile = profileDoc.data() as UserProfile;
      if (profile.displayName) {
        assignedToName = profile.displayName;
      }
      if (profile.profileImageUrl) {
        assignedToImageUrl = profile.profileImageUrl;
      }
    }

    // Fallback to user document
    if (assignedToName === "Unknown") {
      const userDoc = await getDoc(doc(db, "users", assignedToId));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        assignedToName = userData.name || userData.email || "Unknown";
      }
    }
  } catch (error) {
    console.error("Error fetching assigned person's profile:", error);
  }

  return {
    assignedTo: assignedToId,
    assignedToName,
    assignedToImageUrl,
  };
}

/**
 * Get all secret santa games for a family
 */
export function getSecretSantaGames(
  familyId: FirestoreId,
  callback: (games: SecretSantaGame[]) => void
): () => void {
  const gameQuery = query(
    collection(db, "secretSantaGames"),
    where("familyId", "==", familyId)
  );

  return onSnapshot(gameQuery, (gameSnapshot) => {
    const games = gameSnapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        ...docToData<SecretSantaGame>(docSnap, "id"),
        assignments: data.assignments || {},
      };
    });
    // Sort by createdAt descending in JavaScript (newest first)
    games.sort((a, b) => b.createdAt - a.createdAt);
    callback(games);
  });
}

/**
 * Complete a secret santa game
 */
export async function completeSecretSantaGame(
  userId: FirestoreId,
  gameId: FirestoreId
): Promise<void> {
  // Verify user is an admin
  const gameDoc = await getDoc(doc(db, "secretSantaGames", gameId));
  if (!gameDoc.exists()) {
    throw new Error("Secret santa game not found");
  }

  const game = gameDoc.data() as SecretSantaGame;
  const familyId = game.familyId;

  // Verify user is an admin of the family
  const memberQuery = query(
    collection(db, "familyMembers"),
    where("familyId", "==", familyId),
    where("userId", "==", userId)
  );
  const memberSnapshot = await getDocs(memberQuery);

  if (memberSnapshot.empty) {
    throw new Error("Not a member of this family");
  }

  const memberData = memberSnapshot.docs[0].data();
  if (memberData.role !== "admin") {
    throw new Error("Only admins can complete secret santa games");
  }

  if (game.status !== "active") {
    throw new Error("Game is not active");
  }

  await updateDoc(doc(db, "secretSantaGames", gameId), {
    status: "completed",
  });
}
