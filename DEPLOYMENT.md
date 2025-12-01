# Firebase Deployment Guide

This guide will help you deploy your Family Gift Management App to Firebase Hosting.

## Prerequisites

1. **Firebase Account**: Make sure you have a Firebase account at [firebase.google.com](https://firebase.google.com)
2. **Firebase CLI**: Install Firebase CLI if you haven't already:
   ```bash
   npm install -g firebase-tools
   ```
3. **Firebase Project**: Create a Firebase project in the [Firebase Console](https://console.firebase.google.com)

## Initial Setup

### 1. Login to Firebase CLI

```bash
firebase login
```

This will open a browser window for you to authenticate with your Google account.

### 2. Initialize Firebase Project

If you haven't initialized Firebase in this project yet:

```bash
firebase init
```

When prompted:

- Select **Hosting** and **Firestore** (use arrow keys and spacebar to select)
- Select your Firebase project from the list (or create a new one)
- For "What do you want to use as your public directory?", enter: `dist`
- For "Configure as a single-page app?", answer: **Yes**
- For "Set up automatic builds and deploys with GitHub?", answer: **No** (unless you want CI/CD)
- For "File firestore.rules already exists. Overwrite?", answer: **No** (we already have rules)

**OR** if you've already run `firebase init`, just update the `.firebaserc` file with your project ID.

### 3. Update .firebaserc

Edit `.firebaserc` and replace `your-firebase-project-id` with your actual Firebase project ID:

```json
{
  "projects": {
    "default": "your-actual-project-id"
  }
}
```

### 4. Set Up Environment Variables

Create a `.env` file in the root directory with your Firebase configuration:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

You can find these values in your Firebase Console:

1. Go to Project Settings (gear icon)
2. Scroll down to "Your apps" section
3. Click on the web app icon (`</>`) or create a new web app
4. Copy the configuration values

**Important**: Add `.env` to your `.gitignore` file to keep your credentials secure!

### 5. Configure Firebase Services

#### Enable Authentication

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project
3. Navigate to **Authentication** > **Sign-in method**
4. Enable **Google** provider
5. Add your domain to authorized domains (Firebase Hosting domain will be added automatically)

#### Set Up Firestore Database

1. Navigate to **Firestore Database** in Firebase Console
2. Click **Create database**
3. Choose **Start in test mode** (or production mode if you prefer)
4. Select a location for your database
5. The security rules from `firestore.rules` will be deployed automatically

## Deployment

### Build and Deploy Everything

```bash
npm run deploy
```

This will:

1. Build your app (`npm run build`)
2. Deploy to Firebase Hosting
3. Deploy Firestore security rules

### Deploy Only Hosting

```bash
npm run deploy:hosting
```

### Deploy Only Firestore Rules

```bash
npm run deploy:firestore
```

### Manual Deployment

If you prefer to deploy manually:

```bash
# Build the app
npm run build

# Deploy to Firebase
firebase deploy
```

## Post-Deployment

### 1. Update Authorized Domains

After your first deployment, Firebase will provide you with a hosting URL (e.g., `your-project.web.app`).

1. Go to **Authentication** > **Sign-in method** > **Google**
2. Add your Firebase Hosting domain to **Authorized domains**:
   - `your-project.web.app`
   - `your-project.firebaseapp.com`
   - Your custom domain (if you set one up)

### 2. Test Your Deployment

1. Visit your Firebase Hosting URL (shown after deployment)
2. Test Google Sign-In
3. Verify that Firestore operations work correctly

### 3. Set Up Custom Domain (Optional)

1. Go to **Hosting** in Firebase Console
2. Click **Add custom domain**
3. Follow the instructions to verify your domain
4. Update your DNS records as instructed

### 4. Cloudflare Configuration (Important!)

If you're using Cloudflare as your DNS provider with proxy mode enabled (orange cloud), you **must** configure SSL/TLS settings correctly to avoid certificate issues.

#### The Problem

When Cloudflare proxies traffic (orange cloud icon), it needs to connect to Firebase's origin server. If SSL/TLS mode is set incorrectly, Cloudflare may not properly validate Firebase's SSL certificate, causing:

- "Bad server certificate" errors
- Zscaler and other security tools blocking your site
- SSL/TLS handshake failures

#### The Solution: Configure SSL/TLS Mode to "Full (Strict)"

To use Cloudflare's proxy mode (orange cloud) with Firebase Hosting, follow these steps:

1. **Log in to Cloudflare Dashboard**
   - Go to [dash.cloudflare.com](https://dash.cloudflare.com)
   - Select your domain (`magin.tech`)

2. **Configure SSL/TLS Settings**
   - Click on **SSL/TLS** in the left sidebar
   - Under the **Overview** tab, find the **SSL/TLS encryption mode** section
   - Select **Full (strict)** mode
   - This ensures Cloudflare validates Firebase's SSL certificate when connecting to the origin

3. **Verify DNS Settings**
   - Go to **DNS** in the left sidebar
   - Ensure your CNAME record shows an **orange cloud** (proxied)
   - Your CNAME should point to: `your-project.web.app` or `your-project.firebaseapp.com`
   - Example: `wishlist CNAME your-project.web.app` (orange cloud)

4. **Verify Edge Certificates**
   - Still in **SSL/TLS** section, click on **Edge Certificates**
   - Confirm that **Universal SSL** is **Active**
   - This certificate is used for connections between visitors and Cloudflare

5. **Wait for Changes to Propagate**
   - SSL/TLS mode changes take effect immediately
   - DNS changes can take a few minutes
   - Clear your browser cache and test

#### SSL/TLS Mode Options Explained

- **Off**: No encryption (not recommended)
- **Flexible**: Encrypts visitor → Cloudflare, but not Cloudflare → Firebase (causes issues)
- **Full**: Encrypts both connections, but doesn't validate Firebase's certificate (can cause issues)
- **Full (strict)**: Encrypts both connections AND validates Firebase's certificate ✅ **Use this!**

#### Benefits of Proxy Mode with Full (Strict)

With this configuration, you get:

- ✅ Cloudflare's DDoS protection
- ✅ CDN and caching benefits
- ✅ Firewall rules and security features
- ✅ Analytics and insights
- ✅ Proper SSL certificate validation
- ✅ No certificate mismatch errors

#### Alternative: DNS-Only Mode (If You Don't Need Proxy Features)

If you prefer not to use Cloudflare's proxy features:

1. Go to **DNS** settings
2. Click the **orange cloud** icon to turn it **gray** (DNS-only)
3. Cloudflare will only handle DNS resolution
4. Firebase will handle all SSL/TLS directly

**Note**: This disables Cloudflare's CDN, DDoS protection, and caching, but Firebase Hosting already provides excellent CDN and performance.

## Troubleshooting

### Build Errors

If you encounter build errors:

- Make sure all environment variables are set in `.env`
- Run `npm install` to ensure all dependencies are installed
- Check that your Firebase config values are correct

### Deployment Errors

- **"Project not found"**: Check that your project ID in `.firebaserc` matches your Firebase project
- **"Permission denied"**: Make sure you're logged in (`firebase login`) and have the correct permissions
- **"Hosting site not found"**: Run `firebase init` again and select Hosting

### Runtime Errors

- **Firebase config errors**: Verify your environment variables are correct
- **Authentication not working**: Check that Google Sign-In is enabled and authorized domains are set
- **Firestore permission errors**: Verify your security rules are deployed correctly

### SSL Certificate Errors (Cloudflare Users)

If you see errors like:

- "Bad server certificate"
- "Access denied due to bad server certificate"
- Zscaler or security tools blocking your site
- SSL/TLS handshake failures

**Solution**: Configure Cloudflare's SSL/TLS mode to **Full (strict)**. See the "Cloudflare Configuration" section above for detailed instructions.

**Quick Fix**:

1. Go to Cloudflare Dashboard → **SSL/TLS** → **Overview**
2. Set **SSL/TLS encryption mode** to **Full (strict)**
3. Verify your DNS record has **orange cloud** (proxied) enabled
4. Go to **SSL/TLS** → **Edge Certificates** and ensure Universal SSL is **Active**
5. Wait a few minutes for changes to propagate
6. Clear your browser cache and try again

**Why This Works**: Full (strict) mode ensures Cloudflare properly validates Firebase's SSL certificate when connecting to the origin server, preventing certificate mismatch errors while keeping all proxy benefits (DDoS protection, CDN, caching).

## Continuous Deployment (Optional)

To set up automatic deployments on push to GitHub:

1. Go to Firebase Console > Hosting
2. Click **Get started** with GitHub (if not already connected)
3. Connect your GitHub repository
4. Configure build settings:
   - Build command: `npm run build`
   - Output directory: `dist`
5. Enable automatic deployments

## Additional Resources

- [Firebase Hosting Documentation](https://firebase.google.com/docs/hosting)
- [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [Firebase CLI Reference](https://firebase.google.com/docs/cli)
