INSERT INTO "system_feature" (
    "feature_UUID",
    "feature_name",
    "description",
    "is_active"
)
VALUES (
    '82000000-0000-4000-8000-000000000011',
    'Aircraft Compliance Management',
    'Create and update aircraft compliance records.',
    TRUE
)
ON CONFLICT ("feature_name") DO NOTHING;

INSERT INTO "position_feature_access" (
    "position_UUID",
    "feature_UUID"
)
SELECT
    p."position_UUID",
    f."feature_UUID"
FROM "position" p
CROSS JOIN "system_feature" f
WHERE p."position_name" IN (
    'President / CEO',
    'Accountable Manager'
)
AND f."feature_name" = 'Aircraft Compliance Management'
ON CONFLICT ("position_UUID", "feature_UUID") DO NOTHING;