# Firebase Storage CORS Configuration

The CORS error occurs because Firebase Storage requires CORS to be configured for browser uploads. Follow these steps to fix it:

## Option 1: Configure CORS using gsutil (Recommended)

1. Install Google Cloud SDK if you haven't already:
   ```bash
   # macOS
   brew install google-cloud-sdk
   
   # Or download from: https://cloud.google.com/sdk/docs/install
   ```

2. Authenticate with Google Cloud:
   ```bash
   gcloud auth login
   ```

3. Set your Firebase project:
   ```bash
   gcloud config set project wishlist-b3b03
   ```

4. Configure CORS for your storage bucket:
   ```bash
   gsutil cors set cors.json gs://wishlist-b3b03.firebasestorage.app
   ```

5. Verify the CORS configuration:
   ```bash
   gsutil cors get gs://wishlist-b3b03.firebasestorage.app
   ```

## Option 2: Configure CORS via Google Cloud Console

1. Go to [Google Cloud Console](https://console.cloud.google.com/storage/browser)
2. Select your Firebase project: `wishlist-b3b03`
3. Navigate to Cloud Storage > Buckets
4. Find your bucket: `wishlist-b3b03.firebasestorage.app`
5. Click on the bucket name
6. Go to the "Configuration" tab
7. Scroll to "CORS configuration"
8. Click "Edit CORS configuration"
9. Paste the following JSON:
   ```json
   [
     {
       "origin": ["http://localhost:5173", "http://localhost:3000", "http://localhost:5174"],
       "method": ["GET", "POST", "PUT", "DELETE", "HEAD"],
       "maxAgeSeconds": 3600,
       "responseHeader": ["Content-Type", "Authorization"]
     }
   ]
   ```
10. Click "Save"

## Option 3: Add Production Domain (After Deployment)

When you deploy your app, add your production domain to the CORS configuration:

```bash
# Update cors.json with your production domain
# Then run:
gsutil cors set cors.json gs://wishlist-b3b03.firebasestorage.app
```

Or update the CORS configuration in Google Cloud Console to include your production domain.

## Verify Storage Rules are Deployed

Make sure your storage rules are deployed:

```bash
firebase deploy --only storage
```

## Troubleshooting

If you still see CORS errors after configuration:

1. **Clear browser cache** - CORS settings are cached
2. **Check the bucket name** - Make sure it matches your Firebase project
3. **Verify authentication** - Ensure users are authenticated before uploading
4. **Check browser console** - Look for more detailed error messages

## Testing

After configuring CORS, test the upload functionality:
1. Try uploading a user profile image
2. Try uploading a family profile image
3. Check the browser console for any remaining errors


