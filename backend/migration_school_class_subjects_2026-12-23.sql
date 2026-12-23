-- PROPOSED, NOT APPLIED.
-- The subjects a secondary school teaches in its Science, Art and Commercial
-- classes, entered by the school itself.
--
-- Why: JS students may only be shown class subjects their own school has
-- confirmed. There is nowhere to record them today. No list is shipped here:
-- the table starts empty and this file inserts nothing.
--
-- Shape: one row per school and class.
--   * No row           = the school has not filled this class in.
--   * offered = false  = the school says it does not have this class.
--   * subject_codes    = skillup_dev.subject_catalog.code values. An array
--                        cannot carry a foreign key, so the API checks every
--                        code on every save.
--   * list_complete    = the school says nothing is left to add. An unfinished
--                        list must never be read as "this subject is absent".
--   * confirmed_by_role = the role of the seat that last saved it. No user id,
--                        name or email is stored.
--   * version          = goes up by one on each save, so two people cannot
--                        overwrite each other.
--   * prefilled_from   = id of a supplied list the form was filled from. Always
--                        NULL for now; it is here so that supplied lists do not
--                        need a second schema change.
--
-- Until this is applied the API answers "not available yet" to the school and
-- saves nothing, and students keep "Your school has not confirmed its streams
-- here yet".
--
-- ORDER: apply AFTER migration_career_base_registry.sql, which creates
-- skillup_dev.schools. Students also need schools.verification_status
-- (migration_institution_verification_proof.sql): without that column no school
-- counts as verified and no list is shown to a student.
--
-- Additive and safe to run again. Manual-only: apply with the SQL Editor or
-- psql, never from local code.
--
-- Verify after applying (read-only):
--   SELECT relrowsecurity FROM pg_class
--   WHERE oid = 'skillup_dev.school_class_subjects'::regclass;          -- true
--   SELECT grantee, privilege_type FROM information_schema.role_table_grants
--   WHERE table_schema = 'skillup_dev' AND table_name = 'school_class_subjects'
--     AND grantee IN ('PUBLIC', 'anon', 'authenticated');               -- no rows
--   SELECT count(*) FROM pg_policies
--   WHERE schemaname = 'skillup_dev' AND tablename = 'school_class_subjects'; -- 0
--   SELECT count(*) FROM skillup_dev.school_class_subjects;             -- 0
--
-- Roll back (only while it holds nothing a school entered):
--   DROP TABLE skillup_dev.school_class_subjects;

BEGIN;

CREATE TABLE IF NOT EXISTS skillup_dev.school_class_subjects (
    school_id         UUID NOT NULL REFERENCES skillup_dev.schools(id) ON DELETE CASCADE,
    class_key         TEXT NOT NULL CHECK (class_key IN ('science', 'art', 'commercial')),
    offered           BOOLEAN NOT NULL DEFAULT true,
    subject_codes     TEXT[] NOT NULL DEFAULT '{}',
    list_complete     BOOLEAN NOT NULL DEFAULT false,
    confirmed_by_role TEXT NOT NULL CHECK (confirmed_by_role IN (
                          'owner', 'institution_admin', 'admin', 'educator', 'provisioning_manager')),
    confirmed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version           INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    prefilled_from    TEXT,
    PRIMARY KEY (school_id, class_key),
    CONSTRAINT school_class_subjects_not_offered_is_empty
        CHECK (offered OR (cardinality(subject_codes) = 0 AND NOT list_complete)),
    CONSTRAINT school_class_subjects_complete_has_subjects
        CHECK (NOT list_complete OR cardinality(subject_codes) > 0)
);

-- No policy: only the API's service client may read or write.
ALTER TABLE skillup_dev.school_class_subjects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE skillup_dev.school_class_subjects FROM PUBLIC, anon, authenticated;

COMMIT;
