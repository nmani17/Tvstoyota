import { db } from "./db";
import {
  uploadRecords,
  inventoryLots,
  inventoryAllocations,
  type InventoryLot,
  type InventoryAllocation,
  type InsertInventoryLot,
  type InsertInventoryAllocation,
  type UploadRecord,
} from "@shared/schema";
import { eq, and, gte, sql, desc, asc, or, isNull } from "drizzle-orm";

const BATCH_SIZE = 500;

function parseBEDate(beDate: string | null): Date {
  if (!beDate) return new Date();

  const trimmed = beDate.trim();

  // 1️⃣ Excel serial number
  if (/^\d+$/.test(trimmed)) {
    const excelSerial = parseInt(trimmed, 10);
    const excelEpoch = new Date(1899, 11, 30);
    return new Date(excelEpoch.getTime() + excelSerial * 86400000);
  }

  // 2️⃣ dd.mm.yy OR dd.mm.yyyy
  const dotMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (dotMatch) {
    let [, dd, mm, yy] = dotMatch;
    if (yy.length === 2) yy = "20" + yy;
    return new Date(`${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`);
  }

  // 3️⃣ dd-mm-yyyy
  const dashMatch = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dashMatch) {
    const [, dd, mm, yyyy] = dashMatch;
    return new Date(`${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`);
  }

  // 4️⃣ dd/mm/yyyy
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, dd, mm, yyyy] = slashMatch;
    return new Date(`${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`);
  }

  // 5️⃣ ISO or JS-parsable fallback
  const date = new Date(trimmed);
  if (!isNaN(date.getTime())) return date;

  console.warn(`Invalid BE date: "${beDate}", using current date`);
  return new Date();
}



export class AllocationService {
  async createLotsForZRecords(
    zRecords: UploadRecord[],
    progressCallback?: (progress: number, message: string) => Promise<void>,
  ): Promise<InventoryLot[]> {
    const lots: InsertInventoryLot[] = zRecords.map((record) => {
      const totalQty = record.qty ? parseFloat(record.qty) : 0;
      const firstReceivedAt = parseBEDate(record.beDate);

      return {
        uploadRecordId: record.id,
        concatDescription: record.concatDescription || null,
        itemCode: record.itemCode || null,
        description: record.description || null,
        hsn: record.hsn || null,
        uom: record.uom || null,
        jobNumber: record.jobNumber || null,
        beNumber: record.beNumber || null,
        beDate: record.beDate || null,
        totalQty: totalQty.toString(),
        allocatedQty: "0",
        remainingQty: totalQty.toString(),
        firstReceivedAt,
        cusQty: record.cusQty ? parseFloat(record.cusQty).toString() : "0",
        item_sr_no:record.itemSrNo|| null,
        invoicesrno:  record.invoicesrno || null,
        invoiceno: record.invoiceno || null,
        invoiceamt: record.invoiceamt || null,
        Curenncy: record.Curenncy || null,
        cqty: record.cqty || null,
        cuqc:record.cuqc || null,
        sqty:record.sqty || null,
        suqc:record.suqc || null,
        allocbedate: record.allocbedate || null,
        allocbeno: record.allocbeno || null,
      };
    });

    if (lots.length === 0) return [];

    const allCreatedLots: InventoryLot[] = [];
    const totalBatches = Math.ceil(lots.length / BATCH_SIZE);

    for (let i = 0; i < lots.length; i += BATCH_SIZE) {
      const batch = lots.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

      console.log(`Inserting lot batch ${batchNumber}/${totalBatches} (${batch.length} lots)...`);
      const createdBatch = await db.insert(inventoryLots).values(batch).returning();
      allCreatedLots.push(...createdBatch);

      if (progressCallback) {
        const progress = 15 + Math.floor((batchNumber / totalBatches) * 35);
        await progressCallback(progress, `Created lot batch ${batchNumber}/${totalBatches}`);
      }
    }

    return allCreatedLots;
  }

  async allocateTRecordsToZLots(
  tRecords: UploadRecord[],
  progressCallback?: (progress: number, message: string) => Promise<void>,
): Promise<void> {
  const totalRecords = tRecords.length;
  const batchSize = BATCH_SIZE; // 500
  let processed = 0;

  for (let i = 0; i < totalRecords; i += batchSize) {
    const batch = tRecords.slice(i, i + batchSize);

   for (const record of batch) {
  await this.allocateSingleTRecord(record);
}

    processed += batch.length;

    if (progressCallback) {
      const progress = 55 + Math.floor((processed / totalRecords) * 40);
      await progressCallback(progress, `Allocated ${processed}/${totalRecords} T records`);
    }

    console.log(`Allocated batch ${i / batchSize + 1}/${Math.ceil(totalRecords / batchSize)}`);
  }
}

private async allocateSingleTRecord(tRecord: UploadRecord): Promise<void> {
  const quantityToAllocate = tRecord.qty ? parseFloat(tRecord.qty) : 0;
  if (quantityToAllocate <= 0) return;

  const itemCode = tRecord.itemCode?.trim().toUpperCase();
  if (!itemCode) return;

  let firstAllocatedLot: { beNumber: string | null; beDate: string | null } | null = null;

  // 🔒 TRANSACTION ONLY FOR LOT ALLOCATION
  await db.transaction(async (tx) => {
    const lots = await tx
      .select()
      .from(inventoryLots)
      .where(
        and(
          eq(inventoryLots.itemCode, itemCode),
          gte(inventoryLots.remainingQty, "0.001")
        )
      )
      .orderBy(
        asc(inventoryLots.firstReceivedAt), // ✅ BE DATE ONLY
        asc(inventoryLots.id)               // ✅ TIE BREAKER (CRITICAL)
      )
      .for("update skip locked");           // ✅ NO WAIT → NO DEADLOCK

    let remaining = quantityToAllocate;
    let allocationSequence = 1;

    for (const lot of lots) {
      if (remaining <= 0) break;

      const lotRemaining = parseFloat(lot.remainingQty);
      if (lotRemaining <= 0) continue;

      const allocQty = Math.min(remaining, lotRemaining);

      // 🧾 Insert allocation
      await tx.insert(inventoryAllocations).values({
        outwardRecordId: tRecord.id,
        inwardLotId: lot.id,
        allocationQty: allocQty.toString(),
        allocationSequence,
        beDate: tRecord.beDate,
        beNumber: tRecord.beNumber,
        allocbedate: lot.beDate,
        allocbeno: lot.beNumber,
        itemcode: lot.itemCode,
        description: lot.description,
        shipmentdate: tRecord.dateOfIssue,
      });

      // 📦 Update lot quantities
      await tx
        .update(inventoryLots)
        .set({
          allocatedQty: sql`${inventoryLots.allocatedQty}::numeric + ${allocQty}`,
          remainingQty: sql`${inventoryLots.remainingQty}::numeric - ${allocQty}`,
        })
        .where(eq(inventoryLots.id, lot.id));

      // ✅ Capture FIRST BE only
      if (!firstAllocatedLot) {
        firstAllocatedLot = {
          beNumber: lot.beNumber,
          beDate: lot.beDate,
        };
      }

      remaining -= allocQty;
      allocationSequence++;
    }
  });

  // 🔓 UPDATE T RECORD OUTSIDE TRANSACTION (VERY IMPORTANT)
  if (firstAllocatedLot?.beNumber) {
    await db
      .update(uploadRecords)
      .set({ allocbeno: firstAllocatedLot.beNumber })
      .where(eq(uploadRecords.id, tRecord.id));
  }

  if (firstAllocatedLot?.beDate) {
    await db
      .update(uploadRecords)
      .set({ allocbedate: firstAllocatedLot.beDate })
      .where(eq(uploadRecords.id, tRecord.id));
  }
}


  async rebuildAllAllocations(
    progressCallback?: (progress: number, message: string) => Promise<void>,
  ): Promise<{ lotsCreated: number; allocationsCreated: number; message: string }> {
    console.log("Starting allocation rebuild...");

    const updateProgress = async (progress: number, message: string) => {
      if (progressCallback) await progressCallback(progress, message);
    };

    try {
      await updateProgress(5, "Clearing existing allocations and lots...");
      await db.transaction(async (tx) => {
        await tx.delete(inventoryAllocations);
        await tx.delete(inventoryLots);
      });

      await updateProgress(10, "Fetching Z records...");
      const zRecords = await db
        .select({
          id: uploadRecords.id,
          itemCode: uploadRecords.itemCode,
          description: uploadRecords.description,
          hsn: uploadRecords.hsn,
          uom: uploadRecords.uom,
          jobNumber: uploadRecords.jobNumber,
          beNumber: uploadRecords.beNumber,
          beDate: uploadRecords.beDate,
          qty: uploadRecords.qty,
          cusQty: uploadRecords.cusQty,
        })
        .from(uploadRecords)
        .where(eq(uploadRecords.fileType, "Z"));

      await updateProgress(15, `Creating lots for ${zRecords.length} Z records...`);
      console.log(`Creating lots for ${zRecords.length} Z records...`);
      const lots = await this.createLotsForZRecords(zRecords, updateProgress);

      await updateProgress(50, "Fetching T records...");
      const tRecords = await db.select().from(uploadRecords).where(eq(uploadRecords.fileType, "T"));

      await updateProgress(55, `Allocating ${tRecords.length} T records...`);
      console.log(`Allocating ${tRecords.length} T records...`);
      await this.allocateTRecordsToZLots(tRecords, updateProgress);

      await updateProgress(95, "Finalizing...");
      const allocations = await db.select().from(inventoryAllocations);

      console.log(`Allocation rebuild complete. Created ${lots.length} lots and ${allocations.length} allocations`);
      await updateProgress(100, `Successfully created ${lots.length} inventory lots and ${allocations.length} allocations`);

      return { lotsCreated: lots.length, allocationsCreated: allocations.length, message: `Successfully created ${lots.length} inventory lots and ${allocations.length} allocations` };
    } catch (error) {
      console.error("Allocation rebuild failed:", error);
      throw error;
    }
  }
}

export const allocationService = new AllocationService();
