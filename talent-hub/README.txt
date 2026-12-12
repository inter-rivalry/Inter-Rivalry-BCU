NEMORIS TALENT HUB — SETUP GUIDE

FILES
- index.html
- talent.css
- talent.js
- supabase-setup.sql

1. CREATE / USE YOUR SUPABASE PROJECT
   Open your Supabase project dashboard.

2. RUN THE DATABASE SETUP
   Open SQL Editor.
   Open supabase-setup.sql, copy its full contents, paste into SQL Editor and Run.
   This creates the profile, post, like and comment tables, RLS policies, and the private storage bucket.

3. ADD YOUR SUPABASE KEYS
   In Project Settings > API, copy:
   - Project URL
   - anon / publishable key

   Open talent.js and replace:
   YOUR_SUPABASE_PROJECT_URL
   YOUR_SUPABASE_ANON_KEY

   Use only the anon/publishable key in frontend code. NEVER use service_role.

4. AUTH EMAIL CONFIRMATION
   Supabase Authentication settings control whether email confirmation is required.
   If confirmation is enabled, members must confirm their email before signing in.

5. RUN THE SITE
   Upload all four files to the same folder on a static host such as GitHub Pages.
   The app needs HTTPS (or localhost) for browser APIs such as crypto.randomUUID().
   Open index.html through the hosted URL, not by double-clicking if your browser blocks local modules/APIs.

6. TEST CHECKLIST
   - Create a test member account and sign in.
   - Confirm logged-out visitors see only the member access gate.
   - Publish an image under 50 MB.
   - Publish a video no longer than 30 seconds.
   - Test likes, comments, creator profile and deleting your own post.
   - Sign out and verify the feed and media are no longer available.

RULES
- One media file per post.
- Max file size: 50 MB.
- Max video duration: 30 seconds.
- No client-side compression.
- Media bucket is private.
- Only authenticated members can read the feed and media.
- This is a talent showcase, not a chat/social-network module.

NOTE
The browser checks video duration before upload. A determined user could bypass browser-side checks;
strict media-duration enforcement needs trusted server-side inspection. Database RLS and Storage policies
still protect member access and ownership.
