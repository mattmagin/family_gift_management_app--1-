import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  useUserProfile,
  useUpdateProfile,
  useAllUserFamilyMembers,
  useUserFamilies,
  useLeaveFamily,
  useDeleteAccount,
  useAddOwnedItem,
  useRemoveOwnedItem,
  useUpdateOwnedItem,
} from "../lib/useFirestore";
import { OwnedItem } from "../lib/firestore";
import { useAuth } from "../lib/firebaseAuth";
import { useTheme } from "../lib/useTheme";
import { toast } from "sonner";
import { SignOutButton } from "../SignOutButton";
import { uploadUserProfileImage, deleteImage } from "../lib/storage";
import { Button, Input, Textarea, Label, Card, LoadingSpinner, Select, Avatar, Modal, Tooltip, CachedImage, Lightbox } from "./ui";
import { FirestoreId, getFamilyMembers } from "../lib/firestore";
import { JoinFamilyDialog } from "./JoinFamilyDialog";
import { deleteUser } from "../lib/firebase";
import { useDebouncedCallback } from "../lib/utils";

export function ProfileSettings() {
  const [displayName, setDisplayName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [favoriteColor, setFavoriteColor] = useState("");
  const [interests, setInterests] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [, setSearchParams] = useSearchParams();

  const { user } = useAuth();
  const { profile: userProfile, loading: profileLoading } = useUserProfile();
  const { members: allFamilyMembers, loading: membersLoading } = useAllUserFamilyMembers();
  const { families, loading: familiesLoading } = useUserFamilies();
  const updateProfile = useUpdateProfile();
  const leaveFamily = useLeaveFamily();
  const deleteAccountData = useDeleteAccount();
  const addOwnedItem = useAddOwnedItem();
  const removeOwnedItem = useRemoveOwnedItem();
  const updateOwnedItem = useUpdateOwnedItem();
  const { theme, setTheme } = useTheme();
  const [showJoinDialog, setShowJoinDialog] = useState(false);
  const [leavingFamilyId, setLeavingFamilyId] = useState<FirestoreId | null>(null);
  const [confirmLeaveFamilyId, setConfirmLeaveFamilyId] = useState<FirestoreId | null>(null);
  const [familyMemberCounts, setFamilyMemberCounts] = useState<Record<FirestoreId, { total: number; admins: number }>>(
    {}
  );
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showRemovePartnerModal, setShowRemovePartnerModal] = useState(false);
  const [showAddPartnerModal, setShowAddPartnerModal] = useState(false);
  const [isRemovingPartner, setIsRemovingPartner] = useState(false);
  const [showOwnedItemModal, setShowOwnedItemModal] = useState(false);
  const [editingOwnedItemId, setEditingOwnedItemId] = useState<string | null>(null);
  const [ownedItemName, setOwnedItemName] = useState("");
  const [ownedItemDescription, setOwnedItemDescription] = useState("");
  const [ownedItemUrl, setOwnedItemUrl] = useState("");
  const [ownedItemImageUrl, setOwnedItemImageUrl] = useState("");
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const isInitialLoad = useRef(true);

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
    } else if (user) {
      // Set display name from user data if no profile exists
      setDisplayName(user.displayName || user.email || "");
    }
    // Mark initial load as complete after first profile load
    if (userProfile !== null) {
      isInitialLoad.current = false;
    }
  }, [userProfile, user]);

  // Debounced update functions for text inputs (500ms delay)
  const debouncedUpdateDisplayName = useDebouncedCallback(async (value: string) => {
    if (isInitialLoad.current) return;
    try {
      await updateProfile({ displayName: value.trim() });
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update display name");
    }
  }, 500);

  const debouncedUpdateBirthday = useDebouncedCallback(async (value: string) => {
    if (isInitialLoad.current) return;
    try {
      await updateProfile({ birthday: value.trim() });
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update birthday");
    }
  }, 500);

  const debouncedUpdateInterests = useDebouncedCallback(async (value: string) => {
    if (isInitialLoad.current) return;
    try {
      await updateProfile({ interests: value.trim() });
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update interests");
    }
  }, 500);

  // Immediate update for favorite color (select dropdown)
  const handleFavoriteColorChange = async (value: string) => {
    if (isInitialLoad.current) return;
    try {
      await updateProfile({ favoriteColor: value });
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update favorite color");
    }
  };

  // Immediate update for theme (select dropdown)
  const handleThemeChange = async (value: "light" | "dark") => {
    if (isInitialLoad.current) return;
    try {
      setTheme(value);
      await updateProfile({ theme: value });
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error("Failed to update theme");
    }
  };

  if (profileLoading || membersLoading || familiesLoading) {
    return <LoadingSpinner />;
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    void (async () => {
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
    })();
  };

  const handleRemoveImage = () => {
    if (!profileImageUrl || !user) return;

    void (async () => {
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
    })();
  };

  const handleLeaveFamilyClick = (familyId: FirestoreId) => {
    setConfirmLeaveFamilyId(familyId);
  };

  const handleConfirmLeaveFamily = () => {
    if (!confirmLeaveFamilyId) return;

    const familyId = confirmLeaveFamilyId;
    setConfirmLeaveFamilyId(null);
    setLeavingFamilyId(familyId);

    void (async () => {
      try {
        await leaveFamily(familyId);
        toast.success("Left family successfully");
      } catch (error) {
        console.error("Leave family error:", error);
        toast.error(error instanceof Error ? error.message : "Failed to leave family");
      } finally {
        setLeavingFamilyId(null);
      }
    })();
  };

  const handleJoinSuccess = () => {
    // The families list will update automatically via the hook
    setShowJoinDialog(false);
  };

  const handleDeleteAccount = () => {
    if (!user) return;

    void (async () => {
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
    })();
  };

  const handleRemovePartner = () => {
    if (!user) return;

    void (async () => {
      setIsRemovingPartner(true);
      try {
        await updateProfile({ partnerId: null });
        toast.success("Partner removed successfully");
        setShowRemovePartnerModal(false);
      } catch (error) {
        console.error("Error removing partner:", error);
        toast.error("Failed to remove partner");
      } finally {
        setIsRemovingPartner(false);
      }
    })();
  };

  const handleSelectPartner = (partnerId: FirestoreId) => {
    if (!user) return;

    void (async () => {
      try {
        await updateProfile({ partnerId });
        toast.success("Partner added successfully");
        setShowAddPartnerModal(false);
      } catch (error) {
        console.error("Error adding partner:", error);
        toast.error("Failed to add partner");
      }
    })();
  };

  // Find current partner info
  const currentPartnerId = userProfile?.profile?.partnerId;
  const currentPartner = currentPartnerId
    ? allFamilyMembers.find((member) => member.userId === currentPartnerId)
    : null;

  const colors = ["Red", "Blue", "Green", "Yellow", "Purple", "Pink", "Orange", "Black", "White", "Gray"];

  return (
    <div className="max-w-2xl mx-auto">
      <Card>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100 mb-6">Profile Settings</h2>

        <div className="space-y-6">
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
              onChange={(e) => {
                setDisplayName(e.target.value);
                debouncedUpdateDisplayName(e.target.value);
              }}
              placeholder="How you'd like to be called"
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              This is how your name will appear to family members
            </p>
          </div>

          <div>
            <Label>Birthday</Label>
            <Input
              type="date"
              value={birthday}
              onChange={(e) => {
                setBirthday(e.target.value);
                debouncedUpdateBirthday(e.target.value);
              }}
            />
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Helps family members know when to shop for birthday gifts
            </p>
          </div>

          <div>
            <Label>Favorite Color</Label>
            <Select
              value={favoriteColor}
              onChange={(e) => {
                setFavoriteColor(e.target.value);
                void handleFavoriteColorChange(e.target.value);
              }}
            >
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
              onChange={(e) => {
                setInterests(e.target.value);
                debouncedUpdateInterests(e.target.value);
              }}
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
                void handleThemeChange(newTheme);
              }}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Choose your preferred color theme</p>
          </div>

          <div>
            <Label>Partner</Label>
            {currentPartner ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600">
                  <Avatar
                    src={currentPartner.profileImageUrl}
                    alt={currentPartner.name || currentPartner.email || "Partner"}
                    name={currentPartner.name || currentPartner.email || "Partner"}
                    size="md"
                  />
                  <div className="flex-1">
                    <p className="font-medium text-gray-900 dark:text-slate-100">
                      {currentPartner.name || currentPartner.email || "Unknown User"}
                    </p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Your partner</p>
                  </div>
                </div>
                <Button type="button" onClick={() => setShowRemovePartnerModal(true)} variant="secondary" size="sm">
                  Remove Partner
                </Button>
              </div>
            ) : (
              <div>
                <Button type="button" onClick={() => setShowAddPartnerModal(true)} variant="accent" size="sm">
                  Add Partner
                </Button>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                  Add a partner to enable shared gifts on your wishlist
                </p>
              </div>
            )}
          </div>

          {/* Owned Items Section - Hidden */}
          {/* <div>
            <Label>Already Owned Items</Label>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
              Share items you already own so family members can get inspiration for similar gifts
            </p>
            <div className="space-y-3">
              {userProfile?.profile?.ownedItems && userProfile.profile.ownedItems.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {userProfile.profile.ownedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start gap-3 p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600"
                    >
                      {item.imageUrl && (
                        <div className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 border border-gray-300 dark:border-slate-600">
                          <CachedImage
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => setLightboxImage(item.imageUrl || null)}
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-gray-900 dark:text-slate-100 text-sm">{item.name}</h4>
                        {item.description && (
                          <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">{item.description}</p>
                        )}
                        {item.url && (
                          <a
                            href={item.url.startsWith("http") ? item.url : `https://${item.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary hover:text-primary-hover mt-1 inline-block"
                          >
                            View Link →
                          </a>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <Button
                          type="button"
                          onClick={() => {
                            setEditingOwnedItemId(item.id);
                            setOwnedItemName(item.name);
                            setOwnedItemDescription(item.description || "");
                            setOwnedItemUrl(item.url || "");
                            setOwnedItemImageUrl(item.imageUrl || "");
                            setShowOwnedItemModal(true);
                          }}
                          variant="ghost"
                          size="sm"
                          className="text-xs"
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          onClick={async () => {
                            try {
                              await removeOwnedItem(item.id);
                              toast.success("Item removed");
                            } catch (error) {
                              toast.error("Failed to remove item");
                            }
                          }}
                          variant="danger"
                          size="sm"
                          className="text-xs"
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400 italic">No owned items yet</p>
              )}
              <Button
                type="button"
                onClick={() => {
                  setEditingOwnedItemId(null);
                  setOwnedItemName("");
                  setOwnedItemDescription("");
                  setOwnedItemUrl("");
                  setOwnedItemImageUrl("");
                  setShowOwnedItemModal(true);
                }}
                variant="accent"
                size="sm"
              >
                + Add Owned Item
              </Button>
            </div>
          </div> */}
        </div>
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

              const handleFamilySettingsClick = () => {
                setSearchParams({ family: family.id, tab: "members" }, { replace: false });
              };

              return (
                <div
                  key={family.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={undefined} alt={family.name} name={family.name} size="sm" />
                    <div>
                      <p className="font-medium text-gray-900 dark:text-slate-100">{family.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {family.role === "admin" ? "Admin" : "Member"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {family.role === "admin" && (
                      <Tooltip content="Family Settings">
                        <button
                          type="button"
                          onClick={handleFamilySettingsClick}
                          className="p-2 rounded-lg text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-slate-600 hover:text-gray-900 dark:hover:text-slate-100 transition-colors"
                          aria-label="Family Settings"
                        >
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                          </svg>
                        </button>
                      </Tooltip>
                    )}
                    {tooltipMessage ? <Tooltip content={tooltipMessage}>{LeaveButton}</Tooltip> : LeaveButton}
                  </div>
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

      {/* Remove Partner Confirmation Modal */}
      <Modal
        isOpen={showRemovePartnerModal}
        onClose={() => !isRemovingPartner && setShowRemovePartnerModal(false)}
        title="Remove Partner"
        showCloseButton={!isRemovingPartner}
      >
        <div className="space-y-4">
          <p className="text-gray-700 dark:text-gray-300">
            Are you sure you want to remove your partner? This will also remove you as their partner.
          </p>
          {currentPartner && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-slate-700/50">
              <Avatar
                src={currentPartner.profileImageUrl}
                alt={currentPartner.name || currentPartner.email || "Partner"}
                name={currentPartner.name || currentPartner.email || "Partner"}
                size="md"
              />
              <p className="font-medium text-gray-900 dark:text-slate-100">
                {currentPartner.name || currentPartner.email || "Unknown User"}
              </p>
            </div>
          )}
          <div className="flex gap-3 justify-end pt-4">
            <Button
              type="button"
              onClick={() => setShowRemovePartnerModal(false)}
              variant="secondary"
              disabled={isRemovingPartner}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleRemovePartner}
              variant="accent"
              disabled={isRemovingPartner}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isRemovingPartner ? "Removing..." : "Remove Partner"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Add Partner Modal */}
      <Modal
        isOpen={showAddPartnerModal}
        onClose={() => setShowAddPartnerModal(false)}
        title="Select Partner"
        showCloseButton={true}
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Select a family member to be your partner. This will enable shared gifts on your wishlist.
          </p>
          <div className="max-h-96 overflow-y-auto space-y-2">
            {allFamilyMembers.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">No family members available</p>
            ) : (
              allFamilyMembers.map((member) => {
                // Check if member already has a partner (and it's not the current user)
                const hasPartner = Boolean(member.partnerId && member.partnerId !== user?.uid);
                return (
                  <button
                    key={member.userId}
                    type="button"
                    onClick={() => !hasPartner && handleSelectPartner(member.userId)}
                    disabled={hasPartner}
                    className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors text-left ${
                      hasPartner
                        ? "bg-gray-100 dark:bg-slate-800 border-gray-200 dark:border-slate-600 opacity-50 cursor-not-allowed"
                        : "bg-white dark:bg-slate-700 border-gray-200 dark:border-slate-600 hover:bg-gray-50 dark:hover:bg-slate-600 cursor-pointer"
                    }`}
                  >
                    <Avatar
                      src={member.profileImageUrl}
                      alt={member.name || member.email || "User"}
                      name={member.name || member.email || "User"}
                      size="md"
                    />
                    <div className="flex-1">
                      <p
                        className={`font-medium ${
                          hasPartner ? "text-gray-400 dark:text-gray-500" : "text-gray-900 dark:text-slate-100"
                        }`}
                      >
                        {member.name || member.email || "Unknown User"}
                      </p>
                      {hasPartner && (
                        <p className="text-xs text-gray-400 dark:text-gray-500 italic">Already has a partner</p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Owned Item Modal - Hidden */}
      {/* <Modal
        isOpen={showOwnedItemModal}
        onClose={() => {
          setShowOwnedItemModal(false);
          setEditingOwnedItemId(null);
          setOwnedItemName("");
          setOwnedItemDescription("");
          setOwnedItemUrl("");
          setOwnedItemImageUrl("");
        }}
        title={editingOwnedItemId ? "Edit Owned Item" : "Add Owned Item"}
        showCloseButton={true}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ownedItemName.trim()) return;

            try {
              const normalizeUrl = (url: string): string => {
                const trimmed = url.trim();
                if (!trimmed) return trimmed;
                if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                  return trimmed;
                }
                return `https://${trimmed}`;
              };

              if (editingOwnedItemId) {
                await updateOwnedItem(editingOwnedItemId, {
                  name: ownedItemName.trim(),
                  description: ownedItemDescription.trim() || undefined,
                  url: ownedItemUrl.trim() ? normalizeUrl(ownedItemUrl.trim()) : undefined,
                  imageUrl: ownedItemImageUrl.trim() || undefined,
                });
                toast.success("Item updated!");
              } else {
                await addOwnedItem({
                  name: ownedItemName.trim(),
                  description: ownedItemDescription.trim() || undefined,
                  url: ownedItemUrl.trim() ? normalizeUrl(ownedItemUrl.trim()) : undefined,
                  imageUrl: ownedItemImageUrl.trim() || undefined,
                });
                toast.success("Item added!");
              }
              setShowOwnedItemModal(false);
              setEditingOwnedItemId(null);
              setOwnedItemName("");
              setOwnedItemDescription("");
              setOwnedItemUrl("");
              setOwnedItemImageUrl("");
            } catch (error) {
              console.error("Error adding/updating owned item:", error);
              const errorMessage = error instanceof Error ? error.message : "Unknown error";
              toast.error(editingOwnedItemId ? `Failed to update item: ${errorMessage}` : `Failed to add item: ${errorMessage}`);
            }
          }}
          className="space-y-4"
        >
          <div>
            <Label>Item Name *</Label>
            <Input
              type="text"
              value={ownedItemName}
              onChange={(e) => setOwnedItemName(e.target.value)}
              placeholder="Nintendo Switch"
              required
            />
          </div>

          <div>
            <Label>Description</Label>
            <Textarea
              value={ownedItemDescription}
              onChange={(e) => setOwnedItemDescription(e.target.value)}
              placeholder="Any details about this item..."
              rows={3}
            />
          </div>

          <div>
            <Label>Image URL (optional)</Label>
            <Input
              type="text"
              value={ownedItemImageUrl}
              onChange={(e) => setOwnedItemImageUrl(e.target.value)}
              placeholder="https://example.com/image.jpg"
            />
          </div>

          <div>
            <Label>Link (optional)</Label>
            <Input
              type="text"
              value={ownedItemUrl}
              onChange={(e) => setOwnedItemUrl(e.target.value)}
              placeholder="example.com/product or https://example.com/product"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              onClick={() => {
                setShowOwnedItemModal(false);
                setEditingOwnedItemId(null);
                setOwnedItemName("");
                setOwnedItemDescription("");
                setOwnedItemUrl("");
                setOwnedItemImageUrl("");
              }}
              variant="secondary"
              className="flex-1"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!ownedItemName.trim()} className="flex-1">
              {editingOwnedItemId ? "Update Item" : "Add Item"}
            </Button>
          </div>
        </form>
      </Modal> */}

      {/* Lightbox - Hidden */}
      {/* <Lightbox
        isOpen={!!lightboxImage}
        onClose={() => setLightboxImage(null)}
        imageUrl={lightboxImage || ""}
        alt="Owned item image"
      /> */}
    </div>
  );
}
