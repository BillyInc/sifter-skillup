-- PROPOSED, NOT APPLIED.
-- JS1, JS2 and JS3 as first-class student user types.
--
-- Why: skillup_dev.student_starting_points.user_type has a CHECK
-- (student_starting_points_user_type_check) that allows only the seven
-- existing values. The API model (StartingPointIn.userType) accepts any
-- string, so a JS learner who saves userType 'js1' | 'js2' | 'js3' would be
-- refused by the database at insert/update. This file widens that one CHECK
-- by exactly three values. Same pattern as
-- migration_ss3_secondary_starting_point_patch.sql.
--
-- DEPLOY ORDER WARNING: the API accepts userType 'js1'|'js2'|'js3' BEFORE this
-- migration is applied (StartingPointIn.userType is a plain string). Until it is
-- applied, a JS save is refused by the database and the API answers with the
-- generic "Could not save starting point." message. Keep the frontend JS flag
-- OFF until this migration has been applied and verified.
--
-- SS3-patch rerun hazard: migration_ss3_secondary_starting_point_patch.sql
-- re-creates the same constraint with only the original seven values. Re-running
-- it after this file silently removes js1/js2/js3 again (and fails if any JS row
-- exists). That patch file is deliberately NOT edited: apply it once, before this
-- file. If it is ever re-run, re-run this file afterwards. Whether either file has
-- been applied to a database is answered by a preflight, not by this comment.
--
-- What it does NOT do:
--   * ss_class CHECK ('ss1','ss2','ss3') is unchanged. A JS learner keeps
--     ss_class NULL; JS is a user type, not a sub-stage of senior_secondary.
--   * No data is changed or backfilled (no JS row can exist yet), no table,
--     column, index, seed or other constraint is touched.
--
-- Additive and idempotent: re-running drops and re-adds the same-named CHECK
-- with the same ten values. Every row that satisfies the old CHECK satisfies
-- the new one, so the ADD cannot fail on existing data.
--
-- ORDER: apply AFTER migration_student_pipeline_live.sql (creates the table)
-- and AFTER migration_ss3_secondary_starting_point_patch.sql. That patch
-- re-creates the same constraint with the old seven values; re-running it
-- after this file would silently remove js1/js2/js3 again.
--
-- Preflight (read-only), before applying:
--   SELECT pg_get_constraintdef(oid)
--   FROM pg_constraint
--   WHERE conrelid = 'skillup_dev.student_starting_points'::regclass
--     AND conname = 'student_starting_points_user_type_check';
--   -- expect the seven values; no 'js1'
--   SELECT user_type, count(*) FROM skillup_dev.student_starting_points
--   GROUP BY 1 ORDER BY 1;   -- every value must be one of the seven
--
-- Verify after applying:
--   SELECT pg_get_constraintdef(oid)
--   FROM pg_constraint
--   WHERE conrelid = 'skillup_dev.student_starting_points'::regclass
--     AND conname = 'student_starting_points_user_type_check';
--   -- expect all ten values, including 'js1','js2','js3'
--   SELECT pg_get_constraintdef(oid)
--   FROM pg_constraint
--   WHERE conrelid = 'skillup_dev.student_starting_points'::regclass
--     AND conname = 'student_starting_points_ss_class_check';
--   -- still ss1, ss2, ss3 only
--
-- Roll back (only if needed; first make sure no js1/js2/js3 row exists, or the
-- re-added CHECK will fail):
--   SELECT count(*) FROM skillup_dev.student_starting_points
--   WHERE user_type IN ('js1','js2','js3');   -- must be 0
--   then re-run migration_ss3_secondary_starting_point_patch.sql.

BEGIN;

ALTER TABLE skillup_dev.student_starting_points
  DROP CONSTRAINT IF EXISTS student_starting_points_user_type_check;

ALTER TABLE skillup_dev.student_starting_points
  ADD CONSTRAINT student_starting_points_user_type_check
  CHECK (
    user_type IN (
      'senior_secondary',
      'ss3_secondary',
      'jamb',
      'student',
      'skilled_worker',
      'professional',
      'graduate',
      'js1',
      'js2',
      'js3'
    )
  );

COMMIT;
