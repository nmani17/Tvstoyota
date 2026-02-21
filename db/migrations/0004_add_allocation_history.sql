
-- Add approval fields to delivery_advices
ALTER TABLE "delivery_advices" 
ADD COLUMN IF NOT EXISTS "approved_by" VARCHAR(255),
ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP;

-- Create allocation_history table
CREATE TABLE IF NOT EXISTS "allocation_history" (
  "id" VARCHAR PRIMARY KEY,
  "da_number" VARCHAR(100) NOT NULL,
  "da_item_id" VARCHAR NOT NULL REFERENCES "delivery_advice_items"("id") ON DELETE CASCADE,
  "product_description" TEXT NOT NULL,
  "lot_id" VARCHAR NOT NULL REFERENCES "inventory_lots"("id"),
  "be_number" TEXT,
  "be_date" TEXT,
  "job_number" TEXT,
  "allocated_qty" DECIMAL(15, 3) NOT NULL,
  "lot_balance_before" DECIMAL(15, 3) NOT NULL,
  "lot_balance_after" DECIMAL(15, 3) NOT NULL,
  "allocation_sequence" INTEGER NOT NULL,
  "created_at" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS "idx_allocation_history_da_number" ON "allocation_history"("da_number");
CREATE INDEX IF NOT EXISTS "idx_allocation_history_da_item_id" ON "allocation_history"("da_item_id");
CREATE INDEX IF NOT EXISTS "idx_allocation_history_lot_id" ON "allocation_history"("lot_id");
