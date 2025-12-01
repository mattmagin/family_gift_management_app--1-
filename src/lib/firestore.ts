import { db, FirestoreId, timestampToNumber, numberToTimestamp } from "./firebase";

// Re-export FirestoreId for convenience
export type { FirestoreId };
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
} from "firebase/firestore";

// Types
export interface Family {
  id: FirestoreId;
  name: string;
  inviteCode: string;
  password?: string;
  profileImageUrl?: string;
  createdBy: FirestoreId;
  createdAt: number;
}

export interface FamilyMember {
  id: FirestoreId;
  familyId: FirestoreId;
  userId: FirestoreId;
  role: "admin" | "member";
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

// Helper function to convert Firestore document to typed object
function docToData<T extends { id: string }>(docSnap: DocumentData, idField: string = "id"): T {
  const data = docSnap.data();
  return {
    ...data,
    [idField]: docSnap.id,
    createdAt: timestampToNumber(data.createdAt),
    removedAt: timestampToNumber(data.removedAt),
  } as T;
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
  callback: (members: (FamilyMember & { name?: string; email?: string; profileImageUrl?: string })[]) => void
): () => void {
  const memberQuery = query(collection(db, "familyMembers"), where("userId", "==", userId));

  return onSnapshot(memberQuery, (memberSnapshot) => {
    void (async () => {
      // Get all family IDs the user belongs to
      const familyIds = memberSnapshot.docs.map((doc) => doc.data().familyId);

      // Get all members from all these families
      const allMembersMap = new Map<FirestoreId, FamilyMember & { name?: string; email?: string; profileImageUrl?: string }>();

      for (const familyId of familyIds) {
        const familyMemberQuery = query(collection(db, "familyMembers"), where("familyId", "==", familyId));
        const familyMemberSnapshot = await getDocs(familyMemberQuery);

        const memberPromises = familyMemberSnapshot.docs.map(async (memberDoc) => {
          const memberData = docToData<FamilyMember>(memberDoc, "id");

          // Skip the current user
          if (memberData.userId === userId) {
            return null;
          }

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
        // Add to map (will deduplicate by userId)
        members.forEach((member) => {
          if (member) {
            allMembersMap.set(member.userId, member);
          }
        });
      }

      callback(Array.from(allMembersMap.values()));
    })();
  });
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

  if (profileDoc.exists()) {
    await updateDoc(profileRef, profileData);
  } else {
    await setDoc(profileRef, profileData);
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
  const giftQuery = query(collection(db, "gifts"), where("ownerId", "==", userId));

  const loadGiftsWithPurchaseInfo = async (giftSnapshot: QuerySnapshot) => {
    // Filter gifts that are shared with this family and not removed
    const normalizedFamilyId = String(familyId);
    const allGifts = giftSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));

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
      // show ALL their non-removed gifts (this is the expected behavior)
      if (userId !== currentUserId && isOwnerInFamily) {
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

    // Filter out shared gifts that are purchased (hide from both owner and partner)
    const filteredGifts = giftsWithPurchaseInfo.filter((gift) => {
      // If gift is shared and purchased, hide it from both owner and partner
      if (gift.isShared && gift.isPurchased) {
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

  const loadGiftsWithPurchaseInfo = async (giftSnapshot: QuerySnapshot) => {
    const allGifts = giftSnapshot.docs.map((doc) => docToData<Gift>(doc, "id"));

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

  // Set up listener for purchases
  const purchaseUnsubscribe = onSnapshot(collection(db, "giftPurchases"), () => {
    void (async () => {
      const giftSnapshot = await getDocs(giftQuery);
      await loadGiftsWithPurchaseInfo(giftSnapshot);
    })();
  });

  // Set up listener for gifts
  const giftUnsubscribe = onSnapshot(giftQuery, (giftSnapshot) => {
    void loadGiftsWithPurchaseInfo(giftSnapshot);
  });

  // Return cleanup function
  return () => {
    giftUnsubscribe();
    purchaseUnsubscribe();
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
