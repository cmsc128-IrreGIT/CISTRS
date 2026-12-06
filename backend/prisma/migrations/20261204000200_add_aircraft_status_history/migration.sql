-- CreateTable
CREATE TABLE "aircraft_status_history" (
    "history_UUID" UUID NOT NULL,
    "aircraft_UUID" UUID NOT NULL,
    "previous_status_UUID" UUID NOT NULL,
    "previous_status_name" TEXT NOT NULL,
    "new_status_UUID" UUID NOT NULL,
    "new_status_name" TEXT NOT NULL,
    "actor_emp_UUID" UUID NOT NULL,
    "actor_account_UUID" UUID NOT NULL,
    "actor_username" TEXT NOT NULL,
    "actor_name" TEXT NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aircraft_status_history_pkey" PRIMARY KEY ("history_UUID")
);

-- CreateIndex
CREATE INDEX "aircraft_status_history_aircraft_UUID_changed_at_history_UU_idx" ON "aircraft_status_history"("aircraft_UUID", "changed_at" DESC, "history_UUID");

-- AddForeignKey
ALTER TABLE "aircraft_status_history" ADD CONSTRAINT "aircraft_status_history_aircraft_UUID_fkey" FOREIGN KEY ("aircraft_UUID") REFERENCES "aircraft"("aircraft_UUID") ON DELETE RESTRICT ON UPDATE CASCADE;

