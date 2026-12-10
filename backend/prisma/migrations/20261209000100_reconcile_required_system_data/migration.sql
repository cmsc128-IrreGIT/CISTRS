-- Reconcile required system configuration for databases upgraded without reseeding.
-- Source: standard event definitions and position routing from src/seeder/seed.json.
-- Existing event settings, existing routes, disabled features and operational records are preserved.
-- Only newly inserted notification event types receive default routing here.
-- Fresh databases receive position assignments from the normal initial seed once positions exist.
BEGIN;

-- Restore the intended CEO Audit Trail assignment (also present in the seed).
INSERT INTO "position_feature_access" ("position_UUID", "feature_UUID")
SELECT p."position_UUID", f."feature_UUID"
FROM "position" p
CROSS JOIN "system_feature" f
WHERE p."position_name" = 'President / CEO'
  AND f."feature_name" = 'Audit Trail'
  AND f."is_active" = TRUE
ON CONFLICT ("position_UUID", "feature_UUID") DO NOTHING;

-- Use the seed UUIDs so the fresh-install seeder and its foreign keys remain compatible.
-- An unexpected UUID collision with another event aborts instead of overwriting it.
WITH defaults("type_UUID", event_code, category, description, default_severity,
              threshold_days, threshold_hours, whatsapp_template, notify_subject) AS (
    VALUES
        ('84000000-0000-4000-8000-000000000001', 'PER_LIC_EXPIRING', 'Personnel', 'Pilot or personnel license expiring soon.', 'Warning', ARRAY[60, 30, 15]::integer[], NULL, 'per_lic_expiring', TRUE),
        ('84000000-0000-4000-8000-000000000002', 'PER_LIC_EXPIRED', 'Personnel', 'Pilot or personnel license has expired.', 'Critical', ARRAY[]::integer[], NULL, 'per_lic_expired', TRUE),
        ('84000000-0000-4000-8000-000000000003', 'PER_MED_EXPIRING', 'Personnel', 'Medical certificate expiring soon.', 'Warning', ARRAY[30, 15]::integer[], NULL, 'per_med_expiring', TRUE),
        ('84000000-0000-4000-8000-000000000004', 'PER_MED_EXPIRED', 'Personnel', 'Medical certificate has expired.', 'Critical', ARRAY[]::integer[], NULL, 'per_med_expired', TRUE),
        ('84000000-0000-4000-8000-000000000005', 'PER_TRN_EXPIRING', 'Personnel', 'Recurrent training due soon.', 'Warning', ARRAY[30]::integer[], NULL, 'per_trn_expiring', FALSE),
        ('84000000-0000-4000-8000-000000000006', 'INV_LOW_STOCK', 'Inventory', 'Part quantity is at or below minimum stock level.', 'Warning', ARRAY[]::integer[], NULL, 'inv_low_stock', FALSE),
        ('84000000-0000-4000-8000-000000000007', 'INV_OUT_OF_STOCK', 'Inventory', 'Part quantity reached zero.', 'Critical', ARRAY[]::integer[], NULL, 'inv_out_of_stock', FALSE),
        ('84000000-0000-4000-8000-000000000008', 'INV_PART_EXPIRING', 'Inventory', 'Part shelf-life or seal expiration approaching.', 'Warning', ARRAY[30]::integer[], NULL, 'inv_part_expiring', FALSE),
        ('84000000-0000-4000-8000-000000000009', 'MAINT_AD_DUE_DATE', 'Maintenance', 'Airworthiness Directive due date approaching.', 'Warning', ARRAY[30, 15, 7]::integer[], NULL, 'maint_ad_due_date', FALSE),
        ('84000000-0000-4000-8000-000000000010', 'MAINT_AD_DUE_HOURS', 'Maintenance', 'Aircraft hours approaching Airworthiness Directive due hours.', 'Warning', ARRAY[]::integer[], 20, 'maint_ad_due_hours', FALSE),
        ('84000000-0000-4000-8000-000000000011', 'MAINT_AD_OVERDUE', 'Maintenance', 'Airworthiness Directive is overdue.', 'Critical', ARRAY[]::integer[], NULL, 'maint_ad_overdue', FALSE),
        ('84000000-0000-4000-8000-000000000012', 'MAINT_CPCP_DUE', 'Maintenance', 'CPCP task due date or hours approaching.', 'Warning', ARRAY[30, 15, 7]::integer[], NULL, 'maint_cpcp_due', FALSE),
        ('84000000-0000-4000-8000-000000000013', 'AIRCRAFT_STATUS_CHANGE', 'Aircraft', 'Aircraft status changed to AOG or Maintenance.', 'Info', ARRAY[]::integer[], NULL, 'aircraft_status_change', FALSE),
        ('84000000-0000-4000-8000-000000000014', 'FLT_QA_PENDING', 'Aircraft', 'Logbook sector added with QA check pending.', 'Info', ARRAY[]::integer[], NULL, NULL, FALSE),
        ('84000000-0000-4000-8000-000000000015', 'FUEL_DISCREPANCY', 'Aircraft', 'Fuel departure minus fuel used does not match fuel arrival.', 'Warning', ARRAY[]::integer[], NULL, 'fuel_discrepancy', FALSE)
), inserted AS (
    INSERT INTO "notification_type" (
        "type_UUID", event_code, category, description, default_severity,
        threshold_days, threshold_hours, whatsapp_template, notify_subject
    )
    SELECT "type_UUID"::uuid, event_code, category::"notification_category",
           description, default_severity::"notification_severity", threshold_days,
           threshold_hours::numeric(10,2), whatsapp_template, notify_subject
    FROM defaults
    WHERE TRUE
    ON CONFLICT (event_code) DO NOTHING
    RETURNING "type_UUID", event_code
), default_routes(event_code, position_name) AS (
    VALUES
        ('PER_LIC_EXPIRING', 'President / CEO'),
        ('PER_LIC_EXPIRING', 'Quality Manager'),
        ('PER_LIC_EXPIRING', 'Accountable Manager'),
        ('PER_LIC_EXPIRED', 'President / CEO'),
        ('PER_LIC_EXPIRED', 'Accountable Manager'),
        ('PER_MED_EXPIRING', 'President / CEO'),
        ('PER_MED_EXPIRED', 'President / CEO'),
        ('PER_TRN_EXPIRING', 'President / CEO'),
        ('PER_TRN_EXPIRING', 'Accountable Manager'),
        ('INV_LOW_STOCK', 'Inventory Officer'),
        ('INV_LOW_STOCK', 'President / CEO'),
        ('INV_OUT_OF_STOCK', 'Inventory Officer'),
        ('INV_OUT_OF_STOCK', 'Chief Aircraft Mechanic'),
        ('INV_OUT_OF_STOCK', 'President / CEO'),
        ('INV_PART_EXPIRING', 'Inventory Officer'),
        ('MAINT_AD_DUE_DATE', 'Chief Aircraft Mechanic'),
        ('MAINT_AD_DUE_HOURS', 'Chief Aircraft Mechanic'),
        ('MAINT_AD_OVERDUE', 'President / CEO'),
        ('MAINT_AD_OVERDUE', 'Accountable Manager'),
        ('MAINT_AD_OVERDUE', 'Chief Aircraft Mechanic'),
        ('MAINT_CPCP_DUE', 'Chief Aircraft Mechanic'),
        ('AIRCRAFT_STATUS_CHANGE', 'Accountable Manager'),
        ('AIRCRAFT_STATUS_CHANGE', 'Captain'),
        ('AIRCRAFT_STATUS_CHANGE', 'First Officer'),
        ('AIRCRAFT_STATUS_CHANGE', 'President / CEO'),
        ('FLT_QA_PENDING', 'Captain'),
        ('FLT_QA_PENDING', 'Accountable Manager'),
        ('FUEL_DISCREPANCY', 'Accountable Manager')
)
INSERT INTO "notification_type_position" ("type_UUID", "position_UUID")
SELECT i."type_UUID", p."position_UUID"
FROM inserted i
JOIN default_routes r ON r.event_code = i.event_code
JOIN "position" p ON p."position_name" = r.position_name
ON CONFLICT ("type_UUID", "position_UUID") DO NOTHING;

COMMIT;
