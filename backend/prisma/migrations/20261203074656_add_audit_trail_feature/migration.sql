INSERT INTO "system_feature" (
    "feature_UUID",
    "feature_name",
    "description",
    "is_active"
)
VALUES (
    '82000000-0000-4000-8000-000000000010',
    'Audit Trail',
    'Read-only history of important system record changes.',
    TRUE
)
ON CONFLICT ("feature_UUID") DO NOTHING;
