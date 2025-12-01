import { useState, useEffect, useRef } from "react";
import {
  useUserProfile,
  useUpdateProfile,
  useAllUserFamilyMembers,
  useUserFamilies,
  useLeaveFamily,
  useDeleteAccount,
} from "../lib/useFirestore";
import { useAuth } from "../lib/firebaseAuth";
import { useTheme } from "../lib/useTheme";
import { toast } from "sonner";
import { SignOutButton } from "../SignOutButton";
import { uploadUserProfileImage, deleteImage } from "../lib/storage";
import { Button, Input, Textarea, Label, Card, LoadingSpinner, Select, Avatar, Modal, Tooltip } from "./ui";
import { FirestoreId, getFamilyMembers } from "../lib/firestore";
import { JoinFamilyDialog } from "./JoinFamilyDialog";
import { deleteUser } from "../lib/firebase";

export function ProfileSettings() {
  const [displayName, setDisplayName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [favoriteColor, setFavoriteColor] = useState("");
  const [interests, setInterests] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { user } = useAuth();
  const { profile: userProfile, loading: profileLoading } = useUserProfile();
  const { members: allFamilyMembers, loading: membersLoading } = useAllUserFamilyMembers();
  const { families, loading: familiesLoading } = useUserFamilies();
  const updateProfile = useUpdateProfile();
  const leaveFamily = useLeaveFamily();
  const deleteAccountData = useDeleteAccount();
  const { theme, setTheme } = useTheme();
  const [selectedPartnerId, setSelectedPartnerId] = useState<FirestoreId | "">("");
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [leavingFamilyId, setLeavingFamilyId] = useState<FirestoreId | null>(null);
  const [confirmLeaveFamilyId, setConfirmLeaveFamilyId] = useState<FirestoreId | null>(null);
  const [familyMemberCounts, setFamilyMemberCounts] = useState<Record<FirestoreId, { total: number; admins: number }>>(
    {}
  );
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  // Ensure theme is always set (defaults to "light" if not set)
  const currentTheme = theme || "light";

  // Track member counts for each family
  useEffect(() => {
    if (!user || !families.length) {
      setFamilyMemberCounts({});
      return;
    }

    const unsubscribes: (() => void)[] = [];

    families.forEach((family) => {
      const unsubscribe = getFamilyMembers(family.id, (members) => {
        const total = members.length;
        const admins = members.filter((m) => m.role === "admin").length;

        setFamilyMemberCounts((prev) => ({
          ...prev,
          [family.id]: { total, admins },
        }));
      });
      unsubscribes.push(unsubscribe);
    });

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [user, families]);

  useEffect(() => {
    if (userProfile?.profile) {
      setDisplayName(userProfile.profile.displayName || "");
      setBirthday(userProfile.profile.birthday || "");
      setFavoriteColor(userProfile.profile.favoriteColor || "");
      setInterests(userProfile.profile.interests || "");
      setProfileImageUrl(userProfile.profile.profileImageUrl || null);
      setSelectedPartnerId(userProfile.profile.partnerId || "");
    } else if (user) {
      // Set display name from user data if no profile exists
      setDisplayName(user.displayName || user.email || "");
    }
  }, [userProfile, user]);

  if (profileLoading || membersLoading || familiesLoading) {
    return <LoadingSpinner />;
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsUploadingImage(true);
    try {
      // Delete old image if it exists
      if (profileImageUrl) {
        await deleteImage(profileImageUrl);
      }

      // Upload new image
      const downloadURL = await uploadUserProfileImage(user.uid, file);
      setProfileImageUrl(downloadURL);

      // Update profile with new image URL
      await updateProfile({ profileImageUrl: downloadURL });
      toast.success("Profile image updated successfully!");
    } catch (error) {
      console.error("Image upload error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to upload image");
    } finally {
      setIsUploadingImage(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveImage = async () => {
    if (!profileImageUrl || !user) return;

    setIsUploadingImage(true);
    try {
      await deleteImage(profileImageUrl);
      setProfileImageUrl(null);
      await updateProfile({ profileImageUrl: "" });
      toast.success("Profile image removed successfully!");
    } catch (error) {
      console.error("Image removal error:", error);
      toast.error("Failed to remove image");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // Build update object - send all fields, using empty strings for cleared fields
      // This ensures we never pass undefined to Firestore
      const updateData: {
        displayName?: string;
        birthday?: string;
        favoriteColor?: string;
        interests?: string;
      } = {};

      // Trim values and use empty string if empty (not undefined)
      const trimmedDisplayName = displayName.trim();
      const trimmedBirthday = birthday.trim();
      const trimmedFavoriteColor = favoriteColor.trim();
      const trimmedInterests = interests.trim();

      // Always include all fields - empty strings are valid and will clear the field
      // Never pass undefined
      updateData.displayName = trimmedDisplayName;
      updateData.birthday = trimmedBirthday;
      updateData.favoriteColor = trimmedFavoriteColor;
      updateData.interests = trimmedInterests;

      // Handle partner selection
      if (selectedPartnerId !== (userProfile?.profile?.partnerId || "")) {
        updateData.partnerId = selectedPartnerId || null;
      }

      await updateProfile(updateData);
      toast.success("Profile updated successfully!");
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update profile");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeaveFamilyClick = (familyId: FirestoreId) => {
    setConfirmLeaveFamilyId(familyId);
  };

  const handleConfirmLeaveFamily = async () => {
    if (!confirmLeaveFamilyId) return;

    const familyId = confirmLeaveFamilyId;
    setConfirmLeaveFamilyId(null);
    setLeavingFamilyId(familyId);

    try {
      await leaveFamily(familyId);
      toast.success("Left family successfully");
    } catch (error) {
      console.error("Leave family error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to leave family");
    } finally {
      setLeavingFamilyId(null);
    }
  };

  const handleJoinSuccess = () => {
    // The families list will update automatically via the hook
    setShowJoinDialog(false);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;

    setIsDeletingAccount(true);
    try {
      // First delete all Firestore data
      await deleteAccountData();

      // Then delete the Firebase Auth account
      await deleteUser(user);

      toast.success("Account deleted successfully");
      // The user will be automatically signed out and redirected
    } catch (error) {
      console.error("Error deleting account:", error);
      toast.error(error instanceof Error ? error.message : "Failed to delete account");
      setIsDeletingAccount(false);
    }
  };

  const colors = ["Red", "Blue", "Green", "Yellow", "Purple", "Pink", "Orange", "Black", "White", "Gray"];

  return (
    <div className="max-w-2xl mx-auto">
      <Card>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100 mb-6">Profile Settings</h2>

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-6"
        >
          {/* Profile Image Upload */}
          <div>
            <Label>Profile Image</Label>
            <div className="flex items-center gap-4">
              <Avatar src={profileImageUrl} alt="Profile" name={displayName || user?.email || "?"} size="lg" />
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={isUploadingImage}
                  className="hidden"
                  id="profile-image-upload"
                />
                <label
                  htmlFor="profile-image-upload"
                  className={`px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors cursor-pointer text-sm text-center ${
                    isUploadingImage ? "opacity-50 cursor-not-allowed" : ""
                  }`}
                >
                  {isUploadingImage ? "Uploading..." : profileImageUrl ? "Change Image" : "Upload Image"}
                </label>
                {profileImageUrl && (
                  <Button
                    type="button"
                    onClick={handleRemoveImage}
                    disabled={isUploadingImage}
                    variant="secondary"
                    size="sm"
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
              Upload a profile picture (max 5MB). JPG, PNG, and GIF are supported.
            </p>
          </div>

          <div>
            <Label>Display Name</Label>
            <Input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="How you'd like to be called"
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              This is how your name will appear to family members
            </p>
          </div>

          <div>
            <Label>Birthday</Label>
            <Input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Helps family members know when to shop for birthday gifts
            </p>
          </div>

          <div>
            <Label>Favorite Color</Label>
            <Select value={favoriteColor} onChange={(e) => setFavoriteColor(e.target.value)}>
              <option value="">Select a color...</option>
              {colors.map((color) => (
                <option key={color} value={color}>
                  {color}
                </option>
              ))}
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Helps family members choose gifts in colors you love
            </p>
          </div>

          <div>
            <Label>Interests & Hobbies</Label>
            <Textarea
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="Reading, cooking, hiking, photography, gaming..."
              rows={4}
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Share your interests to help family members find perfect gifts
            </p>
          </div>

          <div>
            <Label>Theme</Label>
            <Select
              value={currentTheme}
              onChange={(e) => {
                const newTheme = (e.target.value as "light" | "dark") || "light";
                setTheme(newTheme);
              }}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Choose your preferred color theme</p>
          </div>

          <div>
            <Label>Partner</Label>
            <Select
              value={selectedPartnerId}
              onChange={(e) => setSelectedPartnerId(e.target.value as FirestoreId | "")}
            >
              <option value="">No partner selected</option>
              {allFamilyMembers.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.name || member.email || "Unknown User"}
                </option>
              ))}
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Select a partner to enable shared gifts on your wishlist
            </p>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Saving..." : "Save Profile"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Families Section */}
      <Card className="mt-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 mb-4">Families</h3>
        <div className="space-y-3">
          {families.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">You are not a member of any families yet.</p>
          ) : (
            families.map((family) => {
              const memberCount = familyMemberCounts[family.id];
              const isOnlyMember = memberCount?.total === 1;
              const isOnlyAdmin = family.role === "admin" && memberCount?.admins === 1;
              const canLeave = !isOnlyMember && !isOnlyAdmin;

              // Priority: only member message takes precedence
              const tooltipMessage = isOnlyMember
                ? "You are the only member in this family"
                : isOnlyAdmin
                  ? "You are the only admin in this family. Transfer admin role to another member first."
                  : "";

              const LeaveButton = (
                <Button
                  type="button"
                  onClick={() => handleLeaveFamilyClick(family.id)}
                  disabled={leavingFamilyId === family.id || !canLeave}
                  variant="secondary"
                  size="sm"
                  className={!canLeave ? "opacity-50 cursor-not-allowed" : ""}
                >
                  {leavingFamilyId === family.id ? "Leaving..." : "Leave"}
                </Button>
              );

              return (
                <div
                  key={family.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={family.profileImageUrl} alt={family.name} name={family.name} size="sm" />
                    <div>
                      <p className="font-medium text-gray-900 dark:text-slate-100">{family.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {family.role === "admin" ? "Admin" : "Member"}
                      </p>
                    </div>
                  </div>
                  {tooltipMessage ? <Tooltip content={tooltipMessage}>{LeaveButton}</Tooltip> : LeaveButton}
                </div>
              );
            })
          )}
          <Button type="button" onClick={() => setShowJoinDialog(true)} variant="accent" className="w-full mt-4">
            <span className="mr-2">+</span>
            Add Family
          </Button>
        </div>
      </Card>

      {/* Sign Out Section */}
      <Card className="mt-6">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 mb-4">Account</h3>
        <div className="flex justify-between items-center">
          <Button
            type="button"
            onClick={() => setShowDeleteAccountModal(true)}
            variant="secondary"
            className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
          >
            Delete Account
          </Button>
          <SignOutButton />
        </div>
      </Card>

      {/* Join Family Dialog */}
      <JoinFamilyDialog
        isOpen={showJoinDialog}
        onClose={() => setShowJoinDialog(false)}
        onSuccess={handleJoinSuccess}
      />

      {/* Leave Family Confirmation Modal */}
      <Modal
        isOpen={confirmLeaveFamilyId !== null}
        onClose={() => setConfirmLeaveFamilyId(null)}
        title="Leave Family"
        showCloseButton={true}
      >
        <div className="space-y-4">
          <p className="text-gray-700 dark:text-gray-300">
            Are you sure you want to leave this family? You will lose access to all shared wishlists.
          </p>
          <div className="flex gap-3 justify-end pt-4">
            <Button type="button" onClick={() => setConfirmLeaveFamilyId(null)} variant="secondary">
              Cancel
            </Button>
            <Button type="button" onClick={handleConfirmLeaveFamily} variant="accent">
              Leave Family
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <Modal
        isOpen={showDeleteAccountModal}
        onClose={() => !isDeletingAccount && setShowDeleteAccountModal(false)}
        title="Delete Account"
        showCloseButton={!isDeletingAccount}
      >
        <div className="space-y-4">
          <p className="text-gray-700 dark:text-gray-300">
            Are you sure you want to delete your account? This action cannot be undone.
          </p>
          <p className="text-sm text-gray-600 dark:text-gray-400">This will permanently delete:</p>
          <ul className="text-sm text-gray-600 dark:text-gray-400 list-disc list-inside space-y-1 ml-4">
            <li>Your profile and all personal information</li>
            <li>All your wishlists and gifts</li>
            <li>All your gift purchases</li>
            <li>Your membership in all families</li>
            <li>All uploaded images</li>
          </ul>
          <div className="flex gap-3 justify-end pt-4">
            <Button
              type="button"
              onClick={() => setShowDeleteAccountModal(false)}
              variant="secondary"
              disabled={isDeletingAccount}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleDeleteAccount}
              variant="accent"
              disabled={isDeletingAccount}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeletingAccount ? "Deleting..." : "Delete Account"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
