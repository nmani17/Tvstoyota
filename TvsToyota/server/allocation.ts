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

function extractItemCodeAndDescription(concatDescription: string | null): {
  itemCode: string | null;
  description: string | null;
} {
  if (!concatDescription) {
    return { itemCode: null, description: null };
  }

  const trimmed = concatDescription.trim();

  // Match leading digits (the item code)
  const match = trimmed.match(/^(\d+)\s*(.*)$/);

  if (match) {
    const itemCode = match[1];
    const description = match[2].trim();
    return {
      itemCode: itemCode || null,
      description: description || null,
    };
  }

  // If no leading digits found, put everything in description
  return { itemCode: null, description: trimmed };
}

function parseBEDate(beDate: string | null): Date {
  if (!beDate) return new Date();

  const trimmed = beDate.trim();

  if (/^\d+$/.test(trimmed)) {
    const excelSerial = parseInt(trimmed, 10);
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + excelSerial * 86400000);
    if (!isNaN(date.getTime())) {
      return date;
    }
  }

  const dateFormats = [
    () => new Date(trimmed),
    () => new Date(trimmed.split("/").reverse().join("-")),
    () => new Date(trimmed.split("-").reverse().join("-")),
    () => {
      const parts = trimmed.split("/");
      if (parts.length === 3) {
        return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
      }
      return new Date(NaN);
    },
  ];

  for (const formatter of dateFormats) {
    try {
      const date = formatter();
      if (!isNaN(date.getTime())) {
        return date;
      }
    } catch (e) {
      continue;
    }
  }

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
        cusQty: record.cusQty ? parseFloat(record.cusQty).toString() : "0", // ✅ Add this line
      };
    });

    if (lots.length === 0) return [];

    const allCreatedLots: InventoryLot[] = [];
    const totalBatches = Math.ceil(lots.length / BATCH_SIZE);

    for (let i = 0; i < lots.length; i += BATCH_SIZE) {
      const batch = lots.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

      console.log(
        `Inserting lot batch ${batchNumber}/${totalBatches} (${batch.length} lots)...`,
      );
      const createdBatch = await db
        .insert(inventoryLots)
        .values(batch)
        .returning();
      allCreatedLots.push(...createdBatch);

      if (progressCallback) {
        const progress = 15 + Math.floor((batchNumber / totalBatches) * 35);
        await progressCallback(
          progress,
          `Created lot batch ${batchNumber}/${totalBatches}`,
        );
      }
    }

    return allCreatedLots;
  }

  async allocateTRecordsToZLots(
    tRecords: UploadRecord[],
    progressCallback?: (progress: number, message: string) => Promise<void>,
  ): Promise<void> {
    const totalRecords = tRecords.length;
    let processed = 0;

    for (const tRecord of tRecords) {
      await this.allocateSingleTRecord(tRecord);
      processed++;

      if (processed % 100 === 0 || processed === totalRecords) {
        console.log(
          `Allocation progress: ${processed}/${totalRecords} T records processed`,
        );

        if (progressCallback) {
          const progress = 55 + Math.floor((processed / totalRecords) * 40);
          await progressCallback(
            progress,
            `Allocated ${processed}/${totalRecords} T records`,
          );
        }
      }
    }
  }

  private async allocateSingleTRecord(tRecord: UploadRecord): Promise<void> {
    const quantityToAllocate = tRecord.qty ? parseFloat(tRecord.qty) : 0;

    if (quantityToAllocate <= 0) {
      console.log(`Skipping T record ${tRecord.id} - no quantity to allocate`);
      return;
    }

    const concatDesc = tRecord.concatDescription || null;
    const hsn = tRecord.hsn || null;
    const uom = tRecord.uom || null;

    try {
      await db.transaction(async (tx) => {
        const matchConditions = [];

        if (concatDesc) {
          matchConditions.push(eq(inventoryLots.concatDescription, concatDesc));
        } else {
          matchConditions.push(
            or(
              eq(inventoryLots.concatDescription, ""),
              isNull(inventoryLots.concatDescription),
            ),
          );
        }

        if (hsn) {
          matchConditions.push(eq(inventoryLots.hsn, hsn));
        } else {
          matchConditions.push(
            or(eq(inventoryLots.hsn, ""), isNull(inventoryLots.hsn)),
          );
        }

        if (uom) {
          matchConditions.push(eq(inventoryLots.uom, uom));
        } else {
          matchConditions.push(
            or(eq(inventoryLots.uom, ""), isNull(inventoryLots.uom)),
          );
        }

        matchConditions.push(gte(inventoryLots.remainingQty, "0.001"));

        const matchingLots = await tx
          .select()
          .from(inventoryLots)
          .where(and(...matchConditions))
          .orderBy(
            asc(inventoryLots.firstReceivedAt),
            asc(inventoryLots.createdAt),
          )
          .for("update");

        if (matchingLots.length === 0) {
          console.log(
            `No matching lots found for T record ${tRecord.id} (desc: ${concatDesc}, hsn: ${hsn}, uom: ${uom})`,
          );
          return;
        }

        let remainingToAllocate = quantityToAllocate;
        let allocationSequence = 1;

        for (const lot of matchingLots) {
          if (remainingToAllocate <= 0) break;

          const lotRemaining = parseFloat(lot.remainingQty);
          const allocationQty = Math.min(remainingToAllocate, lotRemaining);

          const allocation: InsertInventoryAllocation = {
            outwardRecordId: tRecord.id,
            inwardLotId: lot.id,
            allocationQty: allocationQty.toString(),
            allocationSequence,
          };

          await tx.insert(inventoryAllocations).values(allocation);

          const updateResult = await tx
            .update(inventoryLots)
            .set({
              allocatedQty: sql`${inventoryLots.allocatedQty}::numeric + ${allocationQty}`,
              remainingQty: sql`${inventoryLots.remainingQty}::numeric - ${allocationQty}`,
            })
            .where(
              and(
                eq(inventoryLots.id, lot.id),
                gte(inventoryLots.remainingQty, allocationQty.toString()),
              ),
            )
            .returning();

          if (updateResult.length === 0) {
            throw new Error(
              `Failed to allocate ${allocationQty} from lot ${lot.id}: insufficient remaining quantity`,
            );
          }

          remainingToAllocate -= allocationQty;
          allocationSequence++;

          console.log(
            `Allocated ${allocationQty} from lot ${lot.id} to T record ${tRecord.id}. Lot remaining: ${lotRemaining - allocationQty}`,
          );
        }

        if (remainingToAllocate > 0.001) {
          console.warn(
            `T record ${tRecord.id} has unallocated quantity: ${remainingToAllocate} (needed ${quantityToAllocate})`,
          );
        }
      });
    } catch (error) {
      console.error(`Failed to allocate T record ${tRecord.id}:`, error);
      throw error;
    }
  }

  async rebuildAllAllocations(
    progressCallback?: (progress: number, message: string) => Promise<void>,
  ): Promise<{
    lotsCreated: number;
    allocationsCreated: number;
    message: string;
  }> {
    console.log("Starting allocation rebuild...");

    const updateProgress = async (progress: number, message: string) => {
      if (progressCallback) {
        await progressCallback(progress, message);
      }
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
          concatDescription: uploadRecords.concatDescription,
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

      await updateProgress(
        15,
        `Creating lots for ${zRecords.length} Z records...`,
      );
      console.log(`Creating lots for ${zRecords.length} Z records...`);

      const lots = await this.createLotsForZRecords(zRecords, updateProgress);

      await updateProgress(50, "Fetching T records...");

      const tRecords = await db
        .select()
        .from(uploadRecords)
        .where(eq(uploadRecords.fileType, "T"));

      await updateProgress(55, `Allocating ${tRecords.length} T records...`);
      console.log(`Allocating ${tRecords.length} T records...`);

      await this.allocateTRecordsToZLots(tRecords, updateProgress);

      await updateProgress(95, "Finalizing...");

      const allocations = await db.select().from(inventoryAllocations);

      console.log(
        `Allocation rebuild complete. Created ${lots.length} lots and ${allocations.length} allocations`,
      );

      await updateProgress(
        100,
        `Successfully created ${lots.length} inventory lots and ${allocations.length} allocations`,
      );

      return {
        lotsCreated: lots.length,
        allocationsCreated: allocations.length,
        message: `Successfully created ${lots.length} inventory lots and ${allocations.length} allocations`,
      };
    } catch (error) {
      console.error("Allocation rebuild failed:", error);
      throw error;
    }
  }
}

export const allocationService = new AllocationService();
