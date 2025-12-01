import { getLinkPreview } from "link-preview-js";

export interface ScrapedData {
  imageUrl: string | null;
  title: string | null;
  price: string | null;
  success: boolean;
  error?: "timeout" | "cors" | "network" | "unknown";
  usedProxy?: boolean;
}

/**
 * Intelligently cleans up product titles by removing e-commerce boilerplate
 * Keeps the core product name and useful identifiers
 */
function cleanProductTitle(title: string | null | undefined): string | null {
  if (!title) return null;

  let cleaned = title.trim();

  // Remove common e-commerce suffixes (case insensitive)
  const suffixesToRemove = [
    /\s*\|\s*Buy\s+online\s+at.*$/i,
    /\s*\|\s*Shop\s+.*$/i,
    /\s*\|\s*Official\s+.*$/i,
    /\s*\|\s*Purchase\s+.*$/i,
    /\s*\|\s*Get\s+.*$/i,
    /\s*\|\s*Order\s+.*$/i,
    /\s*-\s*Buy\s+online.*$/i,
    /\s*-\s*Shop\s+.*$/i,
    /\s*-\s*Official\s+.*$/i,
    /\s*at\s+the\s+Official\s+.*$/i,
    /\s*on\s+.*\.com.*$/i,
    /\s*on\s+.*\.co\.uk.*$/i,
    /\s*on\s+.*\.au.*$/i,
    /\s*on\s+.*\.ca.*$/i,
    /\s*on\s+Amazon.*$/i,
    /\s*on\s+eBay.*$/i,
    /\s*on\s+Walmart.*$/i,
    /\s*on\s+Target.*$/i,
    /\s*\(.*Official.*\)/i,
    /\s*\[.*Official.*\]/i,
  ];

  for (const pattern of suffixesToRemove) {
    cleaned = cleaned.replace(pattern, "");
  }

  // Remove pipe-separated store/brand names at the end
  // Pattern: | Brand Name | Store Name
  // Keep the first part (usually product name) and product codes
  const pipeParts = cleaned.split("|").map((p) => p.trim());
  
  if (pipeParts.length > 1) {
    // Check if later parts are store names or calls to action
    const storeIndicators = [
      /buy/i,
      /shop/i,
      /official/i,
      /store/i,
      /purchase/i,
      /order/i,
      /get/i,
      /online/i,
      /\.com/i,
      /\.co\./i,
      /\.au/i,
      /\.uk/i,
      /\.ca/i,
    ];

    // Find where the product info ends and store info begins
    let productParts: string[] = [];
    for (let i = 0; i < pipeParts.length; i++) {
      const part = pipeParts[i];
      const isStoreInfo = storeIndicators.some((indicator) => indicator.test(part));
      
      if (isStoreInfo && i > 0) {
        // Stop here, we've hit store/marketing text
        break;
      }
      
      // Keep product codes (alphanumeric patterns like "75192")
      if (/^[\dA-Z]{3,}$/i.test(part) || !isStoreInfo) {
        productParts.push(part);
      }
    }

    if (productParts.length > 0) {
      cleaned = productParts.join(" | ");
    } else {
      // Fallback: just take the first part
      cleaned = pipeParts[0];
    }
  }

  // Clean up extra whitespace and trailing separators
  cleaned = cleaned
    .replace(/\s*\|\s*$/, "") // Remove trailing pipe
    .replace(/\s*-\s*$/, "") // Remove trailing dash
    .replace(/\s+/g, " ") // Normalize whitespace
    .trim();

  // If we've removed too much, fall back to original (but cleaned)
  if (cleaned.length < 3) {
    cleaned = title.trim();
  }

  return cleaned;
}

/**
 * Extracts price from text using common patterns
 */
function extractPrice(text: string | null | undefined): string | null {
  if (!text) return null;

  // Common price patterns: $XX.XX, $XX, XX.XX, etc.
  const pricePatterns = [
    /\$[\d,]+\.?\d*/g, // $99.99, $1,299.99
    /[\d,]+\.?\d*\s*(USD|EUR|GBP|CAD|AUD)/gi, // 99.99 USD
    /Price[:\s]*\$?[\d,]+\.?\d*/gi, // Price: $99.99
    /\$[\d,]+\.?\d*\s*-\s*\$[\d,]+\.?\d*/g, // $50 - $100
  ];

  for (const pattern of pricePatterns) {
    const matches = text.match(pattern);
    if (matches && matches.length > 0) {
      // Return the first match, cleaned up
      return matches[0].trim();
    }
  }

  return null;
}

/**
 * Attempts to scrape data with a given URL and timeout
 */
async function attemptScrape(
  targetUrl: string,
  timeoutMs: number
): Promise<any> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new Error("Scraping timeout"));
    }, timeoutMs);
  });

  return Promise.race([
    getLinkPreview(targetUrl, {
      timeout: timeoutMs,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    }),
    timeoutPromise,
  ]);
}

/**
 * Checks if an error is a CORS error
 */
function isCorsError(error: unknown): boolean {
  if (error instanceof Error) {
    const errorMessage = error.message.toLowerCase();
    return (
      errorMessage.includes("cors") ||
      errorMessage.includes("access-control-allow-origin") ||
      errorMessage.includes("blocked by cors policy") ||
      errorMessage.includes("no 'access-control-allow-origin'") ||
      errorMessage.includes("failed to fetch") ||
      errorMessage.includes("networkerror") ||
      errorMessage.includes("network error")
    );
  }
  
  // Also check if it's a TypeError (common for CORS/fetch errors)
  if (error instanceof TypeError) {
    const errorMessage = error.message.toLowerCase();
    return (
      errorMessage.includes("failed to fetch") ||
      errorMessage.includes("networkerror") ||
      errorMessage.includes("network error")
    );
  }
  
  return false;
}

/**
 * Scrapes metadata (image, title, price) from a given webpage URL
 * Automatically retries with a CORS proxy if CORS error is encountered
 * @param url - The URL to scrape
 * @returns Object containing imageUrl, title, and price if found
 */
export async function scrapeDataFromUrl(url: string): Promise<ScrapedData> {
  try {
    // Validate URL
    if (!url || !url.trim()) {
      return { imageUrl: null, title: null, price: null, success: false, error: "unknown" };
    }

    // Ensure URL has protocol
    let fullUrl = url.trim();
    if (!fullUrl.startsWith("http://") && !fullUrl.startsWith("https://")) {
      fullUrl = `https://${fullUrl}`;
    }

    let preview: any;
    const initialTimeout = 5000; // 5 seconds
    let usedProxy = false;

    try {
      // Try direct fetch first
      preview = await attemptScrape(fullUrl, initialTimeout);
    } catch (error) {
      // Check if it's a CORS error
      if (isCorsError(error)) {
        console.log("CORS error detected, retrying with proxy...");
        
        // Retry with CORS proxy - reset timeout for proxy attempt
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(fullUrl)}`;
        usedProxy = true;
        
        try {
          preview = await attemptScrape(proxyUrl, initialTimeout);
        } catch (proxyError) {
          // If proxy also fails, return failure info directly
          console.log("Proxy retry also failed:", proxyError);
          return {
            imageUrl: null,
            title: null,
            price: null,
            success: false,
            error: "cors",
            usedProxy: true,
          };
        }
      } else {
        // Not a CORS error, re-throw to be handled by outer catch
        throw error;
      }
    }

    const result: ScrapedData = {
      imageUrl: null,
      title: null,
      price: null,
      success: true,
      usedProxy,
    };

    if (preview && typeof preview === "object") {
      // Extract title and clean it up
      let rawTitle: string | null = null;
      if ("title" in preview && preview.title) {
        rawTitle = String(preview.title).trim();
      } else if ("ogTitle" in preview && preview.ogTitle) {
        rawTitle = String(preview.ogTitle).trim();
      }
      
      if (rawTitle) {
        result.title = cleanProductTitle(rawTitle);
      }

      // Extract image
      if ("images" in preview && Array.isArray(preview.images) && preview.images.length > 0) {
        result.imageUrl = preview.images[0] as string;
      } else if ("image" in preview && preview.image) {
        result.imageUrl = preview.image as string;
      } else if ("ogImage" in preview && preview.ogImage) {
        const ogImage = preview.ogImage;
        if (typeof ogImage === "string") {
          result.imageUrl = ogImage;
        } else if (typeof ogImage === "object" && "url" in ogImage) {
          result.imageUrl = ogImage.url as string;
        }
      } else if ("media" in preview && preview.media) {
        const media = preview.media;
        if (typeof media === "string") {
          result.imageUrl = media;
        } else if (typeof media === "object" && "url" in media) {
          result.imageUrl = media.url as string;
        }
      }

      // Extract price - try multiple sources
      const description = ("description" in preview ? preview.description : null) || 
                         ("ogDescription" in preview ? preview.ogDescription : null) ||
                         null;
      
      // Try to find price in various metadata fields
      if (description) {
        result.price = extractPrice(String(description));
      }

      // Also check for price-specific metadata (some sites use this)
      if (!result.price) {
        if ("price" in preview && preview.price) {
          const priceValue = preview.price;
          if (typeof priceValue === "string") {
            result.price = priceValue.trim();
          } else if (typeof priceValue === "number") {
            result.price = `$${priceValue.toFixed(2)}`;
          }
        } else if ("priceCurrency" in preview && "priceAmount" in preview) {
          const currency = preview.priceCurrency;
          const amount = preview.priceAmount;
          if (currency && amount) {
            result.price = `${currency}${amount}`;
          }
        }
      }
    }

    return result;
  } catch (error) {
    // Handle timeout and other errors
    const isTimeout = error instanceof Error && error.message.includes("timeout");
    const errorType: "timeout" | "cors" | "network" | "unknown" = 
      isTimeout ? "timeout" :
      isCorsError(error) ? "cors" :
      error instanceof TypeError ? "network" :
      "unknown";
    
    if (isTimeout) {
      console.log("Scraping timed out after 5 seconds");
    } else {
      console.error("Error scraping data from URL:", error);
    }
    
    return { 
      imageUrl: null, 
      title: null, 
      price: null, 
      success: false,
      error: errorType 
    };
  }
}

/**
 * @deprecated Use scrapeDataFromUrl instead
 * Scrapes an image URL from a given webpage URL
 */
export async function scrapeImageFromUrl(url: string): Promise<string | null> {
  const data = await scrapeDataFromUrl(url);
  return data.imageUrl;
}

