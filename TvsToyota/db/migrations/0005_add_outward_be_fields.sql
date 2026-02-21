-- Add outward BE fields to delivery_advices
ALTER TABLE "delivery_advices" 
ADD COLUMN IF NOT EXISTS "outward_be_number" TEXT,
ADD COLUMN IF NOT EXISTS "outward_be_date" TEXT;
