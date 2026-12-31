# LinkedIn and Instagram publishing

Open **Platform Integration** to manage the two accounts independently. Existing LinkedIn bookmarks still work. A user may have one active connection per platform. Admins can see team posts. The account shown on a submitted record belongs to the author.

## Deployment

1. In the Supabase project used by the app, confirm `connected_accounts` and `create_post_history` exist. Their setup scripts are in `supabase/`. Run [platform_integration.sql](supabase/platform_integration.sql) before deploying this code. It adds columns to existing tables and restricts direct browser access to these server-managed tables. Confirm the server has `SUPABASE_SERVICE_ROLE_KEY`. Check any other clients using these tables before applying the access changes.
2. Leave `task_posts` absent if the installation already stores task posts in history. The app supports both storage modes. Creating an empty table over a history-only installation would hide legacy task posts. For a fresh installation, run `task_posts.sql` before the platform migration. Verify existing managers under Users. If previous task rows lost their approval details, submit them again for manager review.
3. Configure **Instagram API with Instagram Login** in your Meta app. Use a Business or Creator account. Set server variables `INSTAGRAM_CLIENT_ID` and `INSTAGRAM_CLIENT_SECRET` to the Instagram app ID and secret. Keep existing LinkedIn settings. Set `NEXT_PUBLIC_APP_URL` to the app's public HTTPS origin. Register the exact redirect URI displayed in the Instagram tab, ending in `/api/integrations/callback`. Use that same origin when starting login.
4. Enable `instagram_business_basic` and `instagram_business_content_publish`. Use an authorized tester in development. Complete Meta's required review for users outside the app roles. Reconnect any old Instagram connections made through Basic Display.
5. The migration creates a public `social-images` bucket for JPEG feed photos, separate from email attachments. If that bucket already exists, verify it serves images publicly. Only upload photos suitable for public access, including drafts.
6. Set a production `SESSION_SECRET` and `CRON_SECRET`. For the existing GitHub Actions scheduler, configure repository secrets `APP_URL` and the matching `CRON_SECRET`. The workflow requests processing every five minutes. Vercel's configured cron is daily. A logged-in session also triggers checks. Jobs publish on the first successful run after their scheduled time. Restart or redeploy after changing settings.

## Verification

- Run `node --test tests/social-publishing.test.mjs` on Node 22.15+ and `npm run build`. The tests use simulated storage and network responses.
- Connect both platforms. In **Create & Post**, create independent cards for the same campaign. From a task's **Post & Schedule** tab, choose a platform before saving each new draft. The platform stays fixed after saving. Instagram supports one feed photo, converted to JPEG, and a caption of up to 2,200 characters including hashtags. Video, Reels, Stories and carousels are outside this workflow.
- Submit each card separately. Check the platform, destination, task link, image and final caption in **Post for Approval**. A manager can reject one and schedule the other. Approval of an immediate post, or one whose scheduled time has passed, publishes it immediately. Use test accounts for live checks.
- Check the scheduled entry in Calendar and Social Media Post. Verify the result and external ID in Platform Integration. Reconnecting a different account blocks publication of the old submission. Restore the original account or submit a new post for review.
- The app attempts token renewal when publishing during the last seven days of valid Instagram access. If access expires or is revoked, reconnect before publishing. If a provider times out or a worker stops while a row is marked Publishing, check the destination before attempting recovery to avoid duplicate posts.

See [Meta's Instagram API overview](https://www.postman.com/meta/instagram/overview) and [Instagram Login guide](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/).
