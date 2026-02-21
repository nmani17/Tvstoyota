# Excel Upload Dashboard with FIFO Inventory Allocation

## Overview
A React application for uploading Excel files with Z/T type classification (Z=Inward, T=Outward), implementing FIFO (First In, First Out) inventory allocation logic. The system automatically allocates outward (T) records against inward (Z) records based on matching product descriptions, HSN codes, and units of measurement.

## Current Features
- **User Authentication**: Session-based login/logout with protected routes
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
1. **users** - User accounts for authentication:
   - username, email, password_hash
   - is_active flag for account status

2. **upload_records** - Stores all fields from uploaded Excel files:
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

## Recent Changes (Dec 21, 2025)
1. **User Authentication**: Session-based login/logout with protected routes
2. **Login Page**: Beautiful login UI with form validation and error messages
   - Shows specific error messages for incorrect password vs. username not found
   - Navigation link to registration page
3. **Registration Page**: New user signup with validation
   - Username, email, and password fields
   - Password confirmation validation
   - Duplicate username/email checking
   - SHA256 password hashing before storage
   - Automatic login after successful registration
4. **Session Management**: Express-session middleware with secure cookie handling
5. **Logout Button**: Added to sidebar footer for easy access
6. **API Endpoints**: 
   - `/api/auth/login` - Login with error differentiation
   - `/api/auth/register` - New user registration with validation
   - `/api/auth/logout` - Logout and session cleanup
   - `/api/auth/me` - Get authenticated user info

## Previous Changes (Nov 1, 2025)
1. **Database Schema**: Added inventory_lots, inventory_allocations, and jobs tables
2. **FIFO Service**: Created allocation algorithm with transactional integrity
3. **API Endpoints**: Added /api/lots, /api/status, /api/allocations/rebuild, /api/jobs/:jobId
4. **UI Enhancements**: Built inventory status view with filters
5. **Bug Fixes**: Fixed status query URL construction, stale data after rebuild
6. **Background Jobs**: Implemented async rebuild with real-time progress tracking (solves timeout issues)
7. **Batch Processing**: Added batch inserts (500 records/batch) to prevent PostgreSQL parameter limit errors
8. **Progress UI**: Created ProgressIndicator component with live updates during rebuild operations

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login with username/password
- `POST /api/auth/logout` - Logout and clear session
- `GET /api/auth/me` - Get current authenticated user

### Data Operations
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

## How to Use

### First Time Setup
1. Click "Create one" to go to the registration page
2. Enter a new username, email, and password (minimum 6 characters)
3. Confirm your password and click "Create Account"
4. You'll be automatically logged in and redirected to the dashboard

### Logging In
1. Enter your username and password
2. You'll see specific error messages:
   - "Username not found" if the username doesn't exist
   - "Incorrect password" if the password is wrong
3. Once authenticated, you'll have full access to all features

### Password Requirements
- Minimum 6 characters
- Passwords are hashed with SHA256 before storage
- No password recovery yet - remember your password

## Next Steps
- Add password reset functionality
- Implement email verification for new accounts
- Add user profile management page
- Implement server-side filtering for lots API (performance optimization)
- Add allocation breakdown details when clicking on T records
- Create detailed allocation history view
- Add export functionality for inventory reports
- Implement data validation and error handling enhancements
