import { useState, useEffect } from "react";
import { usePurchasedGifts, useUnmarkGiftAsPurchased } from "../lib/useFirestore";
import { FirestoreId, Gift } from "../lib/firestore";
import { toast } from "sonner";
import { Button, LoadingSpinner, EmptyState, Modal, Lightbox, CachedImage, Avatar } from "./ui";
import { imageCache } from "../lib/imageCache";

export function ShoppingList() {
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [selectedGiftDetail, setSelectedGiftDetail] = useState<
    | (Gift & {
        purchaseId: FirestoreId;
        purchaseNotes?: string;
        purchaseDate: number;
        ownerName: string;
        ownerProfileImageUrl?: string;
      })
    | null
  >(null);
  const [showUnpurchaseConfirm, setShowUnpurchaseConfirm] = useState(false);
  const [giftToUnpurchase, setGiftToUnpurchase] = useState<FirestoreId | null>(null);

  const { gifts, loading } = usePurchasedGifts();
  const unmarkAsPurchased = useUnmarkGiftAsPurchased();

  // Preload images when gifts are loaded
  useEffect(() => {
    if (gifts && gifts.length > 0) {
      const imageUrls = gifts
        .filter((gift) => gift.imageUrl)
        .map((gift) => gift.imageUrl)
        .filter((url): url is string => !!url);

      const ownerImageUrls = gifts
        .filter((gift) => gift.ownerProfileImageUrl)
        .map((gift) => gift.ownerProfileImageUrl)
        .filter((url): url is string => !!url);

      const allUrls = [...imageUrls, ...ownerImageUrls];

      if (allUrls.length > 0) {
        imageCache.preloadBatch(allUrls).catch(() => {
          // Silently fail - images will load normally
        });
      }
    }
  }, [gifts]);

  // Normalize URL by adding https:// if missing
  const normalizeUrl = (url: string): string => {
    const trimmed = url.trim();
    if (!trimmed) return trimmed;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
    return `https://${trimmed}`;
  };

  const handleTogglePurchased = async (giftId: FirestoreId) => {
    setGiftToUnpurchase(giftId);
    setShowUnpurchaseConfirm(true);
  };

  const handleConfirmUnpurchase = async () => {
    if (!giftToUnpurchase) return;

    try {
      await unmarkAsPurchased(giftToUnpurchase);
      toast.success("Removed from shopping list");
      setShowUnpurchaseConfirm(false);
      setGiftToUnpurchase(null);
    } catch (error) {
      console.error("Error unmarking as purchased:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to remove from shopping list: ${errorMessage}`);
    }
  };

  const handleCancelUnpurchase = () => {
    setShowUnpurchaseConfirm(false);
    setGiftToUnpurchase(null);
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="space-y-4 sm:space-y-6 px-2 sm:px-0">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-gray-50 dark:bg-slate-900 -mx-2 sm:-mx-0 px-2 sm:px-0 border-b border-gray-200 dark:border-slate-700 mb-4">
        <div className="flex items-center justify-between gap-4 py-3">
          <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-slate-100">Shopping List</h2>
        </div>
      </div>

      {/* Gifts List */}
      {gifts && gifts.length > 0 && (
        <div className="space-y-2 sm:space-y-4">
          {gifts.map((gift) => {
            return (
              <div
                key={gift.purchaseId}
                onClick={() => {
                  if (window.innerWidth < 640) {
                    setSelectedGiftDetail(gift);
                  }
                }}
                className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700 cursor-pointer sm:cursor-default"
              >
                {/* Mobile: Compact single-line view */}
                <div className="flex items-center gap-3 p-3 sm:hidden">
                  {/* Image */}
                  <div className="w-16 h-16 rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 flex items-center justify-center bg-gray-100 dark:bg-slate-700">
                    {gift.imageUrl ? (
                      <CachedImage
                        src={gift.imageUrl}
                        alt={gift.name}
                        preload={true}
                        className="w-full h-full object-cover rounded-lg"
                      />
                    ) : (
                      <div className="text-2xl text-gray-300 dark:text-slate-600">🎁</div>
                    )}
                  </div>
                  {/* Name */}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-base truncate text-gray-900 dark:text-slate-100">{gift.name}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">For {gift.ownerName}</p>
                  </div>
                </div>

                {/* Desktop: Full detailed view */}
                <div className="hidden sm:block p-4">
                  <div className="flex flex-row items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-row gap-4">
                        {/* Image */}
                        <div className="w-20 h-20 rounded-lg border border-gray-300 dark:border-slate-600 flex-shrink-0 flex items-center justify-center bg-gray-100 dark:bg-slate-700">
                          {gift.imageUrl ? (
                            <CachedImage
                              src={gift.imageUrl}
                              alt={gift.name}
                              preload={true}
                              className="w-full h-full object-cover rounded-lg cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => setLightboxImage(gift.imageUrl || null)}
                            />
                          ) : (
                            <div className="text-3xl sm:text-4xl text-gray-300 dark:text-slate-600">🎁</div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-row items-center gap-2 mb-2">
                            <h3 className="font-semibold text-lg text-gray-900 dark:text-slate-100">{gift.name}</h3>
                          </div>

                          {/* Owner info */}
                          <div className="flex items-center gap-2 mb-2">
                            <Avatar
                              src={gift.ownerProfileImageUrl || null}
                              alt={gift.ownerName}
                              name={gift.ownerName}
                              size="xs"
                            />
                            <span className="text-sm text-gray-600 dark:text-gray-400">For {gift.ownerName}</span>
                          </div>

                          {gift.description && (
                            <p className="text-base mb-2 text-gray-600 dark:text-gray-400">{gift.description}</p>
                          )}

                          <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                            {gift.price && <span>💰 {gift.price}</span>}
                            {gift.url && (
                              <a
                                href={normalizeUrl(gift.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 text-primary hover:text-primary-hover"
                              >
                                🔗 View Link
                              </a>
                            )}
                            {gift.purchaseDate && (
                              <span>📅 Added to list {new Date(gift.purchaseDate).toLocaleDateString()}</span>
                            )}
                          </div>

                          {gift.purchaseNotes && (
                            <div className="mt-2 p-2 bg-gray-50 dark:bg-slate-700 rounded text-sm text-gray-700 dark:text-gray-300">
                              <span className="font-medium">Notes: </span>
                              {gift.purchaseNotes}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 w-auto">
                      <Button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleTogglePurchased(gift.id);
                        }}
                        variant="secondary"
                        size="sm"
                        className="flex-none min-h-[44px]"
                      >
                        Remove from List
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(!gifts || gifts.length === 0) && (
        <EmptyState
          icon="🛒"
          title="Your shopping list is empty"
          description="Mark gifts as purchased from other people's wishlists to add them to your shopping list."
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

            {/* Owner info */}
            <div className="flex items-center gap-2">
              <Avatar
                src={selectedGiftDetail.ownerProfileImageUrl || null}
                alt={selectedGiftDetail.ownerName}
                name={selectedGiftDetail.ownerName}
                size="xs"
              />
              <div>
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">For</p>
                <p className="text-base font-semibold text-gray-900 dark:text-slate-100">{selectedGiftDetail.ownerName}</p>
              </div>
            </div>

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
              {selectedGiftDetail.purchaseDate && (
                <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                  <span>📅</span>
                  <span>Added to list {new Date(selectedGiftDetail.purchaseDate).toLocaleDateString()}</span>
                </div>
              )}
            </div>

            {/* Purchase Notes */}
            {selectedGiftDetail.purchaseNotes && (
              <div className="p-3 bg-gray-50 dark:bg-slate-700 rounded-lg">
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Notes</p>
                <p className="text-base text-gray-900 dark:text-slate-100">{selectedGiftDetail.purchaseNotes}</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2 pt-4 border-t border-gray-200 dark:border-slate-700">
              <Button
                onClick={() => {
                  void handleTogglePurchased(selectedGiftDetail.id);
                  setSelectedGiftDetail(null);
                }}
                variant="secondary"
                size="sm"
                className="w-full min-h-[44px]"
              >
                Remove from List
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

      {/* Unpurchase Confirmation Modal */}
      <Modal isOpen={showUnpurchaseConfirm} onClose={handleCancelUnpurchase} title="Remove from Shopping List">
        <div className="space-y-4">
          <p className="text-gray-700 dark:text-gray-300">
            Are you sure you want to remove this gift from your shopping list? This will make it available for purchase again.
          </p>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={handleCancelUnpurchase}>
              Cancel
            </Button>
            <Button variant="accent" onClick={() => void handleConfirmUnpurchase()}>
              Remove
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

