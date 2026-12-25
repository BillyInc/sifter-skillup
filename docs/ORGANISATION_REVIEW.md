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
decision, by the time it was made, on any of its documents. A document that
waits changes nothing until someone decides on it. The page, what is saved,
lifting a suspension and the check on setting up another organisation all read
that decision from `last_decision` in `backend/services/organisation_review.py`.

Some documents come from a person who claimed the organisation and has no seat.
While the organisation has an active owner or administrator, a decision on such
a document is saved as "document only". It never decides for the organisation,
whatever seat its sender has now or later, until staff approve the same document
again for the organisation. For every other decision, while the organisation has
an active owner or administrator:

| Sender now | Approval | Rejection |
| --- | --- | --- |
| Has or had a seat with any role other than educator, also after leaving | counts | counts |
| Has an active or paused educator seat, or no seat is stored | counts | counts |
| Claim that waits | document only | document only |
| Ended educator seat, decided on now | document only | document only |
| Ended educator seat, decided on earlier | counts | does not count |

Every claim starts with the educator role, so an ended educator seat can be a
claim that ended or a colleague whose role was changed before they left. An
approval that was not saved as "document only" verified the organisation at the
time, so it still counts. Two limits follow: a rejection of such a colleague's
document no longer counts after they left, and an approval that was entered
directly in the database counts for an ended claim too. While an organisation
has no active owner or administrator, documents of a claim decide about it.

"Document only" is stored as a sentence at the end of `review_note`, which the
sender of the document can read. Only a decision adds it or leaves it out: the
same sentence at the end of a typed reason is not saved. When the sender gets a
seat, the page still says that the decision was about the document only. It then
offers to approve the document again, unless the organisation is already
verified by the last decision, and says that the organisation becomes verified.
When some of a person's decided documents count and others are document only,
the page offers the one that counts.

| Decision | Document | Organisation | Reason |
| --- | --- | --- | --- |
| Approve | approved | verified | none |
| Reject | rejected | rejected, also when it was verified or another document waits | required |
| Suspend | unchanged | suspended | required |
| Lift suspension | unchanged | what the last decision says: verified or rejected. Without a decision: under review when a document waits, otherwise unverified | none |

- The dialog says what the organisation becomes before anything is saved.
- Sending a document starts a new review, as before: the status becomes under
  review until the next decision. A document sent during a suspension does not.
- An approval can be made again on a document that was already decided on,
  unless the organisation is verified by the last decision. To close a verified
  organisation without a new document, suspend it.
- Whether an owner of an organisation under review may set up another one is
  read from the same last decision.
- Approving a document does not open a seat. That is a separate step.
- Who, when and why are stored on the document (`reviewed_by`, `reviewed_at`,
  `review_note`), and the latest decision replaces the one before it. A
  suspension and its lifting put who and why on the document that was decided on
  last and leave its mark and time as they are, so they never change which
  decision is the last. When a suspension was made or lifted is not stored, and
  who made the decision before it is replaced. Without a document nothing of it
  can be stored, and the dialog says so. The reason is sent to the organisation
  with its document, so it is not a place for internal notes.
- Two people can decide in the same moment. After saving, every decision reads
  the organisation again and corrects the status if it does not follow the last
  decision. When something could not be saved, the page says what.
- If only half of a decision is saved, the page says which half. The same
  decision stays on offer until both halves are saved.
- One decision marks up to 100 waiting documents of one person.
