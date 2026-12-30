# Saving a guidance path

One row per student (`guidance_report_paths.path`) holds the current route, the
saved versions and the ids of removed ones. The rules are in
`backend/services/guidance_path.py`; the student `PUT`, the admin `PUT` and the
version `DELETE` all use them.

**Deploy the backend before any client that sends the new fields.** An older
backend ignores them and keeps no replaced routes. To undo, roll back the client
first.

| Request | Purpose |
| --- | --- |
| `GET /api/student/guidance-path` | The path and its `updatedAt` |
| `PUT /api/student/guidance-path` | Save it |
| `DELETE /api/student/guidance-path/snapshots/{id}` | Remove a version, the current route, or both when they share the id |
| `GET`, `PUT /api/provisioning/students/{userId}/guidance-path` | The same for an administrator (`updated_at`) |

## Save

```json
{
  "source": "explore",
  "path": {
    "programme": { "id": "p1", "name": "Sociology" },
    "learningPlanSnapshot": { "snapshotId": "s3", "stacks": [] },
    "learningPlanSnapshots": [
      { "snapshotId": "s3", "stacks": [], "keptAs": { "snapshotId": "s3", "kind": "deliberate" } }
    ]
  },
  "continuesSnapshotIds": ["s1", "s2"],
  "expectedUpdatedAt": "2026-12-23T10:00:00.123456+00:00"
}
```

All three new fields are optional.

- **`keptAs`** marks a version the student pressed Save for. It counts only when
  its `snapshotId` is the version's own, because clients copy whole snapshots.
  Anything else is "unknown". Clients cannot set `automatic`.
- **`continuesSnapshotIds`** (up to 200 ids of up to 180 characters): the route
  the editor loaded, plus its own unsent saves. If the stored current route is
  not listed, is not already a version and has different choices, the server
  keeps a copy of it. Leaving this out means "continues nothing".
- **`expectedUpdatedAt`**: the `updatedAt` last read. If it is out of date the
  answer is `409` and nothing is written. Send it back exactly as received.

A malformed value gets `422` and nothing is written. Use a new `snapshotId` for
every save: the stored copy of an id always wins over a later one.

## What a save keeps and clears

| In `path` | Left out | To clear it |
| --- | --- | --- |
| Programme, university, subjects, fields, areas, roles and other ordinary fields | Cleared | Leave it out, or send it empty |
| `learningPlanSnapshot` (current route) | **Kept** | `DELETE`, or an explicit `null` (a copy is kept) |
| `learningPlanSnapshots` (versions) | **Kept** | `DELETE` |

The exception is the administrator's autosave of unfinished guidance: a `PUT`
whose `path` has a `resume` with status `in_progress` and otherwise only
`academicContext`, `subjects` and `discoveryDoor` changes those fields alone. To
clear anything else, an admin page sends that field empty or `null`.

## When a school's guidance counts as complete

The roster, the removal check and the current report read
`users.chosen_direction`. An administrator's save that has a programme sets it to
that programme. One that takes the programme out clears it, but only when it is
exactly that programme: a field, a role or another programme was chosen elsewhere
(at import, or with `PATCH .../guidance`) and stays. A student's own save never
changes it. A saved version still prints by its `snapshot_id` after that; it is
checked on its own programme and university.

## One record at a time

What My World says and every report it prints comes from one record: either the
current choices (`path` itself, with its current route), or one saved route, read
from its own `reportPathContext`.

- Without `snapshot_id` a report is of the current choices. A current route of
  another programme, left behind by an older app, is not put in it.
- With `snapshot_id` a report is of that saved route alone (a version, an
  automatic copy or the current route). What it did not record stays empty; it is
  not filled in from the current choices. The exceptions: the student's class
  answers and subjects, which are about the student; the current route, while it
  fits the current choices; and the university of an older Social Sciences version
  of the same programme, because those never recorded one.
- So that nothing is lost, an automatic copy is stored with the choices it was
  part of. Pages record a choice that was not made as `null`.
- Removing the current route makes the last version current only if that version
  has exactly the current choices. Otherwise the choices stay without a route.
- My World never falls back to a version. It shows one when the student selects it.

The rules are `own_context`, `fits_choices` and `of_another_programme` in
`guidance_path.py`, and `src/lib/guidanceRecords.ts` for the page. The page's
fixture is written by `backend/tests/test_my_world_one_record.py`; after a
deliberate change, run that test with `UPDATE_MY_WORLD_FIXTURE=1`.

## Limits

- 20 versions that are deliberate or unknown. The oldest unknown goes first.
- 10 automatic copies, counted separately. The oldest goes first.
- Pushed-out ids are remembered (last 500) and ignored when a stale device
  resends them. That list is internal and never returned.

## Answer

`learningPlanSnapshots` holds only the student's own versions. Automatic copies
are in `automaticLearningPlanSnapshots`, which is read-only and absent when there
are none. They are stored together, automatic first; they are listed apart
because older apps open and print the last version.

If another save gets in between, the server reads again and rebuilds, up to three
more times. After that it reports that the path could not be saved.

## In the app

`changeGuidancePath` in `src/lib/guidanceSave.ts` is the one way a page changes a
route. It reads the account without any cache, applies the page's change to that,
and saves it with `expectedUpdatedAt` and `continuesSnapshotIds`. On a 409 it
reads again and repeats, up to three times. If the read fails it saves nothing;
the page keeps the choices on screen and offers a retry. Without a connection it
goes on from the last copy this device read from the account: the save then waits
on the device, or, if the connection comes back, `expectedUpdatedAt` stops it from
replacing anything newer.

- Every save has a new `snapshotId`. Only a deliberate Save (or Complete review)
  adds a version, with its own `keptAs`.
- A save follows a change. Opening, looking through or printing a route that is
  already saved writes nothing.
- A change made on the page is always sent, also when it gives back an earlier
  version (an undo) or takes the last choice away. A Social Sciences page does not
  work out by comparing whether something was changed: the learner's own actions
  count as changes (`d078RouteChanges.ts`) until a save is confirmed. The page
  hands an unsaved change to the next page once, in memory, so a reload, Back or a
  copied address never brings one. A save is skipped only when the account's
  current route is already exactly what would be stored.
- A saved change is also put in the page's address when that names the choices, so
  a reload shows them and not the ones from before (`useSavedAddress`). The older
  address itself, such as a version in My World or a shared link, opens as before.
- A route is stored only with what its page and plan show, and reopening it shows
  all of that again (`cascadeD078Selection`, `supportedD078Selection`).
- If nothing was changed on a Social Sciences page and its route has been replaced
  since, printing gives the current route and says so. Without a connection it says
  that the report needs one, and leaves nothing waiting.
- Offline, a save waits on the device with everything it continues. The replay
  reads the account again before sending it. The page replaces "Held on
  this device" once the save has arrived (`useWaitingSave`).
- A change of programme goes through `forProgramme`, which leaves out the
  university, requirements, fields, areas and roles chosen for the old one.
- A report is asked for by `snapshot_id` only for a version or an automatic copy.
  The current route is printed without one; an older route that was opened and not
  changed is printed by its id.
