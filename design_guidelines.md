# Design Guidelines: Excel Upload Dashboard

## Design Approach
**Selected Approach:** Modern Dashboard System (inspired by Linear, Notion, Ant Design)
- Clean, functional interface prioritizing data clarity and workflow efficiency
- Professional enterprise aesthetic with modern refinement
- Focus on reducing cognitive load during data entry tasks

## Typography System

**Font Family:**
- Primary: 'Inter' (Google Fonts) for UI elements, labels, buttons
- Monospace: 'JetBrains Mono' for data values, file names, technical text

**Type Scale:**
- Page Titles: text-2xl font-semibold (24px)
- Section Headers: text-lg font-medium (18px)
- Body Text: text-base font-normal (16px)
- Labels: text-sm font-medium (14px)
- Helper Text: text-xs (12px)
- Button Text: text-sm font-medium (14px)

## Layout System

**Spacing Primitives:**
Use Tailwind units of **2, 4, 6, and 8** consistently:
- Micro spacing (within components): p-2, gap-2
- Standard spacing (between elements): p-4, gap-4, m-4
- Section spacing: p-6, gap-6
- Major divisions: p-8, gap-8

**Grid Structure:**
- Two-column layout: Sidebar (280px fixed) + Main content area (flex-1)
- Main content container: max-w-5xl mx-auto with px-8 py-6
- Sidebar: w-70 (280px) fixed, full-height

## Component Library

### Navigation (Sidebar)
- Fixed left sidebar with logo at top (h-16)
- Menu items with icons and labels
- Active state: subtle background treatment
- Items: text-sm with icon-text spacing of gap-3
- Padding per item: px-4 py-2
- Menu section spacing: gap-2 between items

### Upload Interface
**Layout:**
- Centered card container: max-w-2xl mx-auto
- Card padding: p-8
- Border treatment: rounded-lg with subtle border

**Upload Zone:**
- Dashed border area for drag-and-drop
- Height: h-48 (192px)
- Center-aligned icon and text
- Icon size: w-12 h-12
- Text hierarchy: Upload prompt (text-base), file format info (text-sm)
- Spacing: gap-4 between icon and text

**Type Selection (Z/T):**
- Radio button group positioned above upload zone
- Horizontal layout with gap-6 between options
- Each option: flex items with gap-2 (radio + label)
- Label: text-sm font-medium
- Required field indicator
- Section spacing: mb-6 from upload zone

**File Upload Button:**
- Primary button: px-6 py-3
- Full-width button below upload zone
- Button spacing: mt-6

### Success State
- Toast notification: top-right positioning
- Icon + message layout with gap-3
- Padding: p-4
- Auto-dismiss after 5 seconds
- Message: text-sm

### Form Elements
**Input Fields (for future use):**
- Height: h-10
- Padding: px-3 py-2
- Border: rounded-md
- Label spacing: mb-2 from input

**Buttons:**
- Primary: px-6 py-2.5, rounded-md
- Secondary: px-4 py-2, rounded-md
- Icon buttons: p-2, rounded-md

### Data Display (future)
**Table Structure:**
- Header row: font-medium, text-sm
- Data rows: text-sm
- Cell padding: px-4 py-3
- Alternating row treatment for readability
- Sticky header for scrolling

## Page Layout Structure

### Upload Page
1. **Page Header** (mb-8)
   - Title: "Upload Excel File"
   - Subtitle/description: text-sm explaining the upload process
   
2. **Main Card** (centered, max-w-2xl)
   - Type Selection section (mb-6)
     - Label: "File Type" with required indicator
     - Radio options in horizontal layout
   
   - Upload Zone (h-48)
     - Dashed border container
     - Icon and instruction text centered
     - Supported formats text below
   
   - Action Button (mt-6)
     - Full-width primary button
     - "Upload and Store Data" text

3. **Helper Text** (mt-4, text-center)
   - File requirements and guidelines
   - Maximum file size information

## Interaction Patterns

**Upload Flow:**
1. User selects Z or T type (required)
2. Clicks upload zone or button to select file
3. File name displays in upload zone after selection
4. "Upload and Store Data" button activates
5. Loading state during processing
6. Success toast appears top-right
7. Upload zone resets for next file

**States:**
- Default: Clean, inviting upload zone
- Hover: Subtle border emphasis on upload zone
- Selected file: File name and size displayed with remove option
- Loading: Progress indicator replaces upload content
- Success: Toast notification + reset to default
- Error: Inline error message with retry option

## Visual Hierarchy

**Emphasis Levels:**
1. Primary action (Upload button): Highest visual weight
2. Type selection: Secondary emphasis, clear but not dominant
3. Upload zone: Inviting but neutral
4. Helper text: Subtle, supportive information

**Spatial Organization:**
- Generous whitespace around upload card (py-12 in viewport)
- Clear visual separation between type selection and upload zone
- Balanced padding within card (p-8)
- Consistent gaps throughout (gap-4 to gap-6)

## Responsive Behavior

**Desktop (default):**
- Sidebar visible (280px)
- Upload card centered with max-width constraint
- Two-column radio layout for type selection

**Tablet (md):**
- Sidebar collapses to icon-only or hamburger menu
- Upload card maintains centering
- Radio buttons remain horizontal if space permits

**Mobile (sm):**
- Full-width layout
- Radio buttons stack vertically
- Upload zone height reduces to h-40
- Card padding reduces to p-4

## Accessibility

- Clear focus indicators on all interactive elements
- Keyboard navigation support throughout
- ARIA labels for upload zone and file input
- Error messages associated with form controls
- Color-independent state indicators
- Sufficient contrast ratios for all text