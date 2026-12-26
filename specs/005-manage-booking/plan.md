# Plan · spec 005

## Data (specs/005-manage-booking/sql/manage_booking.sql, run by Ruslan)
- `booking_links(token_hash text PK, booking_id uuid FK → bookings ON DELETE CASCADE, expires_at timestamptz, created_at)`.
  RLS on, no policies: only the service role can read or write it.
- `organizations.cancel_window_hours smallint NOT NULL DEFAULT 2 CHECK (0..48)`. The owner updates it through
  the existing owner-RLS update of `organizations`.

## Code
- `src/lib/booking/manage-token.ts`
  - `newToken()` and `hashToken()`.
  - `endOfLocalDay(date, tz)`.
  - `issueLink(bookingId)`: inserts a row and returns the URL, or null when the table is missing.
  - `findByToken(token)`.
  - `canChange(startMs, windowHours, now)`.
- `src/lib/booking/move.ts`: `moveBooking()`, extracted from `/api/reschedule`, used by that route and by the client route.
- `src/app/api/manage/[token]/route.ts`: GET returns the view model plus free days; POST handles `{action:'cancel'}`
  or `{action:'reschedule', date, time}`.
- `src/app/b/[token]/page.tsx` (server, noindex) and `ManageClient.tsx` (client). For free slots it calls the
  existing `/api/availability`.
- `src/lib/email-templates.ts`: one layout, one function per message, and an HTML + text render. `src/lib/email.ts`
  sends with it.
- `notify.ts`, the reminders cron and `/api/email/reschedule` add the manage link (`issueLink`) and use the new templates.
- SMS templates get one more line, `Manage: <url>`. The consent text is unchanged.
- Dashboard Settings: "Clients can cancel or reschedule up to N hours before". Shown only when the column exists.

## PRs
1. Spec + SQL + Noble email templates for all current emails, with a test render. No behaviour change.
2. Tokens + `moveBooking` extraction + `/b/<token>` page + manage API + links in messages + owner and client
   notifications + Settings field + immediate AI-look delete.
