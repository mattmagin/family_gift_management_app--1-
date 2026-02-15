import { useState, useEffect, useRef } from "react";
import { FirestoreId } from "../lib/firestore";
import { useImageUpload } from "./useImageUpload";
import { scrapeDataFromUrl } from "../lib/imageScraper";
import { normalizeUrl } from "../lib/utils";
import { toast } from "sonner";

interface GiftFormData {
  name: string;
  description: string;
  url: string;
  price: string;
  imageUrl: string;
  sharedWithFamilies: FirestoreId[];
  isShared: boolean;
}

interface UseGiftFormOptions {
  initialData?: Partial<GiftFormData>;
  editingGiftId?: FirestoreId | null;
  defaultFamilies?: FirestoreId[];
  onScrape?: (scrapedData: any) => void;
}

export function useGiftForm({
  initialData,
  editingGiftId = null,
  defaultFamilies = [],
  onScrape,
}: UseGiftFormOptions = {}) {
  const [giftName, setGiftName] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [price, setPrice] = useState("");
  const [selectedFamilies, setSelectedFamilies] = useState<FirestoreId[]>(defaultFamilies);
  const [isShared, setIsShared] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);
  const [isScrapingImage, setIsScrapingImage] = useState(false);
  const previousUrlRef = useRef<string>("");

  const imageUpload = useImageUpload();

  // Initialize form when initialData changes
  useEffect(() => {
    if (initialData) {
      setGiftName(initialData.name || "");
      setDescription(initialData.description || "");
      setUrl(initialData.url || "");
      setPrice(initialData.price || "");
      if (initialData.imageUrl) {
        imageUpload.setImageUrl(initialData.imageUrl);
      } else {
        imageUpload.reset();
      }
      setSelectedFamilies(initialData.sharedWithFamilies || defaultFamilies);
      setIsShared(initialData.isShared || false);
      setCurrentStep(editingGiftId ? 2 : 1);
      previousUrlRef.current = initialData.url || "";
    } else {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData, editingGiftId, defaultFamilies]);

  const reset = () => {
    setGiftName("");
    setDescription("");
    setUrl("");
    setPrice("");
    imageUpload.reset();
    setSelectedFamilies(defaultFamilies);
    setIsShared(false);
    setCurrentStep(1);
    previousUrlRef.current = "";
  };

  const handleContinueFromStep1 = async () => {
    if (url.trim()) {
      setIsScrapingImage(true);
      try {
        const scrapedData = await scrapeDataFromUrl(normalizeUrl(url.trim()));

        if (scrapedData.imageUrl) {
          imageUpload.setImageUrl(scrapedData.imageUrl);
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

        if (onScrape) {
          onScrape(scrapedData);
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

  const handleFamilyToggle = (familyId: FirestoreId) => {
    setSelectedFamilies((prev) =>
      prev.includes(familyId) ? prev.filter((id) => id !== familyId) : [...prev, familyId]
    );
  };

  const getFormData = (): Partial<GiftFormData> & { name: string; sharedWithFamilies: FirestoreId[] } => {
    return {
      name: giftName.trim() || "",
      description: description.trim() || undefined,
      url: url.trim() ? normalizeUrl(url.trim()) : undefined,
      price: price.trim() || undefined,
      imageUrl: imageUpload.imageUrl || undefined,
      sharedWithFamilies: selectedFamilies.length > 0 ? selectedFamilies : [],
      isShared,
    };
  };

  return {
    // Form fields
    giftName,
    setGiftName,
    description,
    setDescription,
    url,
    setUrl,
    price,
    setPrice,
    selectedFamilies,
    setSelectedFamilies,
    isShared,
    setIsShared,
    currentStep,
    setCurrentStep,
    isScrapingImage,
    // Image upload
    ...imageUpload,
    // Handlers
    handleContinueFromStep1,
    handleFamilyToggle,
    reset,
    getFormData,
  };
}

