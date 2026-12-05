CREATE TYPE "restock_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "inventory_restock_request" (
    "request_UUID" UUID NOT NULL,
    "part_UUID" UUID NOT NULL,
    "location_UUID" UUID NOT NULL,
    "requester_emp_UUID" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "needed_by" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "restock_request_status" NOT NULL DEFAULT 'PENDING',
    "reviewer_emp_UUID" UUID,
    "review_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "inventory_restock_request_pkey" PRIMARY KEY ("request_UUID"),
    CONSTRAINT "inventory_restock_request_part_UUID_fkey"
        FOREIGN KEY ("part_UUID") REFERENCES "part"("part_UUID")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_restock_request_location_UUID_fkey"
        FOREIGN KEY ("location_UUID") REFERENCES "inventory_location"("location_UUID")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_restock_request_requester_emp_UUID_fkey"
        FOREIGN KEY ("requester_emp_UUID") REFERENCES "employee"("emp_UUID")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "inventory_restock_request_reviewer_emp_UUID_fkey"
        FOREIGN KEY ("reviewer_emp_UUID") REFERENCES "employee"("emp_UUID")
        ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "inventory_restock_request_status_created_at_idx"
    ON "inventory_restock_request"("status", "created_at");
CREATE INDEX "inventory_restock_request_requester_emp_UUID_created_at_idx"
    ON "inventory_restock_request"("requester_emp_UUID", "created_at");
