import { useState, useEffect, useRef } from "react";
import { useAuth } from "../lib/firebaseAuth";
import {
  useUserFamilies,
  useAddGift,
  useUpdateGift,
  useUserGifts,
  useRemoveGift,
  useUserProfile,
} from "../lib/useFirestore";
import { FirestoreId, Gift } from "../lib/firestore";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, Card, LoadingSpinner, EmptyState, Lightbox, CachedImage } from "./ui";
import { uploadGiftImage } from "../lib/storage";
import { scrapeDataFromUrl } from "../lib/imageScraper";

interface AddGiftProps {
  familyId: FirestoreId;
}

export function AddGift({ familyId }: AddGiftProps) {
  const [giftName, setGiftName] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState<string>("");
  const [isScrapingImage, setIsScrapingImage] = useState(false);
  const [selectedFamilies, setSelectedFamilies] = useState<FirestoreId[]>([familyId]);
  const [isShared, setIsShared] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingGiftId, setEditingGiftId] = useState<FirestoreId | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousUrlRef = useRef<string>("");

  const { user } = useAuth();
  const { families: userFamilies, loading: familiesLoading } = useUserFamilies();
  const { gifts, loading: giftsLoading } = useUserGifts(user?.uid || null, familyId);
  const { profile: userProfile } = useUserProfile();
  const { profile: partnerProfile } = useUserProfile(userProfile?.profile?.partnerId);
  const addGift = useAddGift();
  const updateGift = useUpdateGift();
  const removeGift = useRemoveGift();

  const hasPartner = !!userProfile?.profile?.partnerId;
  const partnerDisplayName =
    partnerProfile?.profile?.displayName || partnerProfile?.user?.name || partnerProfile?.user?.email || "partner";

  // Set all families as selected by default when families load and we're not editing
  useEffect(() => {
    if (userFamilies && userFamilies.length > 0 && !editingGiftId && !showAddForm) {
      setSelectedFamilies(userFamilies.map((f) => f.id));
    }
  }, [userFamilies, editingGiftId, showAddForm, familyId]);

  // Handle scraping when user clicks Continue on step 1
  const handleContinueFromStep1 = async () => {
    // If URL is provided, scrape it before moving to step 2
    if (url.trim()) {
      setIsScrapingImage(true);
      try {
        const scrapedData = await scrapeDataFromUrl(normalizeUrl(url.trim()));

        // Update image if found
        if (scrapedData.imageUrl) {
          setImageUrl(scrapedData.imageUrl);
        }

        // Update gift name if found and not already set
        if (scrapedData.title && !giftName.trim()) {
          setGiftName(scrapedData.title);
        }

        // Update price if found and not already set
        if (scrapedData.price && !price.trim()) {
          setPrice(scrapedData.price);
        }

        // Show feedback based on result
        if (scrapedData.success) {
          const foundItems = [];
          if (scrapedData.imageUrl) foundItems.push("image");
          if (scrapedData.title) foundItems.push("name");
          if (scrapedData.price) foundItems.push("price");

          if (foundItems.length > 0) {
            toast.success(`Found product ${foundItems.join(", ")}${scrapedData.usedProxy ? " (via proxy)" : ""}`);
          }
        } else {
          // Show appropriate error message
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
        // Unexpected error
        toast.error("An unexpected error occurred while scraping. You can add details manually.");
      } finally {
        setIsScrapingImage(false);
        // Always move to step 2, even if scraping failed or timed out
        setCurrentStep(2);
      }
    } else {
      // No URL, move to step 2 immediately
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

      // Handle image upload if file is selected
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

      // Handle image URL input
      if (imageUrlInput.trim() && !imageFile) {
        finalImageUrl = imageUrlInput.trim();
      }

      if (editingGiftId) {
        // Update existing gift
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
        // Add new gift - need to create gift first to get ID for image upload
        if (imageFile && user) {
          // Create gift first to get ID
          const giftId = await addGift({
            name: giftName.trim(),
            description: description.trim() || undefined,
            url: url.trim() ? normalizeUrl(url.trim()) : undefined,
            price: price.trim() || undefined,
            imageUrl: undefined, // Will update after upload
            sharedWithFamilies: selectedFamilies,
            isShared: hasPartner && isShared ? true : undefined,
          });
          // Upload image with actual gift ID
          try {
            const uploadedUrl = await uploadGiftImage(user.uid, giftId, imageFile);
            // Update gift with image URL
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
      // Reset form
      setGiftName("");
      setDescription("");
      setUrl("");
      setPrice("");
      setImageUrl("");
      setImageFile(null);
      setImageUrlInput("");
      setSelectedFamilies(userFamilies?.map((f) => f.id) || [familyId]);
      setIsShared(false);
      setCurrentStep(1);
      setShowAddForm(false);
      setEditingGiftId(null);
      previousUrlRef.current = "";
    } catch (error) {
      console.error("Add/Update gift error:", error);
      toast.error(editingGiftId ? "Failed to update gift" : "Failed to add gift");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditGift = (gift: Gift & { isPurchased: boolean; purchasedBy: string | null; isOwner: boolean }) => {
    setEditingGiftId(gift.id);
    setGiftName(gift.name);
    setDescription(gift.description || "");
    setUrl(gift.url ? displayUrl(gift.url) : "");
    setPrice(gift.price || "");
    setImageUrl(gift.imageUrl || "");
    setImageFile(null);
    setImageUrlInput("");
    setSelectedFamilies(gift.sharedWithFamilies || [familyId]);
    setIsShared(gift.isShared || false);
    setCurrentStep(2); // Start at step 2 (Details) when editing
    previousUrlRef.current = gift.url || "";
    setShowAddForm(true);
  };

  const handleCancelEdit = () => {
    setShowAddForm(false);
    setEditingGiftId(null);
    setGiftName("");
    setDescription("");
    setUrl("");
    setPrice("");
    setImageUrl("");
    setImageFile(null);
    setImageUrlInput("");
    setSelectedFamilies(userFamilies?.map((f) => f.id) || [familyId]);
    setIsShared(false);
    setCurrentStep(1);
    previousUrlRef.current = "";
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
      setImageUrlInput(""); // Clear URL input when file is selected
      // Create preview URL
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
      setImageFile(null); // Clear file when URL is entered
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

  const handleFamilyToggle = (familyIdToToggle: FirestoreId) => {
    setSelectedFamilies((prev) =>
      prev.includes(familyIdToToggle) ? prev.filter((id) => id !== familyIdToToggle) : [...prev, familyIdToToggle]
    );
  };

  const handleRemoveGift = async (giftId: FirestoreId) => {
    try {
      await removeGift(giftId);
      toast.success("Gift removed from your wishlist");
    } catch {
      toast.error("Failed to remove gift");
    }
  };

  // Normalize URL by adding https:// if missing
  const normalizeUrl = (url: string): string => {
    const trimmed = url.trim();
    if (!trimmed) return trimmed;
    // If it already has a protocol, return as is
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
    // Otherwise, add https://
    return `https://${trimmed}`;
  };

  // Strip protocol and www. from URL for display
  const displayUrl = (url: string): string => {
    if (!url) return "";
    let cleaned = url.trim();
    // Remove protocol
    cleaned = cleaned.replace(/^https?:\/\//i, "");
    // Remove www.
    cleaned = cleaned.replace(/^www\./i, "");
    return cleaned;
  };

  if (familiesLoading || giftsLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <Card>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-slate-100 mb-6">My Wishlist</h2>

        {/* Existing Gifts List */}
        {gifts && gifts.length > 0 ? (
          <div className="space-y-4 mb-6">
            {gifts
              .filter((gift) => !gift.isRemoved)
              .map((gift) => (
                <div
                  key={gift.id}
                  className="bg-gray-50 dark:bg-slate-700/50 rounded-lg border border-gray-200 dark:border-slate-600 p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex gap-4">
                        {gift.imageUrl && (
                          <CachedImage
                            src={gift.imageUrl}
                            alt={gift.name}
                            preload={true}
                            className="w-24 h-24 object-cover rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
                            onClick={() => setLightboxImage(gift.imageUrl || null)}
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-gray-900 dark:text-slate-100 mb-1">{gift.name}</h3>
                          {gift.description && (
                            <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">{gift.description}</p>
                          )}
                          <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                            {gift.price && <span>💰 {gift.price}</span>}
                            {gift.url && (
                              <a
                                href={normalizeUrl(gift.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:text-primary-hover flex items-center gap-1"
                              >
                                🔗 View Link
                              </a>
                            )}
                            {gift.createdAt && <span>📅 Added {new Date(gift.createdAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      <Button
                        onClick={() => {
                          handleEditGift(gift);
                        }}
                        variant="ghost"
                        size="sm"
                      >
                        Edit
                      </Button>
                      <Button
                        onClick={() => {
                          void handleRemoveGift(gift.id);
                        }}
                        variant="danger"
                        size="sm"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <EmptyState icon="🎁" title="No gifts in your wishlist yet" />
        )}

        {/* Add Gift Button / Form */}
        {!showAddForm ? (
          <Button
            onClick={() => {
              // Set all families as selected when opening add form
              if (userFamilies && userFamilies.length > 0) {
                setSelectedFamilies(userFamilies.map((f) => f.id));
              }
              setCurrentStep(1);
              setShowAddForm(true);
            }}
            className="w-full flex items-center justify-center gap-2"
            size="lg"
          >
            <span className="text-xl">+</span>
            <span>Add Gift</span>
          </Button>
        ) : (
          <div className="border-t border-gray-200 dark:border-slate-700 pt-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 mb-4">
              {editingGiftId ? "Edit Gift" : "Add New Gift"}
            </h3>

            {/* Step Indicator */}
            <div className="flex items-center justify-center gap-2 mb-6">
              <div className={`flex items-center ${currentStep >= 1 ? "text-primary" : "text-gray-400"}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 1 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
                >
                  1
                </div>
                <span className="ml-2 text-sm font-medium hidden sm:inline">URL</span>
              </div>
              <div className={`h-1 w-12 ${currentStep >= 2 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
              <div className={`flex items-center ${currentStep >= 2 ? "text-primary" : "text-gray-400"}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 2 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
                >
                  2
                </div>
                <span className="ml-2 text-sm font-medium hidden sm:inline">Details</span>
              </div>
              <div className={`h-1 w-12 ${currentStep >= 3 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
              <div className={`flex items-center ${currentStep >= 3 ? "text-primary" : "text-gray-400"}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 3 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
                >
                  3
                </div>
                <span className="ml-2 text-sm font-medium hidden sm:inline">Link & Media</span>
              </div>
              <div className={`h-1 w-12 ${currentStep >= 4 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
              <div className={`flex items-center ${currentStep >= 4 ? "text-primary" : "text-gray-400"}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 4 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
                >
                  4
                </div>
                <span className="ml-2 text-sm font-medium hidden sm:inline">Sharing</span>
              </div>
            </div>

            {/* Step 1: URL Input */}
            {currentStep === 1 && (
              <div className="space-y-6">
                {isScrapingImage ? (
                  // Loading state
                  <div className="flex flex-col items-center justify-center py-12 space-y-4">
                    <LoadingSpinner size="lg" />
                    <p className="text-lg font-medium text-gray-900 dark:text-slate-100">
                      Fetching Product Information
                    </p>
                  </div>
                ) : (
                  // Normal form state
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
                      <Button type="button" onClick={handleCancelEdit} variant="secondary" className="flex-1">
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        onClick={() => {
                          void handleContinueFromStep1();
                        }}
                        className="flex-1"
                      >
                        {url.trim() ? "Continue" : "Skip"}
                      </Button>
                    </div>
                  </>
                )}

                {/* Cancel button always visible, even during loading */}
                {isScrapingImage && (
                  <div className="flex gap-3 pt-4">
                    <Button type="button" onClick={handleCancelEdit} variant="secondary" className="flex-1">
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
                className="space-y-6"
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
                className="space-y-6"
              >
                {/* <div>
                  <Label>Price Range (optional)</Label>
                  <Input type="text" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$50-100" />
                </div> */}

                {/* Image Section */}
                <div>
                  <Label>Image (optional)</Label>
                  <div className="space-y-3">
                    {/* Image Preview */}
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

                    {/* Upload Image - Only show if no image */}
                    {!imageUrl && (
                      <>
                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleImageFileChange}
                            className="hidden"
                            id="image-upload"
                          />
                          <label
                            htmlFor="image-upload"
                            className="inline-flex items-center justify-center px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700 text-sm text-gray-700 dark:text-slate-200"
                          >
                            📤 Upload Image
                          </label>
                        </div>

                        {/* Or Divider */}
                        {(imageFile || imageUrlInput) && (
                          <div className="text-center text-sm text-gray-500 dark:text-gray-400">or</div>
                        )}

                        {/* Paste Image URL */}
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
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAddGift(e);
                }}
                className="space-y-6"
              >
                {/* Shared with Partner - Only show if partner exists */}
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

                {/* Family Selection */}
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
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      Select which families can see this gift
                    </p>
                  </div>
                )}

                <div className="flex gap-3 pt-4">
                  <Button type="button" onClick={() => setCurrentStep(3)} variant="secondary" className="flex-1">
                    Back
                  </Button>
                  <Button
                    type="submit"
                    disabled={isLoading || !giftName.trim() || selectedFamilies.length === 0}
                    className="flex-1"
                  >
                    {isLoading
                      ? editingGiftId
                        ? "Updating..."
                        : "Adding..."
                      : editingGiftId
                        ? "Update Gift"
                        : "Add Gift"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Card>

      {/* Lightbox */}
      <Lightbox
        isOpen={!!lightboxImage}
        onClose={() => setLightboxImage(null)}
        imageUrl={lightboxImage || ""}
        alt="Gift image"
      />
    </div>
  );
}
