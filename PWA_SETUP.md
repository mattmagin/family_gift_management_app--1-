# PWA Setup Guide

Your app is now configured as a Progressive Web Application (PWA)! This means users can install it on their phones and use it like a native app.

## What's Been Configured

✅ PWA manifest with app metadata
✅ Service worker for offline functionality
✅ PWA meta tags in HTML
✅ Workbox configuration for caching

## Generating Icons

To complete the setup, you need to generate the icon files. You have two options:

### Option 1: Use the HTML Generator (Easiest)

1. Open `public/generate-icons.html` in your browser
2. Click the download buttons to save the icon files
3. Make sure the files are saved in the `public/` directory as:
   - `pwa-192x192.png`
   - `pwa-512x512.png`

### Option 2: Use the Node Script

1. Install the canvas package: `bun add -d canvas`
2. Run the script: `bun run generate-icons`

## Testing Your PWA

1. **Build your app**: `bun run build`
2. **Serve the build**: Use a local server (e.g., `npx serve dist`)
3. **Test installation**:
   - **Chrome/Edge (Desktop)**: Look for the install icon in the address bar
   - **Chrome (Android)**: You'll see an "Add to Home Screen" prompt
   - **Safari (iOS)**: Use the Share button → "Add to Home Screen"

## Features Enabled

- **Offline Support**: The service worker caches your app files
- **App-like Experience**: Runs in standalone mode (no browser UI)
- **Auto-updates**: Service worker automatically updates when you deploy new versions
- **Installable**: Users can install it on their home screen

## Customizing Icons

Replace the generated icons with your own designs:
- `public/pwa-192x192.png` (192x192 pixels)
- `public/pwa-512x512.png` (512x512 pixels)

Make sure they match your app's branding!

## Additional PWA Assets (Optional)

You can also add these optional files to `public/`:
- `favicon.ico` - Browser favicon
- `apple-touch-icon.png` - iOS home screen icon (180x180)
- `mask-icon.svg` - Safari pinned tab icon

