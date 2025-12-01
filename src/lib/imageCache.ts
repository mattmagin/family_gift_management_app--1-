/**
 * Image cache utility for caching loaded images
 * Uses in-memory cache and browser's native image caching
 */

interface CacheEntry {
  url: string;
  loaded: boolean;
  error: boolean;
  timestamp: number;
}

class ImageCache {
  private cache: Map<string, CacheEntry> = new Map();
  private preloadPromises: Map<string, Promise<void>> = new Map();
  private readonly CACHE_EXPIRY = 24 * 60 * 60 * 1000; // 24 hours

  /**
   * Preload an image and cache it
   */
  preload(url: string | null | undefined): Promise<void> {
    if (!url) {
      return Promise.resolve();
    }

    // Check if already cached and valid
    const cached = this.cache.get(url);
    if (cached && cached.loaded && Date.now() - cached.timestamp < this.CACHE_EXPIRY) {
      return Promise.resolve();
    }

    // Check if already preloading
    const existingPreload = this.preloadPromises.get(url);
    if (existingPreload) {
      return existingPreload;
    }

    // Start preloading
    const preloadPromise = new Promise<void>((resolve, reject) => {
      const img = new Image();
      
      img.onload = () => {
        this.cache.set(url, {
          url,
          loaded: true,
          error: false,
          timestamp: Date.now(),
        });
        this.preloadPromises.delete(url);
        resolve();
      };

      img.onerror = () => {
        this.cache.set(url, {
          url,
          loaded: false,
          error: true,
          timestamp: Date.now(),
        });
        this.preloadPromises.delete(url);
        // Don't reject - just mark as error so we can still try to display
        resolve();
      };

      // Set src to start loading
      img.src = url;
    });

    this.preloadPromises.set(url, preloadPromise);
    return preloadPromise;
  }

  /**
   * Check if an image is cached and loaded
   */
  isCached(url: string | null | undefined): boolean {
    if (!url) return false;
    const cached = this.cache.get(url);
    return cached?.loaded === true && Date.now() - cached.timestamp < this.CACHE_EXPIRY;
  }

  /**
   * Check if an image had an error
   */
  hasError(url: string | null | undefined): boolean {
    if (!url) return false;
    const cached = this.cache.get(url);
    return cached?.error === true;
  }

  /**
   * Clear expired entries from cache
   */
  clearExpired(): void {
    const now = Date.now();
    for (const [url, entry] of this.cache.entries()) {
      if (now - entry.timestamp >= this.CACHE_EXPIRY) {
        this.cache.delete(url);
      }
    }
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
    this.preloadPromises.clear();
  }

  /**
   * Preload multiple images
   */
  preloadBatch(urls: (string | null | undefined)[]): Promise<void[]> {
    return Promise.all(urls.map((url) => this.preload(url)));
  }
}

// Singleton instance
export const imageCache = new ImageCache();

// Clean up expired entries periodically
if (typeof window !== "undefined") {
  setInterval(() => {
    imageCache.clearExpired();
  }, 60 * 60 * 1000); // Every hour
}


