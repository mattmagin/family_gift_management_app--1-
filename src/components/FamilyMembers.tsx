import { useState, useEffect, useRef } from "react";
import {
  useFamilyMembers,
  useUserFamilies,
  useFamilyPassword,
  useUpdateFamily,
  useUpdateMemberRole,
  useRemoveFamilyMember,
} from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { toast } from "sonner";
import { useAuth } from "../lib/firebaseAuth";
import { uploadFamilyProfileImage, deleteImage } from "../lib/storage";
import { Button, Input, Label, Card, LoadingSpinner, Avatar, Modal } from "./ui";
import { imageCache } from "../lib/imageCache";

interface FamilyMembersProps {
  familyId: FirestoreId;
}

export function FamilyMembers({ familyId }: FamilyMembersProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [familyName, setFamilyName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [familyImageUrl, setFamilyImageUrl] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { members, loading: membersLoading } = useFamilyMembers(familyId);
  const { families } = useUserFamilies();
  const { password: familyPassword, loading: passwordLoading } = useFamilyPassword(familyId);
  const updateFamily = useUpdateFamily();
  const updateMemberRole = useUpdateMemberRole();
  const removeFamilyMember = useRemoveFamilyMember();
  const { user } = useAuth();

  const currentFamily = families?.find((f) => f.id === familyId);
  const isAdmin = currentFamily?.role === "admin";
  const [updatingRoles, setUpdatingRoles] = useState<Set<FirestoreId>>(new Set());
  const [removingMemberId, setRemovingMemberId] = useState<FirestoreId | null>(null);
  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<FirestoreId | null>(null);

  // Initialize family name and image when currentFamily is loaded
  useEffect(() => {
    if (currentFamily?.name) {
      setFamilyName(currentFamily.name);
    }
    if (currentFamily?.profileImageUrl) {
      setFamilyImageUrl(currentFamily.profileImageUrl);
    } else {
      setFamilyImageUrl(null);
    }
  }, [currentFamily]);

  // Preload member avatars and family image when loaded
  useEffect(() => {
    const imageUrls: (string | null | undefined)[] = [];
    
    // Add family image
    if (currentFamily?.profileImageUrl) {
      imageUrls.push(currentFamily.profileImageUrl);
    }
    
    // Add member profile images
    if (members && members.length > 0) {
      members.forEach((member) => {
        if (member.profileImageUrl) {
          imageUrls.push(member.profileImageUrl);
        }
      });
    }
    
    if (imageUrls.length > 0) {
      imageCache.preloadBatch(imageUrls).catch(() => {
        // Silently fail - images will load normally
      });
    }
  }, [members, currentFamily?.profileImageUrl]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isAdmin) return;

    setIsUploadingImage(true);
    try {
      // Delete old image if it exists
      if (familyImageUrl) {
        await deleteImage(familyImageUrl);
      }

      // Upload new image
      const downloadURL = await uploadFamilyProfileImage(familyId, file);
      setFamilyImageUrl(downloadURL);

      // Update family with new image URL
      await updateFamily(familyId, { profileImageUrl: downloadURL });
      toast.success("Family image updated successfully!");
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
    if (!familyImageUrl || !isAdmin) return;

    setIsUploadingImage(true);
    try {
      await deleteImage(familyImageUrl);
      setFamilyImageUrl(null);
      await updateFamily(familyId, { profileImageUrl: "" });
      toast.success("Family image removed successfully!");
    } catch (error) {
      console.error("Image removal error:", error);
      toast.error("Failed to remove image");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleUpdateFamily = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAdmin) {
      toast.error("Only admins can update family details");
      return;
    }

    setIsUpdating(true);
    try {
      const updateData: { name?: string; password?: string } = {};

      // Only update name if it changed
      if (familyName.trim() !== currentFamily?.name) {
        updateData.name = familyName.trim();
      }

      // Only update password if a new one was provided
      if (newPassword.trim()) {
        updateData.password = newPassword.trim();
      }

      if (Object.keys(updateData).length === 0) {
        toast.info("No changes to save");
        setIsUpdating(false);
        return;
      }

      await updateFamily(familyId, updateData);
      toast.success("Family details updated successfully!");
      setNewPassword(""); // Clear password field after successful update
    } catch (error: any) {
      toast.error(error.message || "Failed to update family details");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRoleChange = async (memberId: FirestoreId, newRole: "admin" | "member") => {
    if (!isAdmin) {
      toast.error("Only admins can change member roles");
      return;
    }

    setUpdatingRoles((prev) => new Set(prev).add(memberId));
    try {
      await updateMemberRole(familyId, memberId, newRole);
      toast.success("Member role updated successfully!");
    } catch (error: any) {
      toast.error(error.message || "Failed to update member role");
    } finally {
      setUpdatingRoles((prev) => {
        const next = new Set(prev);
        next.delete(memberId);
        return next;
      });
    }
  };

  const handleRemoveMemberClick = (memberId: FirestoreId) => {
    setConfirmRemoveMemberId(memberId);
  };

  const handleConfirmRemoveMember = async () => {
    if (!confirmRemoveMemberId) return;

    const memberId = confirmRemoveMemberId;
    setConfirmRemoveMemberId(null);
    setRemovingMemberId(memberId);

    try {
      await removeFamilyMember(familyId, memberId);
      toast.success("Member removed from family successfully");
    } catch (error: any) {
      toast.error(error.message || "Failed to remove member from family");
    } finally {
      setRemovingMemberId(null);
    }
  };

  if (membersLoading || passwordLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-6">
      {/* Family Details Editor */}
      <Card>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100 mb-6">Family Details</h2>

        {isAdmin ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleUpdateFamily(e);
            }}
            className="space-y-6"
          >
            {/* Family Profile Image Upload */}
            <div>
              <Label>Family Image</Label>
              <div className="flex items-center gap-4">
                <Avatar
                  src={familyImageUrl}
                  alt="Family"
                  name={familyName || "F"}
                  size="lg"
                />
                <div className="flex flex-col gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    disabled={isUploadingImage}
                    className="hidden"
                    id="family-image-upload"
                  />
                  <label
                    htmlFor="family-image-upload"
                    className={`px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors cursor-pointer text-sm text-center ${
                      isUploadingImage ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                  >
                    {isUploadingImage ? "Uploading..." : familyImageUrl ? "Change Image" : "Upload Image"}
                  </label>
                  {familyImageUrl && (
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
                Upload a family profile picture (max 5MB). JPG, PNG, and GIF are supported.
              </p>
            </div>

            <div>
              <Label>Family Name</Label>
              <Input
                type="text"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="Enter family name"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Invite Code</label>
              <div className="flex items-center gap-2">
                <code className="bg-gray-100 dark:bg-slate-700 px-3 py-2 rounded border border-gray-200 dark:border-slate-600 font-mono text-lg flex-1 text-accent">
                  {currentFamily?.inviteCode}
                </code>
                <Button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(currentFamily?.inviteCode || "").then(() => {
                      toast.success("Invite code copied!");
                    });
                  }}
                  size="sm"
                >
                  Copy
                </Button>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Share this code with family members to invite them
              </p>
            </div>

            <div>
              <Label>
                Current Password
              </Label>
              <div className="flex items-center gap-2">
                <code className="bg-gray-100 dark:bg-slate-700 px-3 py-2 rounded border border-gray-200 dark:border-slate-600 font-mono flex-1 dark:text-slate-100">
                  {showPassword ? familyPassword : "••••••••"}
                </code>
                <Button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  size="sm"
                  className="bg-gray-600 dark:bg-slate-600 text-white hover:bg-gray-700 dark:hover:bg-slate-700"
                >
                  {showPassword ? "Hide" : "Show"}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (familyPassword) {
                      void navigator.clipboard.writeText(familyPassword).then(() => {
                        toast.success("Password copied!");
                      });
                    }
                  }}
                  size="sm"
                >
                  Copy
                </Button>
              </div>
            </div>

            <div>
              <Label>Update Password (optional)</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (leave empty to keep current)"
              />
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Leave empty to keep the current password. All family members will need the new password to join.
              </p>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isUpdating || !familyName.trim()}
              >
                {isUpdating ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Family Image Display (read-only for non-admins) */}
            <div>
              <Label>Family Image</Label>
              <div className="flex items-center gap-4">
                <Avatar
                  src={familyImageUrl}
                  alt="Family"
                  name={currentFamily?.name || "F"}
                  size="lg"
                />
              </div>
            </div>

            <div>
              <Label>Family Name</Label>
              <div className="px-3 py-2 bg-gray-100 dark:bg-slate-700 rounded-lg text-gray-900 dark:text-slate-100">
                {currentFamily?.name || "Unknown"}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Invite Code</label>
              <div className="flex items-center gap-2">
                <code className="bg-gray-100 dark:bg-slate-700 px-3 py-2 rounded border border-gray-200 dark:border-slate-600 font-mono text-lg flex-1 text-accent">
                  {currentFamily?.inviteCode}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(currentFamily?.inviteCode || "").then(() => {
                      toast.success("Invite code copied!");
                    });
                  }}
                  className="px-3 py-2 bg-primary text-white rounded hover:bg-primary-hover transition-colors text-sm"
                >
                  Copy
                </button>
              </div>
            </div>

            <p className="text-sm text-gray-500 dark:text-gray-400">
              Only admins can edit family details. Contact an admin to make changes.
            </p>
          </div>
        )}
      </Card>

      {/* Family Members List */}
      <Card>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 mb-4">Family Members</h3>
        <div className="space-y-4">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between p-4 bg-gray-50 dark:bg-slate-700/50 rounded-lg"
            >
              <div className="flex items-center gap-3">
                <Avatar
                  src={member.profileImageUrl}
                  alt={member.name || member.email || "Member"}
                  name={member.name || member.email || "?"}
                  size="sm"
                />
                <div>
                  <p className="font-medium text-gray-900 dark:text-slate-100">
                    {member.name || member.email || "Unknown User"}
                  </p>
                  {member.name && member.email && (
                    <p className="text-sm text-gray-600 dark:text-gray-400">{member.email}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isAdmin || user?.uid === member.userId ? (
                  <select
                    value={member.role}
                    onChange={(e) => {
                      void handleRoleChange(member.id, e.target.value as "admin" | "member");
                    }}
                    disabled={updatingRoles.has(member.id)}
                    className={`px-2 py-1 text-xs rounded-full border ${
                      member.role === "admin"
                        ? "bg-primary/20 dark:bg-primary/30 text-primary dark:text-primary-light border-primary/30"
                        : "bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-gray-300 border-gray-300 dark:border-slate-600"
                    } focus:ring-2 focus:ring-primary focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                  </select>
                ) : (
                  <span
                    className={`px-2 py-1 text-xs rounded-full ${
                      member.role === "admin"
                        ? "bg-primary/20 dark:bg-primary/30 text-primary dark:text-primary-light"
                        : "bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-gray-300"
                    }`}
                  >
                    {member.role === "admin" ? "Admin" : "Member"}
                  </span>
                )}
                {isAdmin && user?.uid !== member.userId && (
                  <Button
                    type="button"
                    onClick={() => handleRemoveMemberClick(member.id)}
                    disabled={removingMemberId === member.id}
                    variant="secondary"
                    size="sm"
                    className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    {removingMemberId === member.id ? "Removing..." : "Remove"}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Remove Member Confirmation Modal */}
      <Modal
        isOpen={confirmRemoveMemberId !== null}
        onClose={() => setConfirmRemoveMemberId(null)}
        title="Remove Member"
        showCloseButton={true}
      >
        <div className="space-y-4">
          {confirmRemoveMemberId && (() => {
            const memberToRemove = members.find((m) => m.id === confirmRemoveMemberId);
            return (
              <p className="text-gray-700 dark:text-gray-300">
                Are you sure you want to remove{" "}
                <span className="font-semibold">
                  {memberToRemove?.name || memberToRemove?.email || "this member"}
                </span>{" "}
                from the family? They will lose access to all shared wishlists.
              </p>
            );
          })()}
          <div className="flex gap-3 justify-end pt-4">
            <Button
              type="button"
              onClick={() => setConfirmRemoveMemberId(null)}
              variant="secondary"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmRemoveMember}
              variant="accent"
              className="bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700"
            >
              Remove Member
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
