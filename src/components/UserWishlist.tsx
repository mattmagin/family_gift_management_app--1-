import { useState, useEffect, useMemo } from "react";
import {
  useUserGifts,
  useUserProfile,
  useUserFamilies,
  useAddGift,
  useRemoveGift,
  useUpdateGift,
  useMarkGiftAsPurchased,
  useUnmarkGiftAsPurchased,
} from "../lib/useFirestore";
import { FirestoreId, Gift } from "../lib/firestore";
import { toast } from "sonner";
import { Button, Input, Textarea, Label, LoadingSpinner, EmptyState, Modal, Lightbox, CachedImage, Avatar } from "./ui";
import { imageCache } from "../lib/imageCache";

interface UserWishlistProps {
  userId: FirestoreId;
  familyId: FirestoreId;
  userName: string;
  isOwnList: boolean;
  onBack: () => void;
  openAddForm?: boolean;
}

export function UserWishlist({
  userId,
  familyId,
  userName,
  isOwnList,
  onBack,
  openAddForm = false,
}: UserWishlistProps) {
  const [showAddForm, setShowAddForm] = useState(openAddForm);
  const [editingGiftId, setEditingGiftId] = useState<FirestoreId | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showUnpurchaseConfirm, setShowUnpurchaseConfirm] = useState(false);
  const [giftToUnpurchase, setGiftToUnpurchase] = useState<FirestoreId | null>(null);
  const [showProfileDetails, setShowProfileDetails] = useState(false);
  const [showOwnedItems, setShowOwnedItems] = useState(false);
  const [selectedGiftDetail, setSelectedGiftDetail] = useState<
    (Gift & { isPurchased: boolean; purchasedBy: string | null; isOwner: boolean }) | null
  >(null);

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

  // Update showAddForm when openAddForm prop changes
  useEffect(() => {
    if (openAddForm) {
      setShowAddForm(true);
    }
  }, [openAddForm]);

  const [giftName, setGiftName] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [selectedFamilies, setSelectedFamilies] = useState<FirestoreId[]>([familyId]);
  const [isLoading, setIsLoading] = useState(false);

  // Load filters from localStorage on mount (only runs once)
  const initialFilters = useMemo(() => {
    try {
      const saved = localStorage.getItem("wishlistFilters");
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          purchaseFilter: (parsed.purchaseFilter || "all") as "all" | "purchased" | "unpurchased",
          // priceRange: parsed.priceRange || null,
          sortBy: (parsed.sortBy || "unpurchased-first") as
            | "purchased-first"
            | "unpurchased-first"
            | "date-newest"
            | "date-oldest"
            | "name-asc"
            | "name-desc"
            | "price-asc"
            | "price-desc",
        };
      }
    } catch (error) {
      console.error("Error loading filters from localStorage:", error);
    }
    return {
      purchaseFilter: "all" as const,
      // priceRange: null as { min: number; max: number } | null,
      sortBy: "unpurchased-first" as const,
    };
  }, []);

  // Filter and sort state (only for other people's wishlists) - loaded from localStorage
  const [purchaseFilter, setPurchaseFilter] = useState<"all" | "purchased" | "unpurchased">(
    initialFilters.purchaseFilter
  );
  // const [priceRange, setPriceRange] = useState<{ min: number; max: number } | null>(initialFilters.priceRange);
  const [sortBy, setSortBy] = useState<
    | "purchased-first"
    | "unpurchased-first"
    | "date-newest"
    | "date-oldest"
    | "name-asc"
    | "name-desc"
    | "price-asc"
    | "price-desc"
  >(initialFilters.sortBy);

  // Save filters to localStorage whenever they change (persist across all wishlists)
  useEffect(() => {
    try {
      localStorage.setItem(
        "wishlistFilters",
        JSON.stringify({
          purchaseFilter,
          // priceRange,
          sortBy,
        })
      );
    } catch (error) {
      console.error("Error saving filters to localStorage:", error);
    }
  }, [purchaseFilter, /* priceRange, */ sortBy]);

  const { gifts, loading: giftsLoading } = useUserGifts(userId, familyId);
  const { profile: userProfile, loading: profileLoading } = useUserProfile(userId);
  const { families: userFamilies, loading: familiesLoading } = useUserFamilies();

  // Set all families as selected by default when families load and we're not editing
  useEffect(() => {
    if (userFamilies && userFamilies.length > 0 && !editingGiftId && !showAddForm) {
      setSelectedFamilies(userFamilies.map((f) => f.id));
    }
  }, [userFamilies, editingGiftId, showAddForm, familyId]);

  // Preload images when gifts are loaded
  useEffect(() => {
    if (gifts && gifts.length > 0) {
      const imageUrls = gifts
        .filter((gift) => gift.imageUrl && !gift.isRemoved)
        .map((gift) => gift.imageUrl)
        .filter((url): url is string => !!url);

      // Also preload profile image
      const profileImageUrl = userProfile?.profile?.profileImageUrl;
      const allUrls = profileImageUrl ? [...imageUrls, profileImageUrl] : imageUrls;

      if (allUrls.length > 0) {
        imageCache.preloadBatch(allUrls).catch(() => {
          // Silently fail - images will load normally
        });
      }
    }
  }, [gifts, userProfile?.profile?.profileImageUrl]);
  const addGift = useAddGift();
  const updateGift = useUpdateGift();
  const removeGift = useRemoveGift();
  const markAsPurchased = useMarkGiftAsPurchased();
  const unmarkAsPurchased = useUnmarkGiftAsPurchased();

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

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftName.trim()) return;

    setIsLoading(true);
    try {
      if (editingGiftId) {
        // Update existing gift
        await updateGift(editingGiftId, {
          name: giftName.trim(),
          description: description.trim() || undefined,
          url: url.trim() ? normalizeUrl(url.trim()) : undefined,
          price: price.trim() || undefined,
          sharedWithFamilies: selectedFamilies,
        });
        toast.success("Gift updated!");
      } else {
        // Add new gift
        await addGift({
          name: giftName.trim(),
          description: description.trim() || undefined,
          url: url.trim() ? normalizeUrl(url.trim()) : undefined,
          price: price.trim() || undefined,
          sharedWithFamilies: selectedFamilies,
        });
        toast.success("Gift added to your wishlist!");
      }
      setGiftName("");
      setDescription("");
      setUrl("");
      setPrice("");
      setSelectedFamilies(userFamilies?.map((f) => f.id) || [familyId]);
      setShowAddForm(false);
      setEditingGiftId(null);
    } catch {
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
    setSelectedFamilies(gift.sharedWithFamilies || [familyId]);
    setShowAddForm(true);
  };

  const handleCancelEdit = () => {
    setShowAddForm(false);
    setEditingGiftId(null);
    setGiftName("");
    setDescription("");
    setUrl("");
    setPrice("");
    setSelectedFamilies(userFamilies?.map((f) => f.id) || [familyId]);
  };

  const handleRemoveGift = async (giftId: FirestoreId) => {
    try {
      await removeGift(giftId);
      toast.success("Gift removed from your wishlist");
    } catch {
      toast.error("Failed to remove gift");
    }
  };

  const handleTogglePurchased = async (giftId: FirestoreId, isPurchased: boolean) => {
    if (isPurchased) {
      // Show confirmation dialog before unpurchasing
      setGiftToUnpurchase(giftId);
      setShowUnpurchaseConfirm(true);
    } else {
      // Mark as purchased immediately (no confirmation needed)
      try {
        await markAsPurchased(giftId);
        toast.success("Marked as purchased!");
      } catch (error) {
        console.error("Error marking as purchased:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        toast.error(`Failed to mark as purchased: ${errorMessage}`);
      }
    }
  };

  const handleConfirmUnpurchase = async () => {
    if (!giftToUnpurchase) return;

    try {
      await unmarkAsPurchased(giftToUnpurchase);
      toast.success("Unmarked as purchased");
      setShowUnpurchaseConfirm(false);
      setGiftToUnpurchase(null);
    } catch (error) {
      console.error("Error unmarking as purchased:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to unmark gift: ${errorMessage}`);
    }
  };

  const handleCancelUnpurchase = () => {
    setShowUnpurchaseConfirm(false);
    setGiftToUnpurchase(null);
  };

  const handleFamilyToggle = (familyId: FirestoreId) => {
    setSelectedFamilies((prev) =>
      prev.includes(familyId) ? prev.filter((id) => id !== familyId) : [...prev, familyId]
    );
  };

  const displayName = userProfile?.profile?.displayName || userName;

  // Helper function to extract numeric price values from price strings
  // const extractPriceValues = (priceStr: string | undefined): { min: number; max: number } | null => {
  //   if (!priceStr) return null;
  //
  //   // Remove currency symbols and whitespace
  //   const cleaned = priceStr.replace(/[$,\s]/g, '');
  //
  //   // Try to match range patterns like "50-100", "50.99-100.99"
  //   const rangeMatch = cleaned.match(/(\d+\.?\d*)\s*-\s*(\d+\.?\d*)/);
  //   if (rangeMatch) {
  //     return {
  //       min: parseFloat(rangeMatch[1]),
  //       max: parseFloat(rangeMatch[2])
  //     };
  //   }
  //
  //   // Try to match single price like "99.99" or "50"
  //   const singleMatch = cleaned.match(/(\d+\.?\d*)/);
  //   if (singleMatch) {
  //     const value = parseFloat(singleMatch[1]);
  //     return { min: value, max: value };
  //   }
  //
  //   return null;
  // };

  // Calculate price bounds from all gifts
  // const calculatePriceBounds = () => {
  //   if (!gifts || gifts.length === 0) return { min: 0, max: 1000 };
  //
  //   const prices: number[] = [];
  //   gifts.forEach((gift) => {
  //     if (gift.price) {
  //       const extracted = extractPriceValues(gift.price);
  //       if (extracted) {
  //         prices.push(extracted.min);
  //         prices.push(extracted.max);
  //       }
  //     }
  //   });
  //
  //   if (prices.length === 0) return { min: 0, max: 1000 };
  //
  //   const min = Math.floor(Math.min(...prices));
  //   const max = Math.ceil(Math.max(...prices));
  //
  //   // Round to nice numbers
  //   const roundedMin = Math.max(0, Math.floor(min / 10) * 10);
  //   const roundedMax = Math.ceil(max / 10) * 10;
  //
  //   return { min: roundedMin, max: roundedMax };
  // };

  // const priceBounds = calculatePriceBounds();

  // Filter and sort logic (only for other people's wishlists)
  const filteredAndSortedGifts = gifts
    ?.filter((gift) => !gift.isRemoved)
    .filter((gift) => {
      if (isOwnList) return true; // No filtering for own list

      // Purchase filter
      if (purchaseFilter === "purchased" && !gift.isPurchased) return false;
      if (purchaseFilter === "unpurchased" && gift.isPurchased) return false;

      // Price range filter
      // if (priceRange) {
      //   if (!gift.price) return false; // Exclude gifts without price when range is set
      //
      //   const giftPrice = extractPriceValues(gift.price);
      //   if (!giftPrice) return false; // Exclude if we can't parse the price
      //
      //   // Check if gift price range overlaps with selected range
      //   // Gift overlaps if: gift.min <= selected.max && gift.max >= selected.min
      //   if (giftPrice.max < priceRange.min || giftPrice.min > priceRange.max) {
      //     return false;
      //   }
      // }

      return true;
    })
    .sort((a, b) => {
      if (isOwnList) return 0; // No sorting for own list

      switch (sortBy) {
        case "purchased-first": {
          // Purchased items first, then unpurchased
          if (a.isPurchased && !b.isPurchased) return -1;
          if (!a.isPurchased && b.isPurchased) return 1;
          // If both have same purchase status, sort by date (newest first) as secondary
          const dateAPurchased = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateBPurchased = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateBPurchased - dateAPurchased;
        }
        case "unpurchased-first": {
          // Unpurchased items first, then purchased
          if (!a.isPurchased && b.isPurchased) return -1;
          if (a.isPurchased && !b.isPurchased) return 1;
          // If both have same purchase status, sort by date (newest first) as secondary
          const dateAUnpurchased = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateBUnpurchased = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateBUnpurchased - dateAUnpurchased;
        }
        case "date-newest": {
          const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateB - dateA;
        }
        case "date-oldest": {
          const dateAOld = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const dateBOld = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return dateAOld - dateBOld;
        }
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "price-asc":
        case "price-desc": {
          // Extract numeric value from price string (e.g., "$50-100" -> 50)
          const extractPrice = (priceStr: string | undefined): number => {
            if (!priceStr) return Infinity; // Items without price go to end
            const match = priceStr.match(/\d+/);
            return match ? parseInt(match[0], 10) : Infinity;
          };
          const priceA = extractPrice(a.price);
          const priceB = extractPrice(b.price);

          if (sortBy === "price-asc") {
            return priceA - priceB;
          } else {
            // For descending: items with prices sorted high to low, items without price at end
            // Both items without price: equal
            if (priceA === Infinity && priceB === Infinity) return 0;
            // a has no price: a goes to end
            if (priceA === Infinity) return 1;
            // b has no price: b goes to end
            if (priceB === Infinity) return -1;
            // Both have prices: sort descending
            return priceB - priceA;
          }
        }
        default:
          return 0;
      }
    });

  if (giftsLoading || profileLoading || familiesLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-4 sm:space-y-6 px-2 sm:px-0">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-gray-50 dark:bg-slate-900 -mx-2 sm:-mx-0 px-2 sm:px-0 border-b border-gray-200 dark:border-slate-700 mb-4">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="text-primary hover:text-primary-hover flex items-center gap-2 min-h-[44px] text-sm sm:text-base"
            >
              ←
            </button>
            <Avatar src={userProfile?.profile?.profileImageUrl} alt={displayName} name={displayName} size="sm" />
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-slate-100">
                {isOwnList ? "My Wishlist" : `${displayName}'s Wishlist`}
              </h2>
              {/* Show owned items button - only for other people's wishlists */}
              {!isOwnList && userProfile?.profile?.ownedItems && userProfile.profile.ownedItems.length > 0 && (
                <button
                  onClick={() => {
                    // Open accordion if closed, toggle if open
                    if (!showProfileDetails) {
                      setShowProfileDetails(true);
                      setShowOwnedItems(true);
                    } else {
                      // If accordion is open, scroll to owned items section or toggle
                      setShowOwnedItems(!showOwnedItems);
                    }
                  }}
                  className={`text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center ${
                    showOwnedItems && showProfileDetails ? "text-primary" : ""
                  }`}
                  aria-label="View owned items"
                  title="View owned items"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                    />
                  </svg>
                </button>
              )}
              <button
                onClick={() => setShowProfileDetails(!showProfileDetails)}
                className={`text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-transform duration-200 min-h-[44px] min-w-[44px] flex items-center justify-center ${
                  showProfileDetails ? "rotate-180" : ""
                }`}
                aria-label="Toggle profile details"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          </div>

          {isOwnList && (
            <Button
              onClick={() => {
                // Set all families as selected when opening add form
                if (userFamilies && userFamilies.length > 0) {
                  setSelectedFamilies(userFamilies.map((f) => f.id));
                }
                setShowAddForm(true);
              }}
              className="flex items-center justify-center gap-2 min-h-[44px]"
              size="lg"
            >
              <span className="text-xl">+</span>
              <span className="hidden sm:inline">Add Gift</span>
            </Button>
          )}
        </div>

        {/* Profile Details Expandable Section */}
        {showProfileDetails && (
          <div className="pb-4 pt-2 border-t border-gray-200 dark:border-slate-700 transition-all duration-200 ease-out">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {userProfile?.profile?.birthday && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
                    Birthday
                  </p>
                  <p className="text-sm text-gray-900 dark:text-slate-100">
                    {new Date(userProfile.profile.birthday).toLocaleDateString("en-US", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              )}
              {userProfile?.profile?.favoriteColor && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
                    Favorite Color
                  </p>
                  <p className="text-sm text-gray-900 dark:text-slate-100">{userProfile.profile.favoriteColor}</p>
                </div>
              )}
              {userProfile?.profile?.interests && (
                <div className="sm:col-span-2">
                  <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
                    Description
                  </p>
                  <p className="text-sm text-gray-900 dark:text-slate-100">{userProfile.profile.interests}</p>
                </div>
              )}
              {!userProfile?.profile?.birthday &&
                !userProfile?.profile?.favoriteColor &&
                !userProfile?.profile?.interests &&
                (!userProfile?.profile?.ownedItems || userProfile.profile.ownedItems.length === 0) && (
                  <div className="sm:col-span-2">
                    <p className="text-sm text-gray-500 dark:text-gray-400 italic">
                      {isOwnList
                        ? "Update your profile to add more details about yourself."
                        : "No additional profile information available."}
                    </p>
                  </div>
                )}

              {/* Owned Items Section */}
              {userProfile?.profile?.ownedItems && userProfile.profile.ownedItems.length > 0 && (
                <div className="sm:col-span-2 mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">
                        Already Owns
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {isOwnList
                          ? "Items you already own (for inspiration)"
                          : `Get inspiration from items ${displayName} already has`}
                      </p>
                    </div>
                  </div>
                  {(isOwnList || showOwnedItems) && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3 mt-3">
                      {userProfile.profile.ownedItems.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden flex flex-col h-full hover:shadow-md transition-shadow"
                        >
                          {/* Image */}
                          <div className="relative w-full aspect-square bg-gray-100 dark:bg-slate-700 flex items-center justify-center">
                            {item.imageUrl ? (
                              <CachedImage
                                src={item.imageUrl}
                                alt={item.name}
                                preload={true}
                                className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-opacity"
                                onClick={() => setLightboxImage(item.imageUrl || null)}
                              />
                            ) : (
                              <div className="text-3xl sm:text-4xl text-gray-300 dark:text-slate-600">📦</div>
                            )}
                          </div>

                          {/* Content */}
                          <div className="p-2 sm:p-3 flex flex-col flex-1">
                            <h4 className="font-semibold mb-1 text-xs sm:text-sm text-gray-900 dark:text-slate-100 line-clamp-2">
                              {item.name}
                            </h4>

                            {item.description && (
                              <p className="text-xs mb-2 line-clamp-2 flex-1 text-gray-600 dark:text-gray-400">
                                {item.description}
                              </p>
                            )}

                            {item.url && (
                              <a
                                href={item.url.startsWith("http") ? item.url : `https://${item.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-primary hover:text-primary-hover mt-auto"
                              >
                                🔗 Link
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Gift Form Modal */}
      <Modal isOpen={showAddForm} onClose={handleCancelEdit} title={editingGiftId ? "Edit Gift" : "Add New Gift"}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAddGift(e);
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
            <Label>Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Any specific details, color preferences, etc."
              rows={3}
            />
          </div>

          {/* <div>
            <Label>Price Range</Label>
            <Input type="text" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$50-100" />
          </div> */}

          {/* Family Selection - Always show */}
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
            <Button type="button" onClick={handleCancelEdit} variant="secondary" className="flex-1">
              Cancel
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
      </Modal>

      {/* View Toggle (only for other people's wishlists) */}
      {!isOwnList && gifts && gifts.filter((gift) => !gift.isRemoved).length > 0 && (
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

      {/* View Toggle for own list */}
      {isOwnList && gifts && gifts.filter((gift) => !gift.isRemoved).length > 0 && (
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

      {/* Filter Modal */}
      <Modal isOpen={showFilterModal} onClose={() => setShowFilterModal(false)} title="Filter & Sort">
        <div className="space-y-6">
          {/* Purchase Status Pills */}
          <div>
            <Label className="mb-3 block">Purchase Status</Label>
            <div className="flex flex-wrap gap-2">
              {(["all", "purchased", "unpurchased"] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setPurchaseFilter(filter)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    purchaseFilter === filter
                      ? "bg-primary text-white shadow-sm"
                      : "bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600"
                  }`}
                >
                  {filter === "all" ? "All" : filter === "purchased" ? "Purchased" : "Not Purchased"}
                </button>
              ))}
            </div>
          </div>

          {/* Price Range Slider */}
          {/* <div>
            <Label className="mb-3 block">Price Range</Label>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400 mb-2">
                <span>${priceRange?.min ?? priceBounds.min}</span>
                <span>${priceRange?.max ?? priceBounds.max}</span>
              </div>
              <div className="relative" style={{ height: '40px', paddingTop: '12px' }}>
                <div className="absolute top-4 left-0 right-0 h-2 bg-gray-200 dark:bg-slate-600 rounded-lg pointer-events-none" />
                {priceRange && (
                  <div
                    className="absolute top-4 h-2 bg-purple-600 dark:bg-purple-500 rounded-lg pointer-events-none"
                    style={{
                      left: `${((priceRange.min - priceBounds.min) / (priceBounds.max - priceBounds.min)) * 100}%`,
                      width: `${((priceRange.max - priceRange.min) / (priceBounds.max - priceBounds.min)) * 100}%`,
                    }}
                  />
                )}
                <input
                  type="range"
                  min={priceBounds.min}
                  max={priceBounds.max}
                  value={priceRange?.min ?? priceBounds.min}
                  onChange={(e) => {
                    const newMin = parseInt(e.target.value);
                    const currentMax = priceRange?.max ?? priceBounds.max;
                    const finalMin = Math.min(newMin, currentMax);
                    const finalMax = currentMax;
                    if (finalMin === priceBounds.min && finalMax === priceBounds.max) {
                      setPriceRange(null);
                    } else {
                      setPriceRange({ min: finalMin, max: finalMax });
                    }
                  }}
                  className="absolute w-full h-4 bg-transparent appearance-none cursor-pointer"
                  style={{
                    top: '8px',
                    zIndex: 3,
                    pointerEvents: 'auto',
                  }}
                />
                <input
                  type="range"
                  min={priceBounds.min}
                  max={priceBounds.max}
                  value={priceRange?.max ?? priceBounds.max}
                  onChange={(e) => {
                    const newMax = parseInt(e.target.value);
                    const currentMin = priceRange?.min ?? priceBounds.min;
                    const finalMin = currentMin;
                    const finalMax = Math.max(newMax, currentMin);
                    if (finalMin === priceBounds.min && finalMax === priceBounds.max) {
                      setPriceRange(null);
                    } else {
                      setPriceRange({ min: finalMin, max: finalMax });
                    }
                  }}
                  className="absolute w-full h-4 bg-transparent appearance-none cursor-pointer"
                  style={{
                    top: '8px',
                    zIndex: 4,
                    pointerEvents: 'auto',
                  }}
                />
              </div>
              <style>{`
                input[type="range"] {
                  -webkit-appearance: none;
                  appearance: none;
                  background: transparent;
                }
                input[type="range"]::-webkit-slider-runnable-track {
                  height: 2px;
                  background: transparent;
                }
                input[type="range"]::-webkit-slider-thumb {
                  -webkit-appearance: none;
                  appearance: none;
                  width: 20px;
                  height: 20px;
                  border-radius: 50%;
                  background: #9333ea;
                  cursor: pointer;
                  border: 2px solid white;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                  margin-top: -9px;
                  position: relative;
                }
                .dark input[type="range"]::-webkit-slider-thumb {
                  background: #a855f7;
                }
                input[type="range"]::-moz-range-track {
                  height: 2px;
                  background: transparent;
                }
                input[type="range"]::-moz-range-thumb {
                  width: 20px;
                  height: 20px;
                  border-radius: 50%;
                  background: #9333ea;
                  cursor: pointer;
                  border: 2px solid white;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                  border: none;
                }
                .dark input[type="range"]::-moz-range-thumb {
                  background: #a855f7;
                }
                input[type="range"]::-ms-track {
                  height: 2px;
                  background: transparent;
                  border-color: transparent;
                  color: transparent;
                }
                input[type="range"]::-ms-thumb {
                  width: 20px;
                  height: 20px;
                  border-radius: 50%;
                  background: #9333ea;
                  cursor: pointer;
                  border: 2px solid white;
                  box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                }
                .dark input[type="range"]::-ms-thumb {
                  background: #a855f7;
                }
              `}</style>
              <div className="flex items-center justify-between">
                <Button
                  onClick={() => setPriceRange(null)}
                  variant="secondary"
                  size="sm"
                  className="text-xs"
                >
                  Clear Price Filter
                </Button>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  {priceRange
                    ? `$${priceRange.min} - $${priceRange.max}`
                    : "No price filter"}
                </div>
              </div>
            </div>
          </div> */}

          {/* Sort Pills */}
          <div>
            <Label className="mb-3 block">Sort By</Label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { value: "purchased-first", label: "Purchased First" },
                  { value: "unpurchased-first", label: "Unpurchased First" },
                  { value: "date-newest", label: "Date (Newest)" },
                  { value: "date-oldest", label: "Date (Oldest)" },
                  { value: "name-asc", label: "Name (A-Z)" },
                  { value: "name-desc", label: "Name (Z-A)" },
                  { value: "price-asc", label: "Price (Low-High)" },
                  { value: "price-desc", label: "Price (High-Low)" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  onClick={() => setSortBy(option.value)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                    sortBy === option.value
                      ? "bg-primary text-white shadow-sm"
                      : "bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-600"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              onClick={() => {
                setPurchaseFilter("all");
                // setPriceRange(null);
                setSortBy("unpurchased-first");
              }}
              variant="secondary"
              className="flex-1"
            >
              Reset Filters
            </Button>
            <Button onClick={() => setShowFilterModal(false)} className="flex-1">
              Done
            </Button>
          </div>
        </div>
      </Modal>

      {/* Gifts List */}
      {isOwnList && gifts && gifts.length > 0 && (
        <div className="flex justify-end mb-4">
          <Button
            onClick={() => {
              // Set all families as selected when opening add form
              if (userFamilies && userFamilies.length > 0) {
                setSelectedFamilies(userFamilies.map((f) => f.id));
              }
              setShowAddForm(true);
            }}
            className="flex items-center justify-center gap-2 w-full sm:w-auto min-h-[44px]"
          >
            <span className="text-lg">+</span>
            <span>Add Another Gift</span>
          </Button>
        </div>
      )}

      {/* List View */}
      {viewMode === "list" && (
        <div className="space-y-2 sm:space-y-4">
          {filteredAndSortedGifts?.map((gift) => {
            const isPurchased = !gift.isOwner && gift.isPurchased;
            return (
              <div
                key={gift.id}
                onClick={() => {
                  // On mobile, open detail modal. On desktop, keep existing behavior
                  if (window.innerWidth < 640) {
                    setSelectedGiftDetail(gift);
                  }
                }}
                className={`bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700 ${
                  gift.isRemoved ? "opacity-60" : ""
                } ${isPurchased ? "opacity-60 grayscale" : ""} ${
                  // Make clickable on mobile only
                  "sm:cursor-default cursor-pointer"
                }`}
              >
                {/* Mobile: Compact single-line view */}
                <div className="flex items-center gap-3 p-3 sm:hidden">
                  {/* Image */}
                  <div
                    className={`w-16 h-16 rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 flex items-center justify-center bg-gray-100 dark:bg-slate-700 ${
                      isPurchased ? "opacity-50" : ""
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
                        className={`text-2xl ${isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-300 dark:text-slate-600"}`}
                      >
                        🎁
                      </div>
                    )}
                  </div>
                  {/* Name */}
                  <div className="flex-1 min-w-0">
                    <h3
                      className={`font-semibold text-base truncate ${
                        gift.isRemoved || isPurchased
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
                            isPurchased ? "opacity-50" : ""
                          }`}
                        >
                          {gift.imageUrl ? (
                            <CachedImage
                              src={gift.imageUrl}
                              alt={gift.name}
                              preload={true}
                              className="w-full h-full object-cover rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => !isPurchased && setLightboxImage(gift.imageUrl || null)}
                            />
                          ) : (
                            <div
                              className={`text-3xl sm:text-4xl ${isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-300 dark:text-slate-600"}`}
                            >
                              🎁
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-row items-center gap-2 mb-2">
                            <h3
                              className={`font-semibold text-lg ${
                                gift.isRemoved || isPurchased
                                  ? "line-through text-gray-400 dark:text-gray-500"
                                  : "text-gray-900 dark:text-slate-100"
                              }`}
                            >
                              {gift.name}
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {gift.isRemoved && (
                                <span className="bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300 text-xs px-2 py-1 rounded-full">
                                  Removed
                                </span>
                              )}
                              {isPurchased && (
                                <span className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-2 py-1 rounded-full font-semibold">
                                  ✓ Purchased
                                </span>
                              )}
                            </div>
                          </div>

                          {gift.description && (
                            <p
                              className={`text-base mb-2 ${
                                isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-600 dark:text-gray-400"
                              }`}
                            >
                              {gift.description}
                            </p>
                          )}

                          <div
                            className={`flex flex-wrap gap-4 text-sm ${
                              isPurchased ? "text-gray-400 dark:text-gray-500" : "text-gray-500 dark:text-gray-400"
                            }`}
                          >
                            {gift.price && <span>💰 {gift.price}</span>}
                            {gift.url && (
                              <a
                                href={normalizeUrl(gift.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`flex items-center gap-1 ${
                                  isPurchased
                                    ? "text-gray-400 dark:text-gray-500 cursor-not-allowed"
                                    : "text-primary hover:text-primary-hover"
                                }`}
                                onClick={(e) => isPurchased && e.preventDefault()}
                              >
                                🔗 View Link
                              </a>
                            )}
                            {gift.createdAt && <span>📅 Added {new Date(gift.createdAt).toLocaleDateString()}</span>}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 w-auto">
                      {gift.isOwner
                        ? // Owner actions
                          !gift.isRemoved && (
                            <>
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
                            </>
                          )
                        : // Other family members' actions
                          !gift.isRemoved && (
                            <Button
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleTogglePurchased(gift.id, gift.isPurchased);
                              }}
                              variant={gift.isPurchased ? "secondary" : "accent"}
                              size="sm"
                              className={`flex-none min-h-[44px] ${
                                gift.isPurchased
                                  ? "text-green-700 dark:text-green-400 border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30"
                                  : ""
                              }`}
                            >
                              {gift.isPurchased ? "✓ Purchased" : "I'm buying this!"}
                            </Button>
                          )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Grid View */}
      {viewMode === "grid" && (
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {filteredAndSortedGifts?.map((gift) => {
            const isPurchased = !gift.isOwner && gift.isPurchased;
            return (
              <div
                key={gift.id}
                onClick={() => setSelectedGiftDetail(gift)}
                className={`bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700 overflow-hidden flex flex-col cursor-pointer hover:shadow-md transition-shadow ${
                  gift.isRemoved ? "opacity-60" : ""
                } ${isPurchased ? "opacity-60 grayscale" : ""}`}
              >
                {/* Image */}
                <div className="relative w-full aspect-square bg-gray-100 dark:bg-slate-700 flex items-center justify-center">
                  {gift.imageUrl ? (
                    <CachedImage
                      src={gift.imageUrl}
                      alt={gift.name}
                      preload={true}
                      className={`w-full h-full object-cover ${isPurchased ? "opacity-50" : ""}`}
                    />
                  ) : (
                    <div
                      className={`text-4xl ${isPurchased ? "text-gray-400 dark:text-slate-500" : "text-gray-300 dark:text-slate-600"}`}
                    >
                      🎁
                    </div>
                  )}
                  {gift.isRemoved && (
                    <span className="absolute top-1 left-1 bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300 text-xs px-1.5 py-0.5 rounded-full">
                      Removed
                    </span>
                  )}
                  {isPurchased && (
                    <span className="absolute top-1 right-1 bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 text-xs px-1.5 py-0.5 rounded-full font-semibold">
                      ✓
                    </span>
                  )}
                </div>

                {/* Name */}
                <div className="p-2 h-12 flex items-center justify-center">
                  <h3
                    className={`font-semibold text-xs sm:text-sm line-clamp-2 text-center ${
                      gift.isRemoved || isPurchased
                        ? "line-through text-gray-400 dark:text-gray-500"
                        : "text-gray-900 dark:text-slate-100"
                    }`}
                  >
                    {gift.name}
                  </h3>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(!gifts || gifts.length === 0 || (filteredAndSortedGifts && filteredAndSortedGifts.length === 0)) && (
        <EmptyState
          icon="🎁"
          title={
            !gifts || gifts.length === 0
              ? isOwnList
                ? "No gifts in your wishlist yet"
                : `${displayName} hasn't added any gifts yet`
              : "No gifts match your filters"
          }
          description={
            !gifts || gifts.length === 0
              ? isOwnList
                ? "Start adding gifts to your wishlist!"
                : "Check back later for updates."
              : "Try adjusting your filter or sort options."
          }
          action={
            isOwnList && (!gifts || gifts.length === 0) ? (
              <Button
                onClick={() => {
                  // Set all families as selected when opening add form
                  if (userFamilies && userFamilies.length > 0) {
                    setSelectedFamilies(userFamilies.map((f) => f.id));
                  }
                  setShowAddForm(true);
                }}
              >
                + Add Your First Gift
              </Button>
            ) : undefined
          }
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

            {/* Status badges */}
            {selectedGiftDetail.isRemoved && (
              <div>
                <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-300">
                  Removed
                </span>
              </div>
            )}
            {!selectedGiftDetail.isOwner && selectedGiftDetail.isPurchased && (
              <div>
                <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300">
                  ✓ Purchased
                </span>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-4 border-t border-gray-200 dark:border-slate-700">
              {selectedGiftDetail.isOwner
                ? // Owner actions
                  !selectedGiftDetail.isRemoved && (
                    <>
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
                    </>
                  )
                : // Other family members' actions
                  !selectedGiftDetail.isRemoved && (
                    <Button
                      onClick={() => {
                        void handleTogglePurchased(selectedGiftDetail.id, selectedGiftDetail.isPurchased);
                        setSelectedGiftDetail(null);
                      }}
                      variant={selectedGiftDetail.isPurchased ? "secondary" : "accent"}
                      size="sm"
                      className={`w-full min-h-[44px] ${
                        selectedGiftDetail.isPurchased
                          ? "text-green-700 dark:text-green-400 border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30"
                          : ""
                      }`}
                    >
                      {selectedGiftDetail.isPurchased ? "✓ Purchased" : "I'm buying this!"}
                    </Button>
                  )}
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

      {/* Unpurchase Confirmation Modal */}
      <Modal isOpen={showUnpurchaseConfirm} onClose={handleCancelUnpurchase} title="Confirm Unpurchase">
        <div className="space-y-4">
          <p className="text-gray-700 dark:text-gray-300">
            Are you sure you want to unmark this gift as purchased? This will make it available for purchase again.
          </p>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={handleCancelUnpurchase}>
              Cancel
            </Button>
            <Button variant="accent" onClick={() => void handleConfirmUnpurchase()}>
              Confirm Unpurchase
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
