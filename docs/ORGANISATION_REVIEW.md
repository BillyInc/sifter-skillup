# Organisation reviews

Sifter's own staff review organisations at `/organisation-reviews` in the admin
area (Manage, then Organisation reviews). The page and its API answer only
accounts with `users.is_internal_staff = true`, which no screen or API sets.

## Open the page

Sign in on the web app, then open `/organisation-reviews` at the same address:
`https://levelup.com.ng/organisation-reviews` for the live app. Keep it as a
bookmark. After signing in, an account lands on the home of its own account
type. For a student account that is the student Home, which has no link to this
page, so use the address. Inside the admin area it is under Manage.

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

**The rule:** the organisation's status follows the Sifter team's last
decision, by the time it was made, on a document from someone who speaks for
the organisation, whoever that is. A document that waits changes nothing until
someone decides on it.

| Decision | Document | Organisation | Reason |
| --- | --- | --- | --- |
| Approve | approved | verified | none |
| Reject | rejected | rejected, also when it was verified or another document waits | required |
| Suspend | unchanged | suspended | required |
| Lift suspension | unchanged | what the last decision says: verified or rejected. Without a decision: under review when a document waits, otherwise unverified | none |

- The dialog says what the organisation becomes before anything is saved.
- Sending a document starts a new review, as before: the status becomes under
  review until the next decision. A document sent during a suspension does not.
- Someone who only claimed an organisation that has an active owner or admin
  does not speak for it, also after the claim ended. Their document is marked
  and the organisation keeps its status. A colleague who left or changed role
  still counts.
- An approval can be made again on a document that was already decided on,
  unless the organisation is verified by the last decision. To close a verified
  organisation without a new document, suspend it.
- Whether an owner of an organisation under review may set up another one is
  read from the same last decision.
- Approving a document does not open a seat. That is a separate step.
- Who, when and why are stored on the document (`reviewed_by`, `reviewed_at`,
  `review_note`), and the latest decision replaces the one before it. A
  suspension and its lifting are stored on the document that was decided on
  last. Without a document they cannot be stored, and the dialog says so. The
  reason is sent to the organisation with its document, so it is not a place
  for internal notes.
- If only half of a decision is saved, the page says which half. The same
  decision stays on offer until both halves are saved.
- One decision marks up to 100 waiting documents of one person.
