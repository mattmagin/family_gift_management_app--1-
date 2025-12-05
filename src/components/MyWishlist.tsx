import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  useAllUserGifts,
  useUserFamilies,
  useAddGift,
  useUpdateGift,
  useRemoveGift,
  useUserProfile,
} from "../lib/useFirestore";
import { FirestoreId, Gift } from "../lib/firestore";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, LoadingSpinner, EmptyState, Modal, Lightbox, CachedImage } from "./ui";
import { useAuth } from "../lib/firebaseAuth";
import { uploadGiftImage } from "../lib/storage";
import { scrapeDataFromUrl } from "../lib/imageScraper";
import { imageCache } from "../lib/imageCache";

export function MyWishlist() {
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingGiftId, setEditingGiftId] = useState<FirestoreId | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [selectedGiftDetail, setSelectedGiftDetail] = useState<
    (Gift & { isPurchased: boolean; purchasedBy: string | null; sharedWithFamilyNames: string[] }) | null
  >(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousUrlRef = useRef<string>("");

  // View mode state (list or grid)
  const [viewMode, setViewMode] = useState<"list" | "grid">(() => {
    try {
      const saved = localStorage.getItem("wishlistViewMode");
      return saved === "grid" || saved === "list" ? saved : "list";
    } catch {
      return "list";
    }
  });

  // Save view mode to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("wishlistViewMode", viewMode);
    } catch (error) {
      console.error("Error saving view mode to localStorage:", error);
    }
  }, [viewMode]);
  const { user } = useAuth();
  const { families: userFamilies, loading: familiesLoading } = useUserFamilies();
  const { gifts, loading: giftsLoading } = useAllUserGifts();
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
  }, [userFamilies, editingGiftId, showAddForm]);

  // Check for addGift URL parameter and open the form
  useEffect(() => {
    const addGiftParam = searchParams.get("addGift");
    if (addGiftParam === "true" && !showAddForm && userFamilies && userFamilies.length > 0) {
      // Set all families as selected when opening add form
      setSelectedFamilies(userFamilies.map((f) => f.id));
      setEditingGiftId(null);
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
      setShowAddForm(true);
      // Remove the parameter from URL
      const params = new URLSearchParams(searchParams);
      params.delete("addGift");
      setSearchParams(params, { replace: true });
    }
  }, [searchParams, showAddForm, userFamilies, setSearchParams]);

  // Preload images when gifts are loaded
  useEffect(() => {
    if (gifts && gifts.length > 0) {
      const imageUrls = gifts
        .filter((gift) => gift.imageUrl)
        .map((gift) => gift.imageUrl)
        .filter((url): url is string => !!url);

      if (imageUrls.length > 0) {
        imageCache.preloadBatch(imageUrls).catch(() => {
          // Silently fail - images will load normally
        });
      }
    }
  }, [gifts]);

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
          // Always include isShared when editing - send false to unset, true to set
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
      setSelectedFamilies(userFamilies?.map((f) => f.id) || []);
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

  const handleEditGift = (
    gift: Gift & { isPurchased: boolean; purchasedBy: string | null; sharedWithFamilyNames: string[] }
  ) => {
    setEditingGiftId(gift.id);
    setGiftName(gift.name);
    setDescription(gift.description || "");
    setUrl(gift.url ? displayUrl(gift.url) : "");
    setPrice(gift.price || "");
    setImageUrl(gift.imageUrl || "");
    setImageFile(null);
    setImageUrlInput("");
    setSelectedFamilies(gift.sharedWithFamilies || []);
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
    setSelectedFamilies(userFamilies?.map((f) => f.id) || []);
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

  const handleFamilyToggle = (familyId: FirestoreId) => {
    setSelectedFamilies((prev) =>
      prev.includes(familyId) ? prev.filter((id) => id !== familyId) : [...prev, familyId]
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

  if (familiesLoading || giftsLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6 px-2 sm:px-0">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 py-3 bg-gray-50 dark:bg-slate-900 -mx-2 sm:-mx-0 px-2 sm:px-0 border-b border-gray-200 dark:border-slate-700 mb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-slate-100">My Wishlist</h2>
        <Button
          onClick={() => {
            // Set all families as selected when opening add form
            if (userFamilies && userFamilies.length > 0) {
              setSelectedFamilies(userFamilies.map((f) => f.id));
            }
            setEditingGiftId(null);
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
            setShowAddForm(true);
          }}
          className="flex items-center justify-center gap-2 min-h-[44px]"
          size="lg"
        >
          <span className="text-xl">+</span>
          <span className="hidden sm:inline">Add Gift</span>
        </Button>
      </div>

      {/* Add/Edit Gift Form Modal */}
      <Modal isOpen={showAddForm} onClose={handleCancelEdit} title={editingGiftId ? "Edit Gift" : "Add New Gift"}>
        {/* Step Indicator */}
        {editingGiftId ? (
          // 2-step indicator for editing
          <div className="flex items-center justify-center gap-2 mb-6">
            <div className={`flex items-center ${currentStep >= 2 ? "text-primary" : "text-gray-400"}`}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 2 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
              >
                1
              </div>
              <span className="ml-2 text-sm font-medium hidden sm:inline">Details</span>
            </div>
            <div className={`h-1 w-12 ${currentStep >= 3 ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"}`} />
            <div className={`flex items-center ${currentStep >= 3 ? "text-primary" : "text-gray-400"}`}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${currentStep >= 3 ? "bg-primary text-white" : "bg-gray-200 dark:bg-slate-700 text-gray-500"}`}
              >
                2
              </div>
              <span className="ml-2 text-sm font-medium hidden sm:inline">Sharing</span>
            </div>
          </div>
        ) : (
          // 3-step indicator for adding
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
              <span className="ml-2 text-sm font-medium hidden sm:inline">Sharing</span>
            </div>
          </div>
        )}

        {/* Step 1: URL Input (only for adding new gifts) */}
        {!editingGiftId && currentStep === 1 && (
          <div className="space-y-6">
            {isScrapingImage ? (
              // Loading state
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <LoadingSpinner size="lg" />
                <p className="text-lg font-medium text-gray-900 dark:text-slate-100">Fetching Product Information</p>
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

        {/* Step 2: Review Name, Description, Price, Image */}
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
                        id="image-upload-wishlist"
                      />
                      <label
                        htmlFor="image-upload-wishlist"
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

        {/* Step 3: Sharing Options */}
        {currentStep === 3 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAddGift(e);
            }}
            className="space-y-4"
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

      {/* View Toggle */}
      {gifts && gifts.length > 0 && (
        <div className="flex justify-end mb-4">
          <div className="flex items-center gap-0.5 border border-gray-300 dark:border-slate-600 rounded-full p-1">
            <button
              onClick={() => setViewMode("list")}
              className={`px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-primary text-white"
                  : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700"
              }`}
              aria-label="List view"
            >
              ☰ <span className="hidden sm:inline">List</span>
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={`px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                viewMode === "grid"
                  ? "bg-primary text-white"
                  : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700"
              }`}
              aria-label="Grid view"
            >
              ⊞ <span className="hidden sm:inline">Grid</span>
            </button>
          </div>
        </div>
      )}

      {/* Existing Gifts List View */}
      {gifts && gifts.length > 0 ? (
        viewMode === "list" ? (
          <div className="space-y-2 sm:space-y-4">
            {gifts.map((gift) => (
              <div
                key={gift.id}
                onClick={() => {
                  // On mobile, open detail modal. On desktop, keep existing behavior
                  if (window.innerWidth < 640) {
                    setSelectedGiftDetail(gift);
                  }
                }}
                className={`bg-gray-50 dark:bg-slate-700/50 rounded-lg border border-gray-200 dark:border-slate-600 ${
                  gift.isPurchased ? "opacity-60 grayscale" : ""
                } ${
                  // Make clickable on mobile only
                  "sm:cursor-default cursor-pointer"
                }`}
              >
                {/* Mobile: Compact single-line view */}
                <div className="flex items-center gap-3 p-3 sm:hidden">
                  {/* Image */}
                  <div
                    className={`w-16 h-16 rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 flex items-center justify-center bg-gray-100 dark:bg-slate-700 ${
                      gift.isPurchased ? "opacity-50" : ""
                    }`}
                  >
                    {gift.imageUrl ? (
                      <CachedImage
                        src={gift.imageUrl}
                        alt={gift.name}
                        preload={true}
                        className="w-full h-full object-cover rounded-lg"
                      />
                    ) : (
                      <div
                        className={`text-2xl ${gift.isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-300 dark:text-slate-600"}`}
                      >
                        🎁
                      </div>
                    )}
                  </div>
                  {/* Name */}
                  <div className="flex-1 min-w-0">
                    <h3
                      className={`font-semibold text-base truncate ${
                        gift.isPurchased
                          ? "line-through text-gray-400 dark:text-gray-500"
                          : "text-gray-900 dark:text-slate-100"
                      }`}
                    >
                      {gift.name}
                    </h3>
                  </div>
                </div>

                {/* Desktop: Full detailed view */}
                <div className="hidden sm:block p-4">
                  <div className="flex flex-row items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-row gap-4">
                        {/* Image - Always show, either actual image or placeholder */}
                        <div
                          className={`w-20 h-20 rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 flex items-center justify-center bg-gray-100 dark:bg-slate-700 ${
                            gift.isPurchased ? "opacity-50" : ""
                          }`}
                        >
                          {gift.imageUrl ? (
                            <CachedImage
                              src={gift.imageUrl}
                              alt={gift.name}
                              preload={true}
                              className="w-full h-full object-cover rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => !gift.isPurchased && setLightboxImage(gift.imageUrl || null)}
                            />
                          ) : (
                            <div
                              className={`text-3xl sm:text-4xl ${gift.isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-300 dark:text-slate-600"}`}
                            >
                              🎁
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-row items-center gap-2 mb-1">
                            <h3
                              className={`font-semibold text-lg ${
                                gift.isPurchased
                                  ? "line-through text-gray-400 dark:text-gray-500"
                                  : "text-gray-900 dark:text-slate-100"
                              }`}
                            >
                              {gift.name}
                            </h3>
                            {gift.isPurchased && (
                              <span className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-2 py-1 rounded-full font-semibold">
                                ✓ Purchased
                              </span>
                            )}
                          </div>
                          {gift.description && (
                            <p
                              className={`text-base mb-2 ${
                                gift.isPurchased
                                  ? "text-gray-400 dark:text-gray-500"
                                  : "text-gray-600 dark:text-gray-400"
                              }`}
                            >
                              {gift.description}
                            </p>
                          )}
                          <div
                            className={`flex flex-wrap gap-4 text-sm mb-2 ${
                              gift.isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-500 dark:text-gray-400"
                            }`}
                          >
                            {gift.price && <span>💰 {gift.price}</span>}
                            {gift.url && (
                              <a
                                href={normalizeUrl(gift.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`flex items-center gap-1 ${
                                  gift.isPurchased
                                    ? "text-gray-400 dark:text-gray-500 cursor-not-allowed"
                                    : "text-primary hover:text-primary-hover"
                                }`}
                                onClick={(e) => gift.isPurchased && e.preventDefault()}
                              >
                                🔗 View Link
                              </a>
                            )}
                            {gift.createdAt && <span>📅 Added {new Date(gift.createdAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                      </div>
                      {gift.isShared && (
                        <div className="mt-2">
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300">
                            💑 Shared with {partnerDisplayName}
                          </span>
                        </div>
                      )}
                      {gift.sharedWithFamilyNames && gift.sharedWithFamilyNames.length > 0 && (
                        <div className="mt-2">
                          <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Shared with:</p>
                          <div className="flex flex-wrap gap-2">
                            {gift.sharedWithFamilyNames.map((familyName, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300"
                              >
                                👥 {familyName}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 w-auto">
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditGift(gift);
                        }}
                        variant="ghost"
                        size="sm"
                        className="flex-none min-h-[44px]"
                      >
                        Edit
                      </Button>
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleRemoveGift(gift.id);
                        }}
                        variant="danger"
                        size="sm"
                        className="flex-none min-h-[44px]"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Grid View */
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {gifts.map((gift) => (
              <div
                key={gift.id}
                onClick={() => setSelectedGiftDetail(gift)}
                className={`bg-gray-50 dark:bg-slate-700/50 rounded-lg border border-gray-200 dark:border-slate-600 overflow-hidden flex flex-col cursor-pointer hover:shadow-md transition-shadow ${
                  gift.isPurchased ? "opacity-60 grayscale" : ""
                }`}
              >
                {/* Image */}
                <div className="relative w-full aspect-square bg-gray-100 dark:bg-slate-700 flex items-center justify-center">
                  {gift.imageUrl ? (
                    <CachedImage
                      src={gift.imageUrl}
                      alt={gift.name}
                      preload={true}
                      className={`w-full h-full object-cover ${gift.isPurchased ? "opacity-50" : ""}`}
                    />
                  ) : (
                    <div
                      className={`text-4xl ${gift.isPurchased ? "text-gray-400 dark:text-slate-500" : "text-gray-300 dark:text-slate-600"}`}
                    >
                      🎁
                    </div>
                  )}
                  {gift.isPurchased && (
                    <span className="absolute top-1 right-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-1.5 py-0.5 rounded-full font-semibold">
                      ✓
                    </span>
                  )}
                </div>

                {/* Name */}
                <div className="p-2 h-12 flex items-center justify-center">
                  <h3
                    className={`font-semibold text-xs sm:text-sm line-clamp-2 text-center ${
                      gift.isPurchased
                        ? "line-through text-gray-400 dark:text-gray-500"
                        : "text-gray-900 dark:text-slate-100"
                    }`}
                  >
                    {gift.name}
                  </h3>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <EmptyState
          icon="🎁"
          title="No gifts in your wishlist yet"
          description="Add gifts and choose which families can see them"
        />
      )}

      {/* Gift Detail Modal (Mobile) */}
      <Modal isOpen={!!selectedGiftDetail} onClose={() => setSelectedGiftDetail(null)} title={selectedGiftDetail?.name}>
        {selectedGiftDetail && (
          <div className="space-y-4">
            {/* Image */}
            {selectedGiftDetail.imageUrl && (
              <div className="w-full rounded-lg border border-gray-300 dark:border-slate-600 overflow-hidden bg-gray-100 dark:bg-slate-700">
                <CachedImage
                  src={selectedGiftDetail.imageUrl}
                  alt={selectedGiftDetail.name}
                  preload={true}
                  className="w-full h-auto object-cover cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={() => setLightboxImage(selectedGiftDetail.imageUrl || null)}
                />
              </div>
            )}

            {/* Description */}
            {selectedGiftDetail.description && (
              <div>
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Description</p>
                <p className="text-base text-gray-900 dark:text-slate-100">{selectedGiftDetail.description}</p>
              </div>
            )}

            {/* Details */}
            <div className="space-y-2">
              {selectedGiftDetail.price && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-500 dark:text-gray-400">💰</span>
                  <span className="text-gray-900 dark:text-slate-100">{selectedGiftDetail.price}</span>
                </div>
              )}
              {selectedGiftDetail.url && (
                <a
                  href={normalizeUrl(selectedGiftDetail.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-primary hover:text-primary-hover"
                >
                  <span>🔗</span>
                  <span>View Link</span>
                </a>
              )}
              {selectedGiftDetail.createdAt && (
                <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                  <span>📅</span>
                  <span>Added {new Date(selectedGiftDetail.createdAt).toLocaleDateString()}</span>
                </div>
              )}
            </div>

            {/* Shared badges */}
            {selectedGiftDetail.isShared && (
              <div>
                <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300">
                  💑 Shared with {partnerDisplayName}
                </span>
              </div>
            )}
            {selectedGiftDetail.sharedWithFamilyNames && selectedGiftDetail.sharedWithFamilyNames.length > 0 && (
              <div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Shared with:</p>
                <div className="flex flex-wrap gap-2">
                  {selectedGiftDetail.sharedWithFamilyNames.map((familyName, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300"
                    >
                      👥 {familyName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-4 border-t border-gray-200 dark:border-slate-700">
              <Button
                onClick={() => {
                  handleEditGift(selectedGiftDetail);
                  setSelectedGiftDetail(null);
                }}
                variant="ghost"
                size="sm"
                className="w-full min-h-[44px]"
              >
                Edit
              </Button>
              <Button
                onClick={() => {
                  void handleRemoveGift(selectedGiftDetail.id);
                  setSelectedGiftDetail(null);
                }}
                variant="danger"
                size="sm"
                className="w-full min-h-[44px]"
              >
                Remove
              </Button>
            </div>
          </div>
        )}
      </Modal>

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
