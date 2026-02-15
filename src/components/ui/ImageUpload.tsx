import { CachedImage } from "./CachedImage";
import { Label } from "./Label";

interface ImageUploadProps {
  imageUrl: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
  inputId?: string;
  showUrlInput?: boolean;
  imageUrlInput?: string;
  onUrlInputChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function ImageUpload({
  imageUrl,
  fileInputRef,
  onFileChange,
  onRemove,
  inputId = "image-upload",
  showUrlInput = false,
  imageUrlInput,
  onUrlInputChange,
}: ImageUploadProps) {
  return (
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
              onClick={onRemove}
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
                onChange={onFileChange}
                className="hidden"
                id={inputId}
              />
              <label
                htmlFor={inputId}
                className="inline-flex items-center justify-center px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700 text-sm text-gray-700 dark:text-slate-200"
              >
                📤 Upload Image
              </label>
            </div>

            {showUrlInput && (imageUrlInput || imageUrl) && (
              <div className="text-center text-sm text-gray-500 dark:text-gray-400">or</div>
            )}

            {showUrlInput && (
              <div>
                <input
                  type="url"
                  value={imageUrlInput || ""}
                  onChange={onUrlInputChange}
                  placeholder="Paste image URL here"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100"
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

