
-- Create delivery_advices table
CREATE TABLE IF NOT EXISTS "delivery_advices" (
  "id" VARCHAR PRIMARY KEY,
  "da_number" VARCHAR(100) NOT NULL UNIQUE,
  "da_date" TEXT,
  "shipper_details" TEXT,
  "consignee_details" TEXT,
  "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "total_qty" DECIMAL(15, 3),
  "uploaded_by" VARCHAR(255),
  "created_at" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create delivery_advice_items table
CREATE TABLE IF NOT EXISTS "delivery_advice_items" (
  "id" VARCHAR PRIMARY KEY,
  "delivery_advice_id" VARCHAR NOT NULL REFERENCES "delivery_advices"("id") ON DELETE CASCADE,
  "sl_no" TEXT,
  "part_no" TEXT,
  "product_description" TEXT NOT NULL,
  "qty" DECIMAL(15, 3) NOT NULL,
  "qty_in_unit" TEXT,
  "unit_price_inr" DECIMAL(15, 2),
  "value_inr" DECIMAL(15, 2),
  "qty_allocated" DECIMAL(15, 3) NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Add DA columns to inventory_allocations
ALTER TABLE "inventory_allocations" 
ADD COLUMN IF NOT EXISTS "da_number" VARCHAR(100),
ADD COLUMN IF NOT EXISTS "da_item_id" VARCHAR REFERENCES "delivery_advice_items"("id") ON DELETE CASCADE;

-- Make outward_record_id nullable since we can allocate via DA
ALTER TABLE "inventory_allocations" 
ALTER COLUMN "outward_record_id" DROP NOT NULL;

-- Create indexes
CREATE INDEX IF NOT EXISTS "idx_da_items_da_id" ON "delivery_advice_items"("delivery_advice_id");
CREATE INDEX IF NOT EXISTS "idx_allocations_da_number" ON "inventory_allocations"("da_number");
CREATE INDEX IF NOT EXISTS "idx_allocations_da_item_id" ON "inventory_allocations"("da_item_id");
