import { useState, useEffect, useRef } from "react";
import {
  useFamilyMembers,
  useUserFamilies,
  useFamilyPassword,
  useUpdateFamily,
  useUpdateMemberRole,
  useRemoveFamilyMember,
  useCreateSecretSantaGame,
  useStartSecretSantaGame,
  useCompleteSecretSantaGame,
  useSecretSantaGames,
  useSecretSantaAssignment,
} from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { toast } from "sonner";
import { useAuth } from "../lib/firebaseAuth";
import { uploadFamilyProfileImage, deleteImage } from "../lib/storage";
import { Button, Input, Label, Card, LoadingSpinner, Avatar, Modal, Select } from "./ui";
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

  // Secret Santa hooks
  const createSecretSantaGame = useCreateSecretSantaGame();
  const startSecretSantaGame = useStartSecretSantaGame();
  const completeSecretSantaGame = useCompleteSecretSantaGame();
  const { games: secretSantaGames, loading: secretSantaGamesLoading } = useSecretSantaGames(familyId);
  const { assignment: secretSantaAssignment, loading: assignmentLoading } = useSecretSantaAssignment(familyId);

  const currentFamily = families?.find((f) => f.id === familyId);
  const isAdmin = currentFamily?.role === "admin";
  const [updatingRoles, setUpdatingRoles] = useState<Set<FirestoreId>>(new Set());
  const [removingMemberId, setRemovingMemberId] = useState<FirestoreId | null>(null);
  const [confirmRemoveMemberId, setConfirmRemoveMemberId] = useState<FirestoreId | null>(null);
  
  // Secret Santa state
  const [showCreateSecretSantaModal, setShowCreateSecretSantaModal] = useState(false);
  const [newSecretSantaName, setNewSecretSantaName] = useState("");
  const [gameMode, setGameMode] = useState<"secret-santa" | "bad-santa">("secret-santa");
  const [budgetPerPerson, setBudgetPerPerson] = useState<string>("");
  const [manualSpendingSplits, setManualSpendingSplits] = useState<Array<{ amount: string; count: string }>>([]);
  const [isCreatingSecretSanta, setIsCreatingSecretSanta] = useState(false);
  const [isStartingSecretSanta, setIsStartingSecretSanta] = useState<FirestoreId | null>(null);
  const [isCompletingSecretSanta, setIsCompletingSecretSanta] = useState<FirestoreId | null>(null);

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

  const handleCreateSecretSanta = async () => {
    if (!isAdmin) {
      toast.error("Only admins can create secret santa games");
      return;
    }

    if (!newSecretSantaName.trim()) {
      toast.error("Please enter a game name");
      return;
    }

    // Validate budget for bad santa mode
    let budget: number | undefined;
    let manualSpendingAmounts: number[] | undefined;
    if (gameMode === "bad-santa") {
      const budgetAmount = parseFloat(budgetPerPerson);
      if (isNaN(budgetAmount) || budgetAmount <= 0) {
        toast.error("Please enter a valid budget amount");
        return;
      }
      // Calculate total budget (budget per person * number of members)
      const totalBudget = budgetAmount * members.length;
      budget = totalBudget;

      // Process manual spending splits if provided
      const hasManualSplits = manualSpendingSplits.some((split) => split.amount && split.count);
      
      if (hasManualSplits) {
        // Validate and build spending amounts array
        const spendingAmounts: number[] = [];
        let totalFromSplits = 0;
        
        for (const split of manualSpendingSplits) {
          const amount = parseFloat(split.amount);
          const count = parseInt(split.count, 10);
          
          if (isNaN(amount) || amount <= 0) {
            toast.error("All spending amounts must be valid positive numbers");
            return;
          }
          if (isNaN(count) || count <= 0) {
            toast.error("All counts must be valid positive numbers");
            return;
          }
          
          for (let i = 0; i < count; i++) {
            spendingAmounts.push(amount);
          }
          totalFromSplits += amount * count;
        }
        
        // Validate total matches budget
        const difference = Math.abs(totalFromSplits - totalBudget);
        if (difference > 0.01) {
          toast.error(
            `Spending splits total ($${totalFromSplits.toFixed(2)}) doesn't match budget total ($${totalBudget.toFixed(2)})`
          );
          return;
        }
        
        // Validate we have the right number of amounts
        if (spendingAmounts.length !== members.length) {
          toast.error(
            `Spending splits count (${spendingAmounts.length}) doesn't match number of participants (${members.length})`
          );
          return;
        }
        
        manualSpendingAmounts = spendingAmounts;
      }
    }

    setIsCreatingSecretSanta(true);
    try {
      await createSecretSantaGame(familyId, newSecretSantaName.trim(), gameMode, budget, manualSpendingAmounts);
      toast.success(
        gameMode === "bad-santa"
          ? "Bad Santa game created! Click 'Start Game' to assign spending amounts."
          : "Secret Santa game created! Click 'Start Game' to assign pairs."
      );
      setShowCreateSecretSantaModal(false);
      setNewSecretSantaName(`Christmas ${new Date().getFullYear()}`);
      setGameMode("secret-santa");
      setBudgetPerPerson("");
      setManualSpendingSplits([]);
    } catch (error: any) {
      toast.error(error.message || "Failed to create secret santa game");
    } finally {
      setIsCreatingSecretSanta(false);
    }
  };

  const handleStartSecretSanta = async (gameId: FirestoreId) => {
    if (!isAdmin) {
      toast.error("Only admins can start secret santa games");
      return;
    }

    setIsStartingSecretSanta(gameId);
    try {
      await startSecretSantaGame(gameId);
      toast.success("Secret Santa game started! Assignments have been made.");
    } catch (error: any) {
      toast.error(error.message || "Failed to start secret santa game");
    } finally {
      setIsStartingSecretSanta(null);
    }
  };

  const handleCompleteSecretSanta = async (gameId: FirestoreId) => {
    if (!isAdmin) {
      toast.error("Only admins can complete secret santa games");
      return;
    }

    setIsCompletingSecretSanta(gameId);
    try {
      await completeSecretSantaGame(gameId);
      toast.success("Secret Santa game completed!");
    } catch (error: any) {
      toast.error(error.message || "Failed to complete secret santa game");
    } finally {
      setIsCompletingSecretSanta(null);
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

      {/* Gift Exchange Section */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100">Gift Exchange Games</h3>
          {isAdmin && (
            <Button
              onClick={() => {
                setNewSecretSantaName(`Christmas ${new Date().getFullYear()}`);
                setGameMode("secret-santa");
                setBudgetPerPerson("");
                setManualSpendingSplits([]);
                setShowCreateSecretSantaModal(true);
              }}
              size="sm"
            >
              + New Game
            </Button>
          )}
        </div>

        {secretSantaGamesLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="space-y-4">
            {/* Active Assignment Display */}
            {secretSantaAssignment && !assignmentLoading && (
              <div className="p-4 bg-primary/10 dark:bg-primary/20 rounded-lg border border-primary/20">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  🎁 Your Gift Exchange Assignment
                </p>
                {secretSantaAssignment.spendingAmount !== undefined ? (
                  // Bad Santa mode: show spending amount
                  <div className="flex items-center gap-3">
                    <div className="text-4xl">💰</div>
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-slate-100">
                        Your spending amount: ${secretSantaAssignment.spendingAmount.toFixed(2)}
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Find a gift within this budget!
                      </p>
                    </div>
                  </div>
                ) : (
                  // Secret Santa mode: show assigned person
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={secretSantaAssignment.assignedToImageUrl}
                      alt={secretSantaAssignment.assignedToName}
                      name={secretSantaAssignment.assignedToName}
                      size="md"
                    />
                    <div>
                      <p className="font-semibold text-gray-900 dark:text-slate-100">
                        You're buying for: {secretSantaAssignment.assignedToName}
                      </p>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Check their wishlist for gift ideas!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Games List */}
            {secretSantaGames.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No secret santa games yet. {isAdmin && "Create one to get started!"}
              </p>
            ) : (
              secretSantaGames.map((game) => {
                const isPending = game.status === "pending";
                const isActive = game.status === "active";
                const isCompleted = game.status === "completed";

                return (
                  <div
                    key={game.id}
                    className="p-4 bg-gray-50 dark:bg-slate-700/50 rounded-lg border border-gray-200 dark:border-slate-600"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-semibold text-gray-900 dark:text-slate-100">
                            {game.name ||
                              `${(game.gameMode || "secret-santa") === "bad-santa" ? "Bad Santa" : "Secret Santa"} ${
                                game.year || new Date(game.createdAt).getFullYear()
                              }`}
                          </h4>
                          <span
                            className={`px-2 py-1 text-xs rounded-full ${
                              (game.gameMode || "secret-santa") === "bad-santa"
                                ? "bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-300"
                                : "bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300"
                            }`}
                          >
                            {(game.gameMode || "secret-santa") === "bad-santa" ? "Bad Santa" : "Secret Santa"}
                          </span>
                          <span
                            className={`px-2 py-1 text-xs rounded-full ${
                              isPending
                                ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300"
                                : isActive
                                  ? "bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300"
                                  : "bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-gray-300"
                            }`}
                          >
                            {isPending ? "Pending" : isActive ? "Active" : "Completed"}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Created {new Date(game.createdAt).toLocaleDateString()}
                        </p>
                        {isActive && (
                          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                            {Object.keys(game.assignments || {}).length} participants
                          </p>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex gap-2">
                          {isPending && (
                            <Button
                              onClick={() => handleStartSecretSanta(game.id)}
                              disabled={isStartingSecretSanta === game.id}
                              size="sm"
                              variant="accent"
                            >
                              {isStartingSecretSanta === game.id ? "Starting..." : "Start Game"}
                            </Button>
                          )}
                          {isActive && (
                            <Button
                              onClick={() => handleCompleteSecretSanta(game.id)}
                              disabled={isCompletingSecretSanta === game.id}
                              size="sm"
                              variant="secondary"
                            >
                              {isCompletingSecretSanta === game.id ? "Completing..." : "Complete"}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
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

      {/* Create Secret Santa Modal */}
      <Modal
        isOpen={showCreateSecretSantaModal}
        onClose={() => {
          setShowCreateSecretSantaModal(false);
          setNewSecretSantaName(`Christmas ${new Date().getFullYear()}`);
          setGameMode("secret-santa");
          setBudgetPerPerson("");
          setManualSpendingSplits([]);
        }}
        title="Create Gift Exchange Game"
        showCloseButton={true}
      >
        <div className="space-y-4">
          <div>
            <Label>Game Name *</Label>
            <Input
              type="text"
              value={newSecretSantaName}
              onChange={(e) => setNewSecretSantaName(e.target.value)}
              placeholder="e.g., Christmas 2024"
              required
            />
          </div>

          <div>
            <Label>Game Mode *</Label>
            <Select
              value={gameMode}
              onChange={(e) => {
                const mode = e.target.value as "secret-santa" | "bad-santa";
                setGameMode(mode);
                if (mode === "secret-santa") {
                  setBudgetPerPerson("");
                  setManualSpendingSplits([]);
                }
              }}
            >
              <option value="secret-santa">Secret Santa (Buy for assigned person)</option>
              <option value="bad-santa">Bad Santa / White Elephant (Spend assigned amount)</option>
            </Select>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              {gameMode === "secret-santa"
                ? "Each person is assigned someone to buy a gift for"
                : "Each person contributes a budget, then gets assigned a spending amount"}
            </p>
          </div>

          {gameMode === "bad-santa" && (
            <>
              <div>
                <Label>Budget Per Person *</Label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600 dark:text-gray-400">$</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={budgetPerPerson}
                    onChange={(e) => setBudgetPerPerson(e.target.value)}
                    placeholder="20.00"
                    required
                  />
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  This amount will be applied to all {members.length} family members.
                </p>
                {members.length > 0 && budgetPerPerson && !isNaN(parseFloat(budgetPerPerson)) && (
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mt-2">
                    Total Budget: ${(parseFloat(budgetPerPerson) * members.length).toFixed(2)}
                  </p>
                )}
              </div>

              {budgetPerPerson && !isNaN(parseFloat(budgetPerPerson)) && members.length > 0 && (
                <div>
                  <Label>Manual Spending Splits (Optional)</Label>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                    Define how the total budget should be split. Leave empty to use random distribution.
                  </p>
                  
                  <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-300 dark:border-slate-600 rounded-lg p-3 dark:bg-slate-800">
                    {manualSpendingSplits.map((split, index) => {
                      const amount = parseFloat(split.amount) || 0;
                      const count = parseInt(split.count, 10) || 0;
                      const subtotal = amount * count;
                      
                      return (
                        <div key={index} className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-slate-700/50 rounded">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="text-sm text-gray-600 dark:text-gray-400">$</span>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={split.amount}
                              onChange={(e) => {
                                const newSplits = [...manualSpendingSplits];
                                newSplits[index].amount = e.target.value;
                                setManualSpendingSplits(newSplits);
                              }}
                              placeholder="5.00"
                              className="w-24"
                            />
                            <span className="text-sm text-gray-600 dark:text-gray-400">×</span>
                            <Input
                              type="number"
                              min="1"
                              step="1"
                              value={split.count}
                              onChange={(e) => {
                                const newSplits = [...manualSpendingSplits];
                                newSplits[index].count = e.target.value;
                                setManualSpendingSplits(newSplits);
                              }}
                              placeholder="2"
                              className="w-20"
                            />
                            <span className="text-sm text-gray-500 dark:text-gray-400">
                              = ${subtotal.toFixed(2)}
                            </span>
                          </div>
                          <Button
                            type="button"
                            onClick={() => {
                              setManualSpendingSplits(manualSpendingSplits.filter((_, i) => i !== index));
                            }}
                            variant="secondary"
                            size="sm"
                            className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                          >
                            Remove
                          </Button>
                        </div>
                      );
                    })}
                    
                    {manualSpendingSplits.length === 0 && (
                      <p className="text-sm text-gray-500 dark:text-gray-400 italic text-center py-2">
                        No splits defined. Click "Add Split" to define spending amounts.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between mt-2">
                    <Button
                      type="button"
                      onClick={() => {
                        setManualSpendingSplits([...manualSpendingSplits, { amount: "", count: "" }]);
                      }}
                      variant="secondary"
                      size="sm"
                    >
                      + Add Split
                    </Button>
                    
                    {budgetPerPerson && !isNaN(parseFloat(budgetPerPerson)) && (
                      <div className="text-sm">
                        <span className="text-gray-600 dark:text-gray-400">Total from splits: </span>
                        <span
                          className={`font-medium ${
                            (() => {
                              const totalBudget = parseFloat(budgetPerPerson) * members.length;
                              const totalFromSplits = manualSpendingSplits.reduce((sum, split) => {
                                const amount = parseFloat(split.amount) || 0;
                                const count = parseInt(split.count, 10) || 0;
                                return sum + amount * count;
                              }, 0);
                              const difference = Math.abs(totalFromSplits - totalBudget);
                              return difference > 0.01 ? "text-red-600 dark:text-red-400" : "text-green-600 dark:text-green-400";
                            })()
                          }`}
                        >
                          $
                          {manualSpendingSplits
                            .reduce((sum, split) => {
                              const amount = parseFloat(split.amount) || 0;
                              const count = parseInt(split.count, 10) || 0;
                              return sum + amount * count;
                            }, 0)
                            .toFixed(2)}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 ml-2">
                          / ${(parseFloat(budgetPerPerson) * members.length).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>

                  {budgetPerPerson && !isNaN(parseFloat(budgetPerPerson)) && (
                    (() => {
                      const totalBudget = parseFloat(budgetPerPerson) * members.length;
                      const totalFromSplits = manualSpendingSplits.reduce((sum, split) => {
                        const amount = parseFloat(split.amount) || 0;
                        const count = parseInt(split.count, 10) || 0;
                        return sum + amount * count;
                      }, 0);
                      const remaining = totalBudget - totalFromSplits;
                      const hasSplits = manualSpendingSplits.some((split) => split.amount && split.count);
                      
                      if (hasSplits) {
                        return (
                          <p
                            className={`text-sm font-medium mt-2 ${
                              Math.abs(remaining) < 0.01
                                ? "text-green-600 dark:text-green-400"
                                : remaining > 0
                                  ? "text-yellow-600 dark:text-yellow-400"
                                  : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {Math.abs(remaining) < 0.01
                              ? "✓ Budget matches perfectly!"
                              : remaining > 0
                                ? `Remaining: $${remaining.toFixed(2)}`
                                : `Over budget by: $${Math.abs(remaining).toFixed(2)}`}
                          </p>
                        );
                      }
                      return null;
                    })()
                  )}
                </div>
              )}
            </>
          )}

          <div className="flex gap-3 justify-end pt-4">
            <Button
              type="button"
              onClick={() => {
                setShowCreateSecretSantaModal(false);
                setNewSecretSantaName(`Christmas ${new Date().getFullYear()}`);
                setGameMode("secret-santa");
                setBudgetPerPerson("");
                setManualSpendingSplits([]);
              }}
              variant="secondary"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleCreateSecretSanta}
              disabled={
                isCreatingSecretSanta ||
                !newSecretSantaName.trim() ||
                (gameMode === "bad-santa" && (!budgetPerPerson || parseFloat(budgetPerPerson) <= 0)) ||
                (gameMode === "bad-santa" &&
                  manualSpendingSplits.some((split) => split.amount || split.count) &&
                  (() => {
                    const totalBudget = parseFloat(budgetPerPerson || "0") * members.length;
                    const totalFromSplits = manualSpendingSplits.reduce((sum, split) => {
                      const amount = parseFloat(split.amount) || 0;
                      const count = parseInt(split.count, 10) || 0;
                      return sum + amount * count;
                    }, 0);
                    const difference = Math.abs(totalFromSplits - totalBudget);
                    return difference > 0.01 || manualSpendingSplits.reduce((sum, split) => sum + (parseInt(split.count, 10) || 0), 0) !== members.length;
                  })())
              }
            >
              {isCreatingSecretSanta ? "Creating..." : "Create Game"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
