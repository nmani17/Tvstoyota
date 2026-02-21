# Excel Upload Dashboard with FIFO Inventory Allocation

## Overview
A React application for uploading Excel files with Z/T type classification (Z=Inward, T=Outward), implementing FIFO (First In, First Out) inventory allocation logic. The system automatically allocates outward (T) records against inward (Z) records based on matching product descriptions, HSN codes, and units of measurement.

## Current Features
- **Excel File Upload**: Upload .xlsx or .xls files with drag-and-drop or file selector
- **Type Classification**: Select Z (Inward) or T (Outward) type before uploading
- **FIFO Allocation**: Automatic allocation of T records against Z records using First In, First Out logic
- **Inventory Tracking**: Real-time tracking of total, allocated, and remaining quantities for each lot
- **PostgreSQL Storage**: All data stored persistently with transactional integrity
- **Inventory Status View**: View allocation status by product description with filtering
- **Real-time Updates**: Grid and status automatically refresh after uploads and rebuilds

## Architecture
- **Frontend**: React with TypeScript, Tailwind CSS, Shadcn UI components
- **Backend**: Express.js with Drizzle ORM
- **Database**: PostgreSQL (Neon)
- **File Processing**: XLSX library for parsing Excel files

## Database Schema

### Tables
1. **upload_records** - Stores all fields from uploaded Excel files:
   - File type (Z/T), job details, product information
   - Financial data, shipping details, customs information
   - 60+ columns matching Excel structure

2. **inventory_lots** - One lot per Z record:
   - Tracks total_qty, allocated_qty, remaining_qty
   - BE date for FIFO ordering
   - Links to upload_records via upload_record_id

3. **inventory_allocations** - Many-to-many T-to-Z linkages:
   - Records which T records allocated against which Z lots
   - Tracks allocation_qty and allocation_sequence
   - Ensures audit trail of all allocations

### FIFO Allocation Logic
- **Matching Criteria**: concatDescription + hsn + uom (null-safe comparison)
- **FIFO Order**: Allocates against oldest lots first (BE date ascending)
- **Transactional**: Uses SELECT FOR UPDATE to prevent double-allocation
- **Date Parsing**: Handles DD/MM/YYYY, YYYY-MM-DD, and Excel serial numbers

## Recent Changes (Nov 1, 2025)
1. **Database Schema**: Added inventory_lots, inventory_allocations, and jobs tables
2. **FIFO Service**: Created allocation algorithm with transactional integrity
3. **API Endpoints**: Added /api/lots, /api/status, /api/allocations/rebuild, /api/jobs/:jobId
4. **UI Enhancements**: Built inventory status view with filters
5. **Bug Fixes**: Fixed status query URL construction, stale data after rebuild
6. **Background Jobs**: Implemented async rebuild with real-time progress tracking (solves timeout issues)
7. **Batch Processing**: Added batch inserts (500 records/batch) to prevent PostgreSQL parameter limit errors
8. **Progress UI**: Created ProgressIndicator component with live updates during rebuild operations

## API Endpoints
- `POST /api/upload` - Upload Excel file with file type (Z/T), auto-allocates
- `GET /api/records` - Fetch all uploaded records
- `GET /api/lots` - Fetch inventory lots with optional filters
- `GET /api/status/concat-desc/:value` - Get allocation status for product
- `POST /api/allocations/rebuild` - Start background rebuild job, returns jobId immediately
- `GET /api/jobs/:jobId` - Fetch job status and progress for background operations

## User Workflow

### Upload Workflow
1. User navigates to the Upload page
2. User selects file type (Z for Inward or T for Outward)
3. User selects Excel file via file picker
4. User clicks "Upload and Store Data"
5. Data is parsed, validated, and stored in PostgreSQL
6. FIFO allocation automatically runs for new T records
7. Success toast appears with record count

### Inventory Status Workflow
1. User navigates to the Records page
2. User selects a Concat Description from dropdown
3. Status Summary Card displays:
   - Total Inward quantity
   - Total Allocated quantity  
   - Total Remaining quantity
   - Allocation percentage
4. Inventory Lots table shows Z records with balances
5. User can filter by Job Number or BE Number
6. User can rebuild allocations if needed

## Next Steps
- Implement server-side filtering for lots API (performance optimization)
- Add allocation breakdown details when clicking on T records
- Create detailed allocation history view
- Add export functionality for inventory reports
- Implement data validation and error handling enhancements
