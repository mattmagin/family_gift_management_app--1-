import { useState, useEffect } from "react";
import { useUserFamilies, useAddGift, useUpdateGift, useUserProfile } from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, Modal, StepIndicator, ImageUpload, FamilySelection } from "./ui";
import { useAuth } from "../lib/firebaseAuth";
import { uploadGiftImage } from "../lib/storage";
import { useGiftForm } from "../hooks/useGiftForm";

interface AddGiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingGiftId?: FirestoreId | null;
  initialData?: {
    name: string;
    description: string;
    url: string;
    price: string;
    imageUrl: string;
    sharedWithFamilies: FirestoreId[];
    isShared: boolean;
  };
}

export function AddGiftModal({ isOpen, onClose, editingGiftId = null, initialData }: AddGiftModalProps) {
  const [isLoading, setIsLoading] = useState(false);

  const { user } = useAuth();
  const { families: userFamilies } = useUserFamilies();
  const { profile: userProfile } = useUserProfile();
  const { profile: partnerProfile } = useUserProfile(userProfile?.profile?.partnerId);
  const addGift = useAddGift();
  const updateGift = useUpdateGift();

  const hasPartner = !!userProfile?.profile?.partnerId;
  const partnerDisplayName =
    partnerProfile?.profile?.displayName || partnerProfile?.user?.name || partnerProfile?.user?.email || "partner";

  const defaultFamilies = userFamilies?.map((f) => f.id) || [];

  const form = useGiftForm({
    initialData: isOpen && initialData ? initialData : undefined,
    editingGiftId,
    defaultFamilies,
  });

  // Set all families as selected by default when families load
  useEffect(() => {
    if (userFamilies && userFamilies.length > 0 && !editingGiftId && isOpen) {
      form.setSelectedFamilies(userFamilies.map((f) => f.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userFamilies, editingGiftId, isOpen]);

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.giftName.trim()) {
      toast.error("Please enter a gift name");
      return;
    }
    if (form.selectedFamilies.length === 0) {
      toast.error("Please select at least one family");
      return;
    }

    setIsLoading(true);
    try {
      let finalImageUrl = form.imageUrl || undefined;

      if (form.imageFile && user) {
        try {
          const tempGiftId = editingGiftId || "temp";
          const uploadedUrl = await uploadGiftImage(user.uid, tempGiftId, form.imageFile);
          finalImageUrl = uploadedUrl;
        } catch (error) {
          console.error("Error uploading image:", error);
          toast.error("Failed to upload image");
          setIsLoading(false);
          return;
        }
      }

      if (form.imageUrlInput.trim() && !form.imageFile) {
        finalImageUrl = form.imageUrlInput.trim();
      }

      const formData = form.getFormData();

      if (editingGiftId) {
        await updateGift(editingGiftId, {
          ...formData,
          imageUrl: finalImageUrl,
          isShared: hasPartner ? form.isShared : false,
        });
        toast.success("Gift updated!");
      } else {
        if (form.imageFile && user) {
          const giftId = await addGift({
            ...formData,
            imageUrl: undefined,
            isShared: hasPartner && form.isShared ? true : undefined,
          });
          try {
            const uploadedUrl = await uploadGiftImage(user.uid, giftId, form.imageFile);
            await updateGift(giftId, { imageUrl: uploadedUrl });
          } catch (error) {
            console.error("Error uploading image:", error);
            toast.error("Gift added but image upload failed");
          }
        } else {
          await addGift({
            ...formData,
            imageUrl: finalImageUrl,
            isShared: hasPartner && form.isShared ? true : undefined,
          });
        }
        toast.success("Gift added to your wishlist!");
      }
      handleCancel();
    } catch (error) {
      console.error("Add/Update gift error:", error);
      toast.error(editingGiftId ? "Failed to update gift" : "Failed to add gift");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    form.reset();
    form.setSelectedFamilies(defaultFamilies);
    form.setCurrentStep(1);
    onClose();
  };

  const editingSteps = [
    { label: "Details" },
    { label: "Link & Media" },
    { label: "Sharing" },
  ];

  const addingSteps = [
    { label: "URL", shortLabel: "URL" },
    { label: "Details" },
    { label: "Link & Media" },
    { label: "Sharing" },
  ];

  return (
    <Modal isOpen={isOpen} onClose={handleCancel} title={editingGiftId ? "Edit Gift" : "Add New Gift"}>
      {/* Step Indicator */}
      <StepIndicator
        currentStep={form.currentStep}
        totalSteps={editingGiftId ? 3 : 4}
        steps={editingGiftId ? editingSteps : addingSteps}
        isEditing={!!editingGiftId}
      />

      {/* Step 1: URL Input (only for adding new gifts) */}
      {!editingGiftId && form.currentStep === 1 && (
        <div className="space-y-6">
          {form.isScrapingImage ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              <p className="text-lg font-medium text-gray-900 dark:text-slate-100">Fetching Product Information</p>
            </div>
          ) : (
            <>
              <div>
                <Label>Product Link (optional)</Label>
                <Input
                  type="text"
                  value={form.url}
                  onChange={(e) => form.setUrl(e.target.value)}
                  placeholder="example.com/product or https://example.com/product"
                />
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                  💡 Adding a product link will automatically find the product name, price, and image for you.
                </p>
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="button" onClick={handleCancel} variant="secondary" className="flex-1">
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    void form.handleContinueFromStep1();
                  }}
                  className="flex-1"
                >
                  {form.url.trim() ? "Continue" : "Skip"}
                </Button>
              </div>
            </>
          )}

          {form.isScrapingImage && (
            <div className="flex gap-3 pt-4">
              <Button type="button" onClick={handleCancel} variant="secondary" className="flex-1">
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Name and Description */}
      {form.currentStep === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.setCurrentStep(3);
          }}
          className="space-y-4"
        >
          <div>
            <Label>Gift Name *</Label>
            <Input
              type="text"
              value={form.giftName}
              onChange={(e) => form.setGiftName(e.target.value)}
              placeholder="Nintendo Switch"
              required
            />
          </div>

          <div>
            <Label>Description (optional)</Label>
            <Textarea
              value={form.description}
              onChange={(e) => form.setDescription(e.target.value)}
              placeholder="Any specific details, color preferences, etc."
              rows={3}
            />
          </div>

          <div className="flex gap-3 pt-4">
            {!editingGiftId && (
              <Button type="button" onClick={() => form.setCurrentStep(1)} variant="secondary" className="flex-1">
                Back
              </Button>
            )}
            <Button type="submit" disabled={!form.giftName.trim()} className="flex-1">
              Continue
            </Button>
          </div>
        </form>
      )}

      {/* Step 3: Link, Price, and Image */}
      {form.currentStep === 3 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.setCurrentStep(4);
          }}
          className="space-y-4"
        >
          <ImageUpload
            imageUrl={form.imageUrl}
            fileInputRef={form.fileInputRef}
            onFileChange={form.handleImageFileChange}
            onRemove={form.handleRemoveImage}
            inputId="image-upload-modal"
          />

          <div className="flex gap-3 pt-4">
            <Button type="button" onClick={() => form.setCurrentStep(2)} variant="secondary" className="flex-1">
              Back
            </Button>
            <Button type="submit" className="flex-1">
              Continue
            </Button>
          </div>
        </form>
      )}

      {/* Step 4: Sharing Options */}
      {form.currentStep === 4 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAddGift(e);
          }}
          className="space-y-4"
        >
          {hasPartner && (
            <div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isShared}
                  onChange={(e) => form.setIsShared(e.target.checked)}
                  className="rounded border-gray-300 dark:border-slate-600 text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium text-gray-900 dark:text-slate-100">
                  Shared with {partnerDisplayName}
                </span>
              </label>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-6">
                Mark this gift as something both you and {partnerDisplayName} want
              </p>
            </div>
          )}

          {userFamilies && userFamilies.length > 0 && (
            <FamilySelection
              families={userFamilies}
              selectedFamilies={form.selectedFamilies}
              onToggle={form.handleFamilyToggle}
              showError={form.selectedFamilies.length === 0}
            />
          )}

          <div className="flex gap-3 pt-4">
            <Button type="button" onClick={() => form.setCurrentStep(2)} variant="secondary" className="flex-1">
              Back
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !form.giftName.trim() || form.selectedFamilies.length === 0}
              className="flex-1"
            >
              {isLoading ? (editingGiftId ? "Updating..." : "Adding...") : editingGiftId ? "Update Gift" : "Add Gift"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
