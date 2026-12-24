# Organisation reviews

Sifter's own staff review organisations at `/organisation-reviews` in the admin
area (Manage, then Organisation reviews). The page and its API answer only
accounts with `users.is_internal_staff = true`, which no screen or API sets.

## Add or remove a member of the Sifter team

A database administrator does this in the SQL editor, for an account that
already exists, and checks the address with the person first.

```sql
-- 1. Exactly one row must come back.
SELECT id, email, first_name, last_name, is_internal_staff
FROM skillup_dev.users WHERE lower(email) = lower('<their sign-in email>');

-- 2. Use the id from step 1. Use false to remove the access.
UPDATE skillup_dev.users SET is_internal_staff = true WHERE id = '<id>'
RETURNING id, is_internal_staff;
```

The account must turn on two-step security in Settings when the server
requires it for admin pages. The change applies from the next request; the
person reloads the app to see the menu entry.

This flag also opens Learner interest, Market intelligence and the feedback
inbox. Someone who has a seat in an organisation can read its review but cannot
decide on it.

## What a decision does

| Decision | Document | Organisation | Reason |
| --- | --- | --- | --- |
| Approve | approved | verified | none |
| Reject | rejected | rejected | required |
| Suspend | unchanged | suspended | required |
| Lift suspension | unchanged | what its last document says: verified, rejected, under review, or unverified when it has none | none |

- A document from someone who only claimed an organisation that already has an
  active owner or admin is marked, and the organisation keeps its status.
- The organisation keeps its status when a document is rejected while another
  person's document still waits, or when it is already verified.
- Approving a document does not open a seat. That is a separate step.
- Who, when and why are stored on the document (`reviewed_by`, `reviewed_at`,
  `review_note`), and the latest decision replaces the one before it. The
  reason is sent to the organisation with its document, so it is not a place
  for internal notes.
- If only half of a decision is saved, the page says which half. Decide again
  to finish it.
