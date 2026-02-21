
-- Add reserved_qty column to inventory_lots
ALTER TABLE inventory_lots ADD COLUMN reserved_qty DECIMAL(15, 3) DEFAULT '0' NOT NULL;

-- Create pick_lists table
CREATE TABLE pick_lists (
  id VARCHAR PRIMARY KEY,
  pick_list_number VARCHAR(50) UNIQUE NOT NULL,
  status VARCHAR(20) DEFAULT 'draft' NOT NULL,
  notes TEXT,
  created_by VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  completed_at TIMESTAMP
);

-- Create pick_list_items table
CREATE TABLE pick_list_items (
  id VARCHAR PRIMARY KEY,
  pick_list_id VARCHAR NOT NULL REFERENCES pick_lists(id) ON DELETE CASCADE,
  concat_description TEXT NOT NULL,
  be_number TEXT,
  be_date TEXT,
  job_number TEXT,
  qty_to_pick DECIMAL(15, 3) NOT NULL,
  uom TEXT,
  inventory_lot_id VARCHAR NOT NULL REFERENCES inventory_lots(id),
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Create index for faster queries
CREATE INDEX idx_pick_list_items_pick_list_id ON pick_list_items(pick_list_id);
CREATE INDEX idx_pick_list_items_lot_id ON pick_list_items(inventory_lot_id);
