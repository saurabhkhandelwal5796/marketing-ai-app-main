# Marketing AI storage and per-user import

## Where the app saves work

| Feature | Location | How it is used |
| --- | --- | --- |
| Platform Integration | `connected_accounts` | One row for each user and provider. The account ID identifies the destination. Unified Login saves its configuration ID separately. Older LinkedIn connections may also use columns in `users`. |
| Task posts | `create_post_history` on this installation | The type `task_linkedin_post` is a historical name shared by both platforms. The platform field distinguishes them. Task ID is in `recipient`, schedule in `recipient_name` and approval, account and publication details in `company` as JSON. |
| Create & Post and Post for Approval | `create_post_history` | Standalone approvals have type `social_post_approval`. Generated content and email logs also use the history table. |
| Social Media Post and Calendar | Shared post records plus `tasks`, `milestone_tasks` and `meetings` | These are views of the same records. Dates and approvals do not need a separate copy per tab. |
| Managers and notifications | `create_post_history` | Types `user_manager_flag` and `user_notification`. Preserve these records. |
| Drafts and email | `drafts`, `create_post_contacts`, `campaign_emails`, `create_post_email_history` | Server routes link new records to the session user. Older draft history entries may lack attachments or complete draft data. |
| Target Audience | `user_workspace_data` with scope `audience` | Saved sessions include the conversation, companies, employees, filters and LinkedIn checks. Lead statuses are scoped to the owner. Dashboard reads that user's sessions. |
| AI Assistant and Learning | `user_workspace_data` with scope `learning` | Shared chat threads, bookmarks, recent viewing history and the daily goal date. Tracking events also use `audit_logs`. |
| Instagram JPEGs | Supabase Storage bucket `social-images` | Public URLs, up to 8 MiB. Upload only images safe for public viewing, including drafts. Other attachments use a separate bucket. |

## Deployment

1. Confirm the project matches the Vercel Supabase URL. The linked project already received [the storage upgrade](supabase/upgrade_user_storage.sql). For a matching older installation review the SQL before running it. The five new tables allow the service role to write and have row level security enabled.
2. The [platform integration script](supabase/platform_integration.sql) records the restrictions applied to `connected_accounts` and `create_post_history`. Both use row level security and require server access. Leave `task_posts` absent on this installation until there is a tested migration of the old task posts. An empty table could hide them. Likewise, moving to `users.is_manager` requires copying and verifying existing role flags first.
3. Set private `SUPABASE_SERVICE_ROLE_KEY` and `SESSION_SECRET` in Production. Use a strong session secret shared by the app's instances. Changing it invalidates old sessions. Keep the keys out of browser bundles. Ensure the workspace API can reach the same database.
4. Deploy the app changes. Reconnect Instagram through Platform Integration if a previous attempt failed to save. Verify the username before approving any post.

## Import work from an existing browser

1. Sign in as the record owner using the original browser profile and exact site address. Localhost and the live deployment have separate browser storage.
2. Open Target Audience, AI Assistant or Learning. Choose **Import from this browser**. Check the destination email. Legacy browser storage did not label records by user. On shared devices only review and select your own records.
3. Choose individual records, confirm ownership and click **Import selected**. Matching session IDs, thread IDs and URLs in the destination are skipped. The app keeps the original browser data. AI Assistant and Learning share the same chats, so import each chat once.
4. Wait for the sync confirmation, reload and check the result from another signed-in browser. Repeat on each original device if needed. Clearing the browser before import can lose history. A workspace request is limited to 4 MB per scope. If an edit conflicts, download a backup before reloading and reconcile with the newer version.
5. New work in these tabs saves automatically after deployment. Sidebar settings, temporary navigation state, active session and audit IDs, email client preference and an email history cache can remain in the browser. Older data that never reached the database or was deleted from the browser cannot be restored by a migration.

## Checks

Run `node --test tests/social-publishing.test.mjs tests/user-workspace.test.mjs` and `npm run build`. Verify user A cannot see user B's imported work. Confirm the draft appears after refresh and the social calendar still shows historical posts. Use test content and an authorised reviewer for a live publishing test.
