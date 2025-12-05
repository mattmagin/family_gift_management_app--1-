import { useState, useEffect, useRef } from "react";
import { useUserFamilies, useAddGift, useUpdateGift, useUserProfile } from "../lib/useFirestore";
import { FirestoreId } from "../lib/firestore";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, Modal, CachedImage } from "./ui";
import { useAuth } from "../lib/firebaseAuth";
import { uploadGiftImage } from "../lib/storage";
import { scrapeDataFromUrl } from "../lib/imageScraper";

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
  const [giftName, setGiftName] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState<string>("");
  const [isScrapingImage, setIsScrapingImage] = useState(false);
  const [selectedFamilies, setSelectedFamilies] = useState<FirestoreId[]>([]);
  const [isShared, setIsShared] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousUrlRef = useRef<string>("");

  const { user } = useAuth();
  const { families: userFamilies } = useUserFamilies();
  const { profile: userProfile } = useUserProfile();
  const { profile: partnerProfile } = useUserProfile(userProfile?.profile?.partnerId);
  const addGift = useAddGift();
  const updateGift = useUpdateGift();

  const hasPartner = !!userProfile?.profile?.partnerId;
  const partnerDisplayName =
    partnerProfile?.profile?.displayName || partnerProfile?.user?.name || partnerProfile?.user?.email || "partner";

  // Initialize form when modal opens or editing data changes
  useEffect(() => {
    if (isOpen) {
      if (editingGiftId && initialData) {
        // Editing mode
        setGiftName(initialData.name);
        setDescription(initialData.description || "");
        setUrl(initialData.url || "");
        setPrice(initialData.price || "");
        setImageUrl(initialData.imageUrl || "");
        setImageFile(null);
        setImageUrlInput("");
        setSelectedFamilies(initialData.sharedWithFamilies || []);
        setIsShared(initialData.isShared || false);
        setCurrentStep(2); // Start at step 2 (Details) when editing
        previousUrlRef.current = initialData.url || "";
      } else {
        // Adding new gift
        if (userFamilies && userFamilies.length > 0) {
          setSelectedFamilies(userFamilies.map((f) => f.id));
        }
        setGiftName("");
        setDescription("");
        setUrl("");
        setPrice("");
        setImageUrl("");
        setImageFile(null);
        setImageUrlInput("");
        setIsShared(false);
        setCurrentStep(1);
        previousUrlRef.current = "";
      }
    }
  }, [isOpen, editingGiftId, initialData, userFamilies]);

  // Set all families as selected by default when families load
  useEffect(() => {
    if (userFamilies && userFamilies.length > 0 && !editingGiftId && isOpen) {
      setSelectedFamilies(userFamilies.map((f) => f.id));
    }
  }, [userFamilies, editingGiftId, isOpen]);

  // Normalize URL by adding https:// if missing
  const normalizeUrl = (url: string): string => {
    const trimmed = url.trim();
    if (!trimmed) return trimmed;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  // Handle scraping when user clicks Continue on step 1
  const handleContinueFromStep1 = async () => {
    if (url.trim()) {
      setIsScrapingImage(true);
      try {
        const scrapedData = await scrapeDataFromUrl(normalizeUrl(url.trim()));

        if (scrapedData.imageUrl) {
          setImageUrl(scrapedData.imageUrl);
        }
        if (scrapedData.title && !giftName.trim()) {
          setGiftName(scrapedData.title);
        }
        if (scrapedData.price && !price.trim()) {
          setPrice(scrapedData.price);
        }

        if (scrapedData.success) {
          const foundItems = [];
          if (scrapedData.imageUrl) foundItems.push("image");
          if (scrapedData.title) foundItems.push("name");
          if (scrapedData.price) foundItems.push("price");

          if (foundItems.length > 0) {
            toast.success(`Found product ${foundItems.join(", ")}${scrapedData.usedProxy ? " (via proxy)" : ""}`);
          }
        } else {
          if (scrapedData.error === "timeout") {
            toast.error("Scraping timed out. You can still add the gift manually.");
          } else if (scrapedData.error === "cors") {
            toast.error("Unable to fetch product info (CORS blocked). You can add details manually.");
          } else if (scrapedData.error === "network") {
            toast.error("Network error. Please check your connection and try again.");
          } else {
            toast.error("Failed to fetch product information. You can add details manually.");
          }
        }
      } catch {
        toast.error("An unexpected error occurred while scraping. You can add details manually.");
      } finally {
        setIsScrapingImage(false);
        setCurrentStep(2);
      }
    } else {
      setCurrentStep(2);
    }
  };

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftName.trim()) {
      toast.error("Please enter a gift name");
      return;
    }
    if (selectedFamilies.length === 0) {
      toast.error("Please select at least one family");
      return;
    }

    setIsLoading(true);
    try {
      let finalImageUrl = imageUrl || undefined;

      if (imageFile && user) {
        try {
          const tempGiftId = editingGiftId || "temp";
          const uploadedUrl = await uploadGiftImage(user.uid, tempGiftId, imageFile);
          finalImageUrl = uploadedUrl;
        } catch (error) {
          console.error("Error uploading image:", error);
          toast.error("Failed to upload image");
          setIsLoading(false);
          return;
        }
      }

      if (imageUrlInput.trim() && !imageFile) {
        finalImageUrl = imageUrlInput.trim();
      }

      if (editingGiftId) {
        await updateGift(editingGiftId, {
          name: giftName.trim(),
          description: description.trim() || undefined,
          url: url.trim() ? normalizeUrl(url.trim()) : undefined,
          price: price.trim() || undefined,
          imageUrl: finalImageUrl,
          sharedWithFamilies: selectedFamilies,
          isShared: hasPartner ? isShared : false,
        });
        toast.success("Gift updated!");
      } else {
        if (imageFile && user) {
          const giftId = await addGift({
            name: giftName.trim(),
            description: description.trim() || undefined,
            url: url.trim() ? normalizeUrl(url.trim()) : undefined,
            price: price.trim() || undefined,
            imageUrl: undefined,
            sharedWithFamilies: selectedFamilies,
            isShared: hasPartner && isShared ? true : undefined,
          });
          try {
            const uploadedUrl = await uploadGiftImage(user.uid, giftId, imageFile);
            await updateGift(giftId, { imageUrl: uploadedUrl });
          } catch (error) {
            console.error("Error uploading image:", error);
            toast.error("Gift added but image upload failed");
          }
        } else {
          await addGift({
            name: giftName.trim(),
            description: description.trim() || undefined,
            url: url.trim() ? normalizeUrl(url.trim()) : undefined,
            price: price.trim() || undefined,
            imageUrl: finalImageUrl,
            sharedWithFamilies: selectedFamilies,
            isShared: hasPartner && isShared ? true : undefined,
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
    setGiftName("");
    setDescription("");
    setUrl("");
    setPrice("");
    setImageUrl("");
    setImageFile(null);
    setImageUrlInput("");
    setSelectedFamilies(userFamilies?.map((f) => f.id) || []);
    setIsShared(false);
    setCurrentStep(1);
    previousUrlRef.current = "";
    onClose();
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error("Please select an image file");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image size must be less than 5MB");
        return;
      }
      setImageFile(file);
      setImageUrlInput("");
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleImageUrlInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.trim();
    setImageUrlInput(value);
    if (value) {
      setImageFile(null);
      setImageUrl(value);
    } else if (!imageFile) {
      setImageUrl("");
    }
  };

  const handleRemoveImage = () => {
    setImageUrl("");
    setImageFile(null);
    setImageUrlInput("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFamilyToggle = (familyId: FirestoreId) => {
    setSelectedFamilies((prev) =>
      prev.includes(familyId) ? prev.filter((id) => id !== familyId) : [...prev, familyId]
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={handleCancel} title={editingGiftId ? "Edit Gift" : "Add New Gift"}>
      {/* Step Indicator */}
      {editingGiftId ? (
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className={`flex items-center ${currentStep >= 2 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 2 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              1
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Details</span>
          </div>
          <div className={`h-1 w-12 ${currentStep >= 3 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
          <div className={`flex items-center ${currentStep >= 3 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 3 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              2
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Link & Media</span>
          </div>
          <div className={`h-1 w-12 ${currentStep >= 4 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
          <div className={`flex items-center ${currentStep >= 4 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 4 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              3
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Sharing</span>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className={`flex items-center ${currentStep >= 1 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 1 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              1
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">URL</span>
          </div>
          <div className={`h-1 w-12 ${currentStep >= 2 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
          <div className={`flex items-center ${currentStep >= 2 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 2 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              2
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Details</span>
          </div>
          <div className={`h-1 w-12 ${currentStep >= 3 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
          <div className={`flex items-center ${currentStep >= 3 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 3 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              3
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Link & Media</span>
          </div>
          <div className={`h-1 w-12 ${currentStep >= 4 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
          <div className={`flex items-center ${currentStep >= 4 ? "text-primary" : "text-gray-400"}`}>
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 4 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
            >
              4
            </div>
            <span className="ml-2 text-xs sm:text-sm font-medium">Sharing</span>
          </div>
        </div>
      )}

      {/* Step 1: URL Input (only for adding new gifts) */}
      {!editingGiftId && currentStep === 1 && (
        <div className="space-y-6">
          {isScrapingImage ? (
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
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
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
                <Button type="button" onClick={() => void handleContinueFromStep1()} className="flex-1">
                  {url.trim() ? "Continue" : "Skip"}
                </Button>
              </div>
            </>
          )}

          {isScrapingImage && (
            <div className="flex gap-3 pt-4">
              <Button type="button" onClick={handleCancel} variant="secondary" className="flex-1">
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Name and Description */}
      {currentStep === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCurrentStep(3);
          }}
          className="space-y-4"
        >
          <div>
            <Label>Gift Name *</Label>
            <Input
              type="text"
              value={giftName}
              onChange={(e) => setGiftName(e.target.value)}
              placeholder="Nintendo Switch"
              required
            />
          </div>

          <div>
            <Label>Description (optional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Any specific details, color preferences, etc."
              rows={3}
            />
          </div>

          <div className="flex gap-3 pt-4">
            {!editingGiftId && (
              <Button type="button" onClick={() => setCurrentStep(1)} variant="secondary" className="flex-1">
                Back
              </Button>
            )}
            <Button type="submit" disabled={!giftName.trim()} className="flex-1">
              Continue
            </Button>
          </div>
        </form>
      )}

      {/* Step 3: Link, Price, and Image */}
      {currentStep === 3 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setCurrentStep(4);
          }}
          className="space-y-4"
        >
          {/* <div>
            <Label>Price Range (optional)</Label>
            <Input type="text" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$50-100" />
          </div> */}

          {/* Image Section */}
          <div>
            <Label>Image (optional)</Label>
            <div className="space-y-3">
              {imageUrl && (
                <div className="relative inline-block">
                  <CachedImage
                    src={imageUrl}
                    alt="Gift preview"
                    preload={true}
                    className="max-w-full h-32 object-contain rounded-lg border border-gray-300 dark:border-slate-600"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600"
                  >
                    ×
                  </button>
                </div>
              )}

              {!imageUrl && (
                <>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      className="hidden"
                      id="image-upload-modal"
                    />
                    <label
                      htmlFor="image-upload-modal"
                      className="inline-flex items-center justify-center px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700 text-sm text-gray-700 dark:text-slate-200"
                    >
                      📤 Upload Image
                    </label>
                  </div>

                  {(imageFile || imageUrlInput) && (
                    <div className="text-center text-sm text-gray-500 dark:text-gray-400">or</div>
                  )}

                  {/* <div>
                    <Input
                      type="url"
                      value={imageUrlInput}
                      onChange={handleImageUrlInputChange}
                      placeholder="Paste image URL here"
                    />
                  </div> */}
                </>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button type="button" onClick={() => setCurrentStep(2)} variant="secondary" className="flex-1">
              Back
            </Button>
            <Button type="submit" className="flex-1">
              Continue
            </Button>
          </div>
        </form>
      )}

      {/* Step 4: Sharing Options */}
      {currentStep === 4 && (
        <form onSubmit={handleAddGift} className="space-y-4">
          {hasPartner && (
            <div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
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
            <div>
              <Label>Share with families *</Label>
              <div className="space-y-2 max-h-32 overflow-y-auto border border-gray-300 dark:border-slate-600 rounded-lg p-3 dark:bg-slate-800">
                {userFamilies.map((family) => (
                  <label key={family.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedFamilies.includes(family.id)}
                      onChange={() => handleFamilyToggle(family.id)}
                      className="rounded border-gray-300 dark:border-slate-600 text-primary focus:ring-primary"
                    />
                    <span className="text-sm dark:text-slate-100">{family.name}</span>
                  </label>
                ))}
              </div>
              {selectedFamilies.length === 0 && (
                <p className="text-red-500 dark:text-red-400 text-sm mt-1">Please select at least one family</p>
              )}
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Select which families can see this gift</p>
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Button type="button" onClick={() => setCurrentStep(2)} variant="secondary" className="flex-1">
              Back
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !giftName.trim() || selectedFamilies.length === 0}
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
