import { useState, useRef } from "react";
import { toast } from "sonner";

export function useImageUpload() {
  const [imageUrl, setImageUrl] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const reset = () => {
    setImageUrl("");
    setImageFile(null);
    setImageUrlInput("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const setImageUrlDirectly = (url: string) => {
    setImageUrl(url);
    setImageFile(null);
    setImageUrlInput("");
  };

  return {
    imageUrl,
    imageFile,
    imageUrlInput,
    fileInputRef,
    handleImageFileChange,
    handleImageUrlInputChange,
    handleRemoveImage,
    reset,
    setImageUrl: setImageUrlDirectly,
  };
}

