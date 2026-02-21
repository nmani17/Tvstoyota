
# Application Flowchart

## System Overview
```
┌─────────────────────────────────────────────────────────────────┐
│                    Inventory Management System                   │
│                   (Excel-based FIFO Allocation)                  │
└─────────────────────────────────────────────────────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
                ▼               ▼               ▼
        ┌───────────┐   ┌───────────┐   ┌───────────┐
        │  Upload   │   │ Inventory │   │ Delivery  │
        │   Excel   │   │  Status   │   │  Advice   │
        └───────────┘   └───────────┘   └───────────┘
```

---

## 1. Upload Excel Workflow (Z/T Type)

```
START: User visits Upload Page
        │
        ▼
┌───────────────────┐
│ Select File Type  │
│  ○ Z (Inward)     │
│  ○ T (Outward)    │
└────────┬──────────┘
         │
         ▼
┌────────────────────┐
│ Select Excel File  │
│ (.xlsx, .xls)      │
└────────┬───────────┘
         │
         ▼
┌────────────────────┐
│  Parse Excel File  │
│  (XLSX.read)       │
└────────┬───────────┘
         │
         ▼
┌────────────────────────┐
│ Store in PostgreSQL    │
│ (upload_records table) │
└────────┬───────────────┘
         │
         ├─── Type = Z? ───────────┐
         │                         │
         ▼ Yes                     ▼ No (Type = T)
┌────────────────────┐      ┌─────────────────────┐
│ Create Inventory   │      │ Allocate Against    │
│ Lots (FIFO Queue)  │      │ Existing Z Lots     │
│                    │      │ (FIFO Logic)        │
│ - Total Qty        │      │                     │
│ - Allocated Qty=0  │      │ Match by:           │
│ - Remaining Qty    │      │ - concatDescription │
│ - Reserved Qty=0   │      │ - HSN               │
└────────┬───────────┘      │ - UOM               │
         │                  └──────┬──────────────┘
         │                         │
         │                         ▼
         │              ┌──────────────────────┐
         │              │ Update Lot Balances  │
         │              │ - Allocated Qty ↑    │
         │              │ - Remaining Qty ↓    │
         │              └──────────┬───────────┘
         │                         │
         └─────────────┬───────────┘
                       │
                       ▼
              ┌────────────────┐
              │ Show Success   │
              │ Toast Message  │
              └────────────────┘
                       │
                       ▼
                     END
```

---

## 2. Inventory Status Workflow

```
START: User visits Records Page
        │
        ▼
┌────────────────────────────┐
│ Search Concat Description  │
│ (Combobox with Search)     │
└────────┬───────────────────┘
         │
         ▼
┌─────────────────────────┐
│ Fetch Inventory Summary │
│                         │
│ Total Inward (Z files)  │
│ Total Allocated         │
│ Total Remaining         │
│ Allocation %            │
└────────┬────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Display Two Tables:      │
│                          │
│ 1. Z-Type (Inward Lots)  │
│    - BE Number/Date      │
│    - Job Number          │
│    - Total/Allocated/Rem │
│    - Status Badge        │
│                          │
│ 2. T-Type (Outward Recs) │
│    - BE Number/Date      │
│    - Quantity            │
└────────┬─────────────────┘
         │
         ├─── Filter Options ───┐
         │                      │
         ▼                      ▼
┌───────────────┐    ┌──────────────────┐
│ Job Number    │    │ BE Number        │
│ Filter        │    │ Filter           │
└───────────────┘    └──────────────────┘
         │                      │
         └──────────┬───────────┘
                    │
                    ▼
           ┌─────────────────┐
           │ Rebuild Button? │
           └────────┬────────┘
                    │
                    ▼ Yes
           ┌─────────────────────┐
           │ Start Background    │
           │ Rebuild Job         │
           │                     │
           │ - Delete all allocs │
           │ - Re-run FIFO       │
           │ - Progress tracking │
           └─────────┬───────────┘
                     │
                     ▼
                   END
```

---

## 3. Pick List Creation Workflow

```
START: User visits Pick List Page
        │
        ▼
┌─────────────────────────┐
│ Select Item Description │
│ (Combobox Search)       │
└────────┬────────────────┘
         │
         ▼
┌─────────────────────────────┐
│ Show Available Inventory    │
│ Grouped by BE Number        │
│                             │
│ For Each BE:                │
│  - Job Number               │
│  - Available Qty (Rem-Res)  │
│  - UOM                      │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────┐
│ User Adds Items to List │
│ (Click "Add" button)    │
└────────┬────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Enter Qty to Pick        │
│ for Each Item            │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Validation:              │
│ - Qty > 0?               │
│ - Qty ≤ Available?       │
└────────┬─────────────────┘
         │
         ▼ Valid
┌──────────────────────────┐
│ Create Pick List         │
│ - Generate PL Number     │
│ - Status = "draft"       │
│ - Update Reserved Qty    │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Show Success Message     │
│ Clear Form               │
└──────────────────────────┘
         │
         ▼
       END
```

---

## 4. Delivery Advice (DA) Workflow

```
START: User visits DA Page
        │
        ├──── Tab: Create DA ────┐
        │                        │
        ▼                        │
┌────────────────────┐           │
│ Upload DA Excel    │           │
│ (.xlsx, .xlsm)     │           │
└────────┬───────────┘           │
         │                       │
         ▼                       │
┌────────────────────┐           │
│ Parse DA File      │           │
│                    │           │
│ Extract:           │           │
│ - DA Number        │           │
│ - DA Date          │           │
│ - Shipper Details  │           │
│ - Consignee Info   │           │
│ - Items List       │           │
└────────┬───────────┘           │
         │                       │
         ▼                       │
┌────────────────────────┐       │
│ Store DA in Database   │       │
│ Status = pending       │       │
└────────┬───────────────┘       │
         │                       │
         ▼                       │
┌────────────────────────┐       │
│ Show in Pending List   │       │
│ with Preview Button    │       │
└────────┬───────────────┘       │
         │                       │
         ▼                       │
┌────────────────────────┐       │
│ User Clicks Preview    │       │
└────────┬───────────────┘       │
         │                       │
         ▼                       │
┌─────────────────────────────┐  │
│ Generate Allocation Preview │  │
│                             │  │
│ For Each Item:              │  │
│  - Search by Part No        │  │
│  - Find Available Lots      │  │
│  - Calculate FIFO Alloc     │  │
│  - Show Sequence            │  │
│  - Check Shortage           │  │
└────────┬────────────────────┘  │
         │                       │
         ▼                       │
┌────────────────────────┐       │
│ User Approves?         │       │
└────────┬───────────────┘       │
         │                       │
         ▼ Yes                   │
┌─────────────────────────────┐  │
│ Execute Allocation          │  │
│ (Transaction):              │  │
│                             │  │
│ 1. Create Allocations       │  │
│ 2. Update Lot Balances      │  │
│ 3. Create T-Type Records    │  │
│ 4. Store History            │  │
│ 5. Update DA Status         │  │
│    - allocated/partial      │  │
└────────┬────────────────────┘  │
         │                       │
         └───────────────────────┼─── Tab: History
                                 │
                                 ▼
                        ┌─────────────────┐
                        │ Search Options: │
                        │                 │
                        │ - DA Number     │
                        │ - From Date     │
                        │ - To Date       │
                        └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │ Show Filtered   │
                        │ DA List         │
                        │ (allocated only)│
                        └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────┐
                        │ View Details    │
                        │ Button          │
                        └────────┬────────┘
                                 │
                                 ▼
                        ┌─────────────────────┐
                        │ Show Full History   │
                        │                     │
                        │ - All Allocations   │
                        │ - Lot Details       │
                        │ - Balances Before/  │
                        │   After             │
                        │ - Timestamps        │
                        └─────────────────────┘
                                 │
                                 ▼
                               END
```

---

## 5. Item-Level History Workflow

```
START: User visits Item History Page
        │
        ▼
┌──────────────────────────┐
│ Search Product           │
│ Description              │
│ (Min 2 chars)            │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────┐
│ Select Item from Results │
└────────┬─────────────────┘
         │
         ▼
┌──────────────────────────────┐
│ Fetch All Records for Item   │
│ (Z and T types)              │
│ Order by: createdAt ASC      │
└────────┬─────────────────────┘
         │
         ▼
┌──────────────────────────────┐
│ Calculate Summary Stats:     │
│                              │
│ - Total Z Files (Inward)     │
│ - Total T Files (Outward)    │
│ - Total Inward Qty           │
│ - Total Outward Qty          │
│ - Remaining Qty (In - Out)   │
└────────┬─────────────────────┘
         │
         ▼
┌──────────────────────────────┐
│ Fetch Lot Remaining Qty      │
│ for Each Z-Type Record       │
└────────┬─────────────────────┘
         │
         ▼
┌──────────────────────────────┐
│ Display Chronological Table: │
│                              │
│ For Each Record:             │
│ - Type Badge (Z=Green/T=Red) │
│ - Date                       │
│ - BE/DA Number               │
│ - Job Number                 │
│ - Quantity (±)               │
│ - Remaining Qty (Z only)     │
│ - UOM, Amount, Importer      │
└──────────────────────────────┘
         │
         ▼
       END
```

---

## 6. FIFO Allocation Algorithm (Core Logic)

```
START: Allocate T Record
        │
        ▼
┌────────────────────────────┐
│ Extract Match Criteria:    │
│ - Concat Description       │
│ - HSN Code                 │
│ - UOM                      │
└────────┬───────────────────┘
         │
         ▼
┌────────────────────────────┐
│ Query Available Z Lots     │
│ WHERE:                     │
│  - Match criteria          │
│  - Remaining Qty > 0       │
│ ORDER BY:                  │
│  - firstReceivedAt ASC     │
│  (FIFO)                    │
└────────┬───────────────────┘
         │
         ▼
┌────────────────────────────┐
│ Initialize:                │
│ - qtyNeeded = T.qty        │
│ - sequence = 1             │
└────────┬───────────────────┘
         │
         ▼
    ┌───────────────┐
    │ For Each Lot  │◄────┐
    │ (FIFO order)  │     │
    └───┬───────────┘     │
        │                 │
        ▼                 │
┌────────────────────┐    │
│ qtyNeeded > 0?     │    │
└────┬───────────────┘    │
     │                    │
     ▼ Yes                │
┌────────────────────┐    │
│ toAllocate =       │    │
│ MIN(qtyNeeded,     │    │
│     lot.remaining) │    │
└────┬───────────────┘    │
     │                    │
     ▼                    │
┌────────────────────┐    │
│ Create Allocation  │    │
│ Record             │    │
└────┬───────────────┘    │
     │                    │
     ▼                    │
┌────────────────────┐    │
│ Update Lot:        │    │
│ allocated += qty   │    │
│ remaining -= qty   │    │
└────┬───────────────┘    │
     │                    │
     ▼                    │
┌────────────────────┐    │
│ qtyNeeded -= qty   │    │
│ sequence++         │    │
└────┬───────────────┘    │
     │                    │
     └────────────────────┘
         │
         ▼ No (qtyNeeded <= 0)
┌────────────────────┐
│ Allocation         │
│ Complete           │
└────────────────────┘
         │
         ▼
       END
```

---

## Database Schema Flow

```
┌─────────────────┐
│ upload_records  │ (All uploaded Excel rows)
│                 │
│ - id (PK)       │
│ - fileType      │ (Z or T)
│ - concatDesc    │
│ - hsn, qty, uom │
│ - beNumber, etc │
└────────┬────────┘
         │
         │ fileType = Z
         ▼
┌─────────────────┐
│ inventory_lots  │ (Z records aggregated)
│                 │
│ - id (PK)       │
│ - uploadRecId   │ (FK)
│ - totalQty      │
│ - allocatedQty  │
│ - remainingQty  │
│ - reservedQty   │
└────────┬────────┘
         │
         │ Used for allocation
         ▼
┌─────────────────────┐
│ inventory_          │
│ allocations         │
│                     │
│ - id (PK)           │
│ - inwardLotId (FK)  │
│ - outwardRecId (FK) │
│ - daNumber          │
│ - daItemId (FK)     │
│ - allocationQty     │
│ - sequence          │
└─────────────────────┘

┌──────────────────┐
│ delivery_advices │
│                  │
│ - id (PK)        │
│ - daNumber       │
│ - status         │
│ - totalQty       │
└────────┬─────────┘
         │
         │ 1:N
         ▼
┌──────────────────────┐
│ delivery_advice_     │
│ items                │
│                      │
│ - id (PK)            │
│ - deliveryAdviceId   │
│ - productDescription │
│ - qty                │
│ - qtyAllocated       │
└──────────────────────┘

┌──────────────────┐
│ allocation_      │
│ history          │
│                  │
│ - id (PK)        │
│ - daNumber       │
│ - lotId (FK)     │
│ - allocatedQty   │
│ - lotBalBefore   │
│ - lotBalAfter    │
│ - sequence       │
│ - createdAt      │
└──────────────────┘
```

---

## Background Job Processing Flow

```
START: User Clicks "Rebuild Allocations"
        │
        ▼
┌────────────────────────┐
│ Create Job Record      │
│ - status: pending      │
│ - progress: 0          │
└────────┬───────────────┘
         │
         ▼
┌────────────────────────┐
│ Return jobId to Client │
│ (immediate response)   │
└────────┬───────────────┘
         │
         ├─── Server Side ───────┐
         │                       │
         ▼                       ▼
    ┌────────┐          ┌──────────────┐
    │ Client │          │ Background   │
    │ Polls  │          │ Worker       │
    │ Every  │          │ Process      │
    │ 2 sec  │          └───┬──────────┘
    └────────┘              │
         │                  ▼
         │         ┌────────────────────┐
         │         │ Delete All Allocs  │
         │         │ (Transaction)      │
         │         └────┬───────────────┘
         │              │
         │              ▼
         │         ┌────────────────────┐
         │         │ Fetch All T Recs   │
         │         │ (Batches of 500)   │
         │         └────┬───────────────┘
         │              │
         │              ▼
         │         ┌────────────────────┐
         │         │ For Each Batch:    │
         │         │ - Run FIFO Alloc   │
         │         │ - Update Progress  │
         │         └────┬───────────────┘
         │              │
         │              ▼
         │         ┌────────────────────┐
         │         │ Update Job Status  │
         │         │ - status: complete │
         │         │ - progress: 100    │
         │         └────┬───────────────┘
         │              │
         ▼              ▼
    ┌─────────────────────┐
    │ UI Shows Progress   │
    │ Bar & Status        │
    │                     │
    │ On Complete:        │
    │ - Show Toast        │
    │ - Refresh Data      │
    └─────────────────────┘
         │
         ▼
       END
```

---

## User Interface Navigation

```
┌──────────────────────────────────────────────────────┐
│                    App Sidebar                       │
│  ┌────────────────────────────────────────────────┐  │
│  │  📤 Upload Excel        (Import inventory)     │  │
│  │  📊 Inventory Status    (View stock levels)    │  │
│  │  📋 Pick List          (Create pick orders)    │  │
│  │  📦 Delivery Advice    (Upload DA files)       │  │
│  │  📜 Item-level History (Track movements)       │  │
│  └────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
         │
         ├── Route: / ──────────► Upload Page
         │
         ├── Route: /records ───► Inventory Status
         │
         ├── Route: /picklist ──► Pick List Creation
         │
         ├── Route: /upload-da ─► Delivery Advice
         │                         ├─ Tab: Create DA
         │                         └─ Tab: History
         │
         └── Route: /item-history ► Item History Search
```

---

## Key Features Summary

1. **Excel Upload & Parsing**: XLSX/XLS support with automatic field mapping
2. **FIFO Allocation**: First-in-first-out inventory management
3. **Real-time Tracking**: Live inventory balances with allocation history
4. **Batch Processing**: Handles large datasets (500 records/batch)
5. **Background Jobs**: Async rebuild with progress tracking
6. **Search & Filters**: Advanced filtering by description, BE, job number
7. **Delivery Advice**: DA upload with preview and approval workflow
8. **Item History**: Complete chronological movement tracking
9. **Pick Lists**: Generate picking orders with quantity validation

---

## Technology Stack

- **Frontend**: React + TypeScript + TanStack Query
- **UI**: Tailwind CSS + Shadcn/ui components
- **Backend**: Express.js + Node.js
- **Database**: PostgreSQL (Neon)
- **ORM**: Drizzle ORM
- **File Processing**: XLSX library
- **State Management**: React Query cache

---
