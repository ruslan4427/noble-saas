# Tasks · spec 005

## PR 1: emails
- [ ] `email-templates.ts` with the layout and the messages: confirmation, owner new booking, reminder, rescheduled
      (client and owner), cancelled (client and owner), trial ending, payment.
- [ ] `email.ts` uses the templates. Subjects without ✂ or gold, and a text part.
- [ ] Tests: escaping, no serif/gold/✂, the manage button only when a URL is given. Render every template to
      HTML for a visual check (scratchpad, not in the repo).
- [ ] SQL file `sql/manage_booking.sql` (steps 0 → 1 → 2, rollback).

## PR 2: manage booking
- [ ] `manage-token.ts` + tests: token length and alphabet, hash, expiry at the local end of day, window rule.
- [ ] `move.ts` extracted. `/api/reschedule` behaves the same (its tests).
- [ ] `/api/manage/[token]` GET/POST + tests: bad or expired token → 404, rate limit → 429, outside the window → 403
      `TOO_LATE`, slot conflict → 409, cancel is idempotent.
- [ ] `/b/[token]` page: details, Cancel/Reschedule with confirmation, too-late state with the salon phone, done states. noindex.
- [ ] Links in confirmation, reminder and reschedule messages (email + SMS). Owner and client notifications on
      client actions. AI look deleted on cancel.
- [ ] Settings: cancel window 0–48, hidden without the column.
- [ ] Mock check: full cancel and reschedule flows at 390 and 1440.
