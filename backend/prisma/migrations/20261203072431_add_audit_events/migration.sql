CREATE TABLE "audit_event" (
    "audit_UUID" UUID NOT NULL,
    "record_type" TEXT NOT NULL,
    "record_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "actor_emp_UUID" UUID NOT NULL,
    "actor_account_UUID" UUID NOT NULL,
    "actor_username" TEXT NOT NULL,
    "actor_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_event_pkey" PRIMARY KEY ("audit_UUID"),
    CONSTRAINT "audit_event_action_valid" CHECK (
        "action" IN (
            'CREATE',
            'UPDATE',
            'DEACTIVATE',
            'REACTIVATE',
            'DELETE',
            'ASSIGN',
            'RETURN',
            'STATUS_CHANGE'
        )
    )
);

CREATE INDEX "audit_event_created_at_audit_UUID_idx"
    ON "audit_event"("created_at" DESC, "audit_UUID");
CREATE INDEX "audit_event_record_type_record_id_created_at_idx"
    ON "audit_event"("record_type", "record_id", "created_at");
CREATE INDEX "audit_event_actor_emp_UUID_created_at_idx"
    ON "audit_event"("actor_emp_UUID", "created_at");

CREATE FUNCTION prevent_audit_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Audit events are append-only and cannot be modified or deleted';
END;
$$;

CREATE TRIGGER "audit_event_prevent_update_delete"
    BEFORE UPDATE OR DELETE ON "audit_event"
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();

CREATE TRIGGER "audit_event_prevent_truncate"
    BEFORE TRUNCATE ON "audit_event"
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_event_mutation();
