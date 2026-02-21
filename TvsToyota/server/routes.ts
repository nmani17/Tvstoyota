import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { allocationService } from "./allocation";
import { jobService } from "./jobs";
import multer from "multer";
import * as XLSX from "xlsx";
import type { InsertUploadRecord } from "@shared/schema";
import { db } from "./db";
import {
  uploadRecords,
  inventoryLots,
  pickLists,
  pickListItems,
  deliveryAdvices,
  deliveryAdviceItems,
  inventoryAllocations,
  allocationHistory,
} from "@shared/schema";
import { eq, and, sql, desc, gt, asc } from "drizzle-orm";

const upload = multer({ storage: multer.memoryStorage() });

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/records", async (_req, res) => {
    try {
      const records = await storage.getAllUploadRecords();
      res.json(records);
    } catch (error: any) {
      console.error("Fetch records error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch records" });
    }
  });

  app.get("/api/records/search", async (req, res) => {
    try {
      const term = (req.query.term as string)?.trim() || "";

      // Return empty if too short
      if (term.length < 2) {
        return res.json([]);
      }

      // Fetch distinct descriptions matching the search term
      const results = await db
        .selectDistinctOn([uploadRecords.concatDescription])
        .from(uploadRecords)
        .where(
          sql`${uploadRecords.concatDescription} ILIKE ${"%" + term + "%"}`,
        )
        .orderBy(uploadRecords.concatDescription)
        .limit(50);

      res.json(results);
    } catch (error: any) {
      console.error("Search records error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to search records" });
    }
  });

  app.get("/api/records/by-description/:description", async (req, res) => {
    try {
      const description = decodeURIComponent(req.params.description);

      const records = await db
        .select()
        .from(uploadRecords)
        .where(eq(uploadRecords.concatDescription, description))
        .orderBy(desc(uploadRecords.createdAt));

      res.json(records);
    } catch (error: any) {
      console.error("Fetch records by description error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch records" });
    }
  });
  app.post("/api/upload", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const fileType = req.body.fileType;
      if (!fileType || (fileType !== "Z" && fileType !== "T")) {
        return res
          .status(400)
          .json({ message: "Invalid file type. Must be Z or T" });
      }

      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet);

      const records: InsertUploadRecord[] = data.map((row: any) => ({
        fileType,

        // ✅ FIX: map partcode & description correctly
        itemCode: row["Part Code"] ? String(row["Part Code"]).trim() : null,
        description: row["Description"] || null,
        concatDescription: row["Concat Description"] || null,

        // 🔢 ITEM / JOB
        jobNumber: row["Job Number"] || null,
        itemSrNo: row["Item Sr.No"] ? String(row["Item Sr.No"]) : null,
        warehouseItemSrNo: row["Warehouse Item Sr.No"]
          ? String(row["Warehouse Item Sr.No"])
          : null,

        // 📦 BE DETAILS
        beType: row["BE Type"] || null,
        beNumber: row["BE Number"] ? String(row["BE Number"]) : null,
        beDate: row["BE Date"] || null,

        // 🚚 LOGISTICS
        modeOfTransport: row["Mode Of Transport"] || null,
        noOfInvoices: row["No Of Invoices"]
          ? String(row["No Of Invoices"])
          : null,

        // 📏 QUANTITY / VALUE
        qty: row["Qty"] ? String(row["Qty"]) : null,
        uom: row["UOM"] || null,
        cusQty: row["Cus Qty"] ? String(row["Cus Qty"]) : null,
        amount: row["Amount"] ? String(row["Amount"]) : null,
        unitPrice: row["Unit Price"] ? String(row["Unit Price"]) : null,

        // 🧾 TAX / ASSESSABLE VALUES
        hsn: row["HSN"] ? String(row["HSN"]) : null,
        totalAssessableValue: row["Total Assessable Value"]
          ? String(row["Total Assessable Value"])
          : null,
        lineItemAssessableValue: row["Line Item Assessable Value"]
          ? String(row["Line Item Assessable Value"])
          : null,
        igstAssessableValue: row["IGST Assessable Value"]
          ? String(row["IGST Assessable Value"])
          : null,

        // 💰 BCD
        bcdStandardRate: row["BCD Standard Rate"]
          ? String(row["BCD Standard Rate"])
          : null,
        bcdStandardAmount: row["BCD Standard Amount"]
          ? String(row["BCD Standard Amount"])
          : null,
        bcdStandardFinalValue: row["BCD Standard Final Value"]
          ? String(row["BCD Standard Final Value"])
          : null,

        bcdNotificationRate: row["BCD Notification Rate"]
          ? String(row["BCD Notification Rate"])
          : null,
        bcdNotificationAmount: row["BCD Notification Amount"]
          ? String(row["BCD Notification Amount"])
          : null,
        bcdNotificationFinalValue: row["BCD Notification Final Value"]
          ? String(row["BCD Notification Final Value"])
          : null,

        // 🏢 PARTIES
        importerName: row["Importer Name"] || null,
        invSupplierName: row["Inv Supplier Name"] || null,
        jobSupplierName: row["Job Supplier Name"] || null,

        // 📝 EXTRA
        genericDescription: row["Generic Description"] || null,
      }));

      const createdRecords = await storage.createUploadRecords(records);

      if (fileType === "Z") {
        await allocationService.createLotsForZRecords(createdRecords);
        console.log(
          `Created inventory lots for ${createdRecords.length} Z records`,
        );
      } else if (fileType === "T") {
        await allocationService.allocateTRecordsToZLots(createdRecords);
        console.log(
          `Allocated ${createdRecords.length} T records to inventory lots`,
        );
      }

      res.json({
        success: true,
        recordsCreated: createdRecords.length,
        message: `Successfully uploaded ${createdRecords.length} records`,
      });
    } catch (error: any) {
      console.error("Upload error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to upload file" });
    }
  });

  app.post("/api/allocations/rebuild", async (_req, res) => {
    try {
      console.log("Starting background allocation rebuild...");

      const jobId = await jobService.startRebuildJob();

      res.json({ jobId, message: "Rebuild job started" });
    } catch (error: any) {
      console.error("Allocation rebuild error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to start rebuild job" });
    }
  });

  app.get("/api/jobs/:jobId", async (req, res) => {
    try {
      const job = await jobService.getJobStatus(req.params.jobId);
      if (!job) {
        return res.status(404).json({ message: "Job not found" });
      }
      res.json(job);
    } catch (error: any) {
      console.error("Fetch job error:", error);
      res.status(500).json({ message: error.message || "Failed to fetch job" });
    }
  });

  app.get("/api/lots", async (req, res) => {
    try {
      const { concatDesc, beNumber, jobNumber, hsn } = req.query;

      let query = db.select().from(inventoryLots);

      const conditions = [];
      if (concatDesc)
        conditions.push(
          eq(inventoryLots.concatDescription, concatDesc as string),
        );
      if (beNumber)
        conditions.push(eq(inventoryLots.beNumber, beNumber as string));
      if (jobNumber)
        conditions.push(eq(inventoryLots.jobNumber, jobNumber as string));
      if (hsn) conditions.push(eq(inventoryLots.hsn, hsn as string));

      const lots =
        conditions.length > 0
          ? await query.where(and(...conditions))
          : await query;

      res.json(lots);
    } catch (error: any) {
      console.error("Fetch lots error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch lots" });
    }
  });

  app.get("/api/status/concat-desc/:value", async (req, res) => {
    try {
      const concatDesc = req.params.value;

      const lots = await db
        .select()
        .from(inventoryLots)
        .where(eq(inventoryLots.concatDescription, concatDesc));

      const totalInward = lots.reduce(
        (sum, lot) => sum + parseFloat(lot.totalQty),
        0,
      );
      const totalAllocated = lots.reduce(
        (sum, lot) => sum + parseFloat(lot.allocatedQty),
        0,
      );
      const totalRemaining = lots.reduce(
        (sum, lot) => sum + parseFloat(lot.remainingQty),
        0,
      );

      res.json({
        concatDescription: concatDesc,
        totalInward,
        totalAllocated,
        totalRemaining,
        lots: lots.length,
        status: totalRemaining > 0 ? "Available" : "Fully Allocated",
      });
    } catch (error: any) {
      console.error("Fetch status error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch status" });
    }
  });

  app.get("/api/allocations/outward/:id", async (req, res) => {
    try {
      const outwardId = req.params.id;

      const allocations = await db
        .select()
        .from(inventoryAllocations)
        .where(eq(inventoryAllocations.outwardRecordId, outwardId));

      const details = await Promise.all(
        allocations.map(async (alloc) => {
          const lot = await db
            .select()
            .from(inventoryLots)
            .where(eq(inventoryLots.id, alloc.inwardLotId))
            .limit(1);

          return {
            ...alloc,
            lot: lot[0],
          };
        }),
      );

      res.json(details);
    } catch (error: any) {
      console.error("Fetch allocations error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch allocations" });
    }
  });

  app.post("/api/picklists", async (req, res) => {
    try {
      const { items, notes } = req.body;

      if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "Items array is required" });
      }

      const result = await db.transaction(async (tx) => {
        const lastPickList = await tx
          .select()
          .from(pickLists)
          .orderBy(desc(pickLists.createdAt))
          .limit(1);

        const nextNumber =
          lastPickList.length > 0
            ? parseInt(lastPickList[0].pickListNumber.replace("PL", "")) + 1
            : 1;
        const pickListNumber = `PL${String(nextNumber).padStart(6, "0")}`;

        const [pickList] = await tx
          .insert(pickLists)
          .values({
            pickListNumber,
            status: "draft",
            notes: notes || null,
          })
          .returning();

        for (const item of items) {
          const { inventoryLotId, qtyToPick } = item;

          const [lot] = await tx
            .select()
            .from(inventoryLots)
            .where(eq(inventoryLots.id, inventoryLotId))
            .for("update");

          if (!lot) {
            throw new Error(`Inventory lot ${inventoryLotId} not found`);
          }

          const availableQty =
            parseFloat(lot.remainingQty) - parseFloat(lot.reservedQty);

          if (availableQty < qtyToPick) {
            throw new Error(
              `Insufficient available quantity for lot ${inventoryLotId}. Available: ${availableQty}, Requested: ${qtyToPick}`,
            );
          }

          await tx.insert(pickListItems).values({
            pickListId: pickList.id,
            concatDescription: lot.concatDescription || "",
            beNumber: lot.beNumber,
            beDate: lot.beDate,
            jobNumber: lot.jobNumber,
            qtyToPick: qtyToPick.toString(),
            uom: lot.uom,
            inventoryLotId: lot.id,
          });

          await tx
            .update(inventoryLots)
            .set({
              reservedQty: sql`${inventoryLots.reservedQty}::numeric + ${qtyToPick}`,
            })
            .where(eq(inventoryLots.id, lot.id));
        }

        return pickList;
      });

      res.json({
        success: true,
        pickList: result,
        message: `Pick list ${result.pickListNumber} created successfully`,
      });
    } catch (error: any) {
      console.error("Create pick list error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to create pick list" });
    }
  });

  app.get("/api/picklists", async (_req, res) => {
    try {
      const lists = await db
        .select()
        .from(pickLists)
        .orderBy(desc(pickLists.createdAt));
      res.json(lists);
    } catch (error: any) {
      console.error("Fetch pick lists error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch pick lists" });
    }
  });

  app.get("/api/picklists/:id", async (req, res) => {
    try {
      const [pickList] = await db
        .select()
        .from(pickLists)
        .where(eq(pickLists.id, req.params.id));

      if (!pickList) {
        return res.status(404).json({ message: "Pick list not found" });
      }

      const items = await db
        .select()
        .from(pickListItems)
        .where(eq(pickListItems.pickListId, pickList.id));

      res.json({ ...pickList, items });
    } catch (error: any) {
      console.error("Fetch pick list error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch pick list" });
    }
  });

  // Get all delivery advices
  app.get("/api/delivery-advices", async (req, res) => {
    try {
      const das = await db
        .select({
          id: deliveryAdvices.id,
          daNumber: deliveryAdvices.daNumber,
          daDate: deliveryAdvices.daDate,
          status: deliveryAdvices.status,
          totalQty: deliveryAdvices.totalQty,
          outwardBeNumber: deliveryAdvices.outwardBeNumber,
          outwardBeDate: deliveryAdvices.outwardBeDate,
          itemCount: sql<number>`(
            SELECT COUNT(*)
            FROM ${deliveryAdviceItems}
            WHERE ${deliveryAdviceItems.deliveryAdviceId} = ${deliveryAdvices.id}
          )`,
        })
        .from(deliveryAdvices)
        .orderBy(desc(deliveryAdvices.createdAt));

      res.json(das);
    } catch (error: any) {
      console.error("Error fetching delivery advices:", error);
      res.status(500).send(error.message);
    }
  });

  app.post("/api/delivery-advices", async (req, res) => {
    try {
      const {
        daNumber,
        daDate,
        shipperDetails,
        consigneeDetails,
        items,
        totalQty,
      } = req.body;

      if (!daNumber || !items || !Array.isArray(items) || items.length === 0) {
        return res
          .status(400)
          .json({ message: "DA Number and items are required" });
      }

      const result = await db.transaction(async (tx) => {
        const [da] = await tx
          .insert(deliveryAdvices)
          .values({
            daNumber,
            daDate: daDate || null,
            shipperDetails: shipperDetails || null,
            consigneeDetails: consigneeDetails || null,
            status: "pending_approval",
            totalQty: totalQty?.toString() || "0",
          })
          .returning();

        const daItems = [];
        for (const item of items) {
          const [daItem] = await tx
            .insert(deliveryAdviceItems)
            .values({
              deliveryAdviceId: da.id,
              slNo: item.slNo || null,
              partNo: item.partNo || null,
              productDescription: item.productDescription,
              qty: item.qty.toString(),
              qtyInUnit: item.qtyInUnit || null,
              unitPriceInr: item.unitPriceInr?.toString() || null,
              valueInr: item.valueInr?.toString() || null,
              qtyAllocated: "0",
            })
            .returning();
          daItems.push(daItem);
        }

        return { da, daItems };
      });

      res.json({
        success: true,
        message: `DA ${daNumber} uploaded. Please review allocation preview.`,
        daId: result.da.id,
      });
    } catch (error: any) {
      console.error("Upload DA error:", error);
      res.status(500).json({ message: error.message || "Failed to upload DA" });
    }
  });

  app.get("/api/delivery-advices/:id/preview", async (req, res) => {
    try {
      const daId = req.params.id;

      const [da] = await db
        .select()
        .from(deliveryAdvices)
        .where(eq(deliveryAdvices.id, daId));

      if (!da) {
        return res.status(404).json({ message: "DA not found" });
      }

      const items = await db
        .select()
        .from(deliveryAdviceItems)
        .where(eq(deliveryAdviceItems.deliveryAdviceId, daId));

      const preview = [];
      for (const item of items) {
        const qtyNeeded = parseFloat(item.qty);
        let remaining = qtyNeeded;

        let matchingLots = [];

        // Only search if partNo exists and is not empty
        if (item.partNo && item.partNo.trim() !== "") {
          matchingLots = await db
            .select()
            .from(inventoryLots)
            .where(
              and(
                eq(inventoryLots.itemCode, item.partNo.trim()),
                gt(inventoryLots.remainingQty, "0"),
              ),
            )
            .orderBy(asc(inventoryLots.firstReceivedAt));
        }

        const allocations = [];
        let sequence = 1;

        for (const lot of matchingLots) {
          if (remaining <= 0.001) break;

          const available = parseFloat(lot.remainingQty);
          if (available <= 0.001) continue;

          const toAllocate = Math.min(remaining, available);

          allocations.push({
            lotId: lot.id,
            beNumber: lot.beNumber,
            beDate: lot.beDate,
            jobNumber: lot.jobNumber,
            itemCode: lot.itemCode,
            description: lot.description,
            allocatedQty: toAllocate,
            cusQty: lot.cusQty,
            lotBalanceBefore: available,
            lotBalanceAfter: available - toAllocate,
            sequence,
          });

          remaining -= toAllocate;
          sequence++;
        }

        preview.push({
          itemId: item.id,
          slNo: item.slNo,
          partNo: item.partNo,
          productDescription: item.productDescription,
          qtyRequired: qtyNeeded,
          qtyAvailable: qtyNeeded - remaining,
          qtyShortage: remaining > 0.001 ? remaining : 0,
          isFullyAvailable: remaining <= 0.001,
          allocations,
        });
      }

      res.json({
        da,
        items: preview,
      });
    } catch (error: any) {
      console.error("Preview DA error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to preview DA" });
    }
  });

  app.post("/api/delivery-advices/:id/approve", async (req, res) => {
    try {
      const daId = req.params.id;
      const { approvedBy } = req.body;

      const result = await db.transaction(async (tx) => {
        // Fetch the DA
        const [da] = await tx
          .select()
          .from(deliveryAdvices)
          .where(eq(deliveryAdvices.id, daId));

        if (!da) {
          throw new Error("DA not found");
        }

        // Ensure DA is pending approval
        if (da.status !== "pending_approval") {
          throw new Error("DA is not in pending approval status");
        }

        // Fetch items for allocation
        const items = await tx
          .select()
          .from(deliveryAdviceItems)
          .where(eq(deliveryAdviceItems.deliveryAdviceId, daId));

        let totalAllocated = 0;

        for (const item of items) {
          const qtyNeeded = parseFloat(item.qty);
          let remaining = qtyNeeded;

          const matchingLots = await tx
            .select()
            .from(inventoryLots)
            .where(
              and(
                eq(inventoryLots.itemCode, item.partNo || ""),
                gt(inventoryLots.remainingQty, "0"),
              ),
            )
            .orderBy(asc(inventoryLots.firstReceivedAt))
            .for("update");

          let sequence = 1;

          for (const lot of matchingLots) {
            if (remaining <= 0.001) break;

            const available = parseFloat(lot.remainingQty);
            if (available <= 0.001) continue;

            const toAllocate = Math.min(remaining, available);
            const balanceBefore = available;
            const balanceAfter = available - toAllocate;

            // Insert allocation record
            await tx.insert(inventoryAllocations).values({
              inwardLotId: lot.id,
              allocationQty: toAllocate.toString(),
              allocationSequence: sequence,
              daNumber: da.daNumber,
              daItemId: item.id,
            });

            // Insert history record
            await tx.insert(allocationHistory).values({
              daNumber: da.daNumber,
              daItemId: item.id,
              productDescription: item.productDescription,
              lotId: lot.id,
              beNumber: lot.beNumber,
              itemCode: lot.itemCode,
              beDate: lot.beDate,
              jobNumber: lot.jobNumber,
              cusQty: lot.cusQty ?? "0",
              allocatedQty: toAllocate.toString(),
              lotBalanceBefore: balanceBefore.toString(),
              lotBalanceAfter: balanceAfter.toString(),
              allocationSequence: sequence,
            });

            // Update inventory lots and DA item
            await tx
              .update(inventoryLots)
              .set({
                allocatedQty: sql`${inventoryLots.allocatedQty}::numeric + ${toAllocate}`,
                remainingQty: sql`${inventoryLots.remainingQty}::numeric - ${toAllocate}`,
              })
              .where(eq(inventoryLots.id, lot.id));

            await tx
              .update(deliveryAdviceItems)
              .set({
                qtyAllocated: sql`${deliveryAdviceItems.qtyAllocated}::numeric + ${toAllocate}`,
              })
              .where(eq(deliveryAdviceItems.id, item.id));

            remaining -= toAllocate;
            totalAllocated += toAllocate;
            sequence++;
          }
        }

        // Mark DA as allocated (no partial status)
        await tx
          .update(deliveryAdvices)
          .set({
            status: "allocated",
            approvedBy: approvedBy || null,
            approvedAt: new Date(),
          })
          .where(eq(deliveryAdvices.id, daId));

        return { totalAllocated };
      });

      res.json({
        success: true,
        message: "DA approved and allocated successfully",
        ...result,
      });
    } catch (error: any) {
      console.error("Approve DA error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to approve DA" });
    }
  });

  app.get("/api/delivery-advices/:id/history", async (req, res) => {
    try {
      const daId = req.params.id;

      const [da] = await db
        .select()
        .from(deliveryAdvices)
        .where(eq(deliveryAdvices.id, daId));

      if (!da) {
        return res.status(404).json({ message: "DA not found" });
      }

      const historyRecords = await db
        .select({
          id: allocationHistory.id,
          daNumber: allocationHistory.daNumber,
          daItemId: allocationHistory.daItemId,
          productDescription: allocationHistory.productDescription,
          itemCode: allocationHistory.itemCode, // explicitly selected
          lotId: allocationHistory.lotId,
          beNumber: allocationHistory.beNumber,
          beDate: allocationHistory.beDate,
          jobNumber: allocationHistory.jobNumber,
          allocatedQty: allocationHistory.allocatedQty,
          lotBalanceBefore: allocationHistory.lotBalanceBefore,
          lotBalanceAfter: allocationHistory.lotBalanceAfter,
          allocationSequence: allocationHistory.allocationSequence,
          createdAt: allocationHistory.createdAt,
          cusQty: allocationHistory.cusQty,
        })
        .from(allocationHistory)
        .where(eq(allocationHistory.daNumber, da.daNumber))
        .orderBy(
          asc(allocationHistory.productDescription),
          asc(allocationHistory.allocationSequence),
        );

      console.log("History Records:", historyRecords); // debug

      res.json({ da, history: historyRecords });
    } catch (error: any) {
      console.error("Fetch DA history error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch DA history" });
    }
  });

  app.post("/api/delivery-advices/:id/update-be", async (req, res) => {
    try {
      const daId = req.params.id;
      const { outwardBeNumber, outwardBeDate } = req.body;

      if (!outwardBeNumber || !outwardBeDate) {
        return res
          .status(400)
          .json({ message: "Outward BE Number and Date are required" });
      }

      const result = await db.transaction(async (tx) => {
        const [da] = await tx
          .select()
          .from(deliveryAdvices)
          .where(eq(deliveryAdvices.id, daId));

        if (!da) {
          throw new Error("DA not found");
        }

        // Update all T-type upload records for this DA
        await tx
          .update(uploadRecords)
          .set({
            beNumber: outwardBeNumber,
            beDate: outwardBeDate,
          })
          .where(
            and(
              eq(uploadRecords.fileType, "T"),
              eq(uploadRecords.beNumber, da.daNumber),
            ),
          );

        // Update DA with outward BE details
        await tx
          .update(deliveryAdvices)
          .set({
            outwardBeNumber: outwardBeNumber,
            outwardBeDate: outwardBeDate,
          })
          .where(eq(deliveryAdvices.id, daId));

        return { da };
      });

      res.json({
        success: true,
        message: "Outward BE Number and Date updated successfully",
      });
    } catch (error: any) {
      console.error("Update BE error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to update BE details" });
    }
  });

  app.get("/api/picklists", async (_req, res) => {
    try {
      const lists = await db
        .select()
        .from(pickLists)
        .orderBy(desc(pickLists.createdAt));
      res.json(lists);
    } catch (error: any) {
      console.error("Fetch pick lists error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch pick lists" });
    }
  });

  app.get("/api/item-history/:description", async (req, res) => {
    try {
      const description = decodeURIComponent(req.params.description);

      // Fetch all records (Z and T) for this description in chronological order
      const records = await db
        .select()
        .from(uploadRecords)
        .where(eq(uploadRecords.concatDescription, description))
        .orderBy(asc(uploadRecords.createdAt));

      // Fetch inventory lots for Z-type records to get remaining quantities
      const lots = await db
        .select()
        .from(inventoryLots)
        .where(eq(inventoryLots.concatDescription, description));

      // Create a map of upload record ID to remaining quantity
      const lotsByRecordId = new Map();
      lots.forEach((lot) => {
        lotsByRecordId.set(lot.uploadRecordId, lot.remainingQty);
      });

      // Calculate summary statistics
      let totalZFiles = 0;
      let totalTFiles = 0;
      let totalInwardQty = 0;
      let totalOutwardQty = 0;

      // Enrich records with remaining quantity for Z-type files
      const enrichedRecords = records.map((record) => {
        const qty = parseFloat(record.qty || "0");
        if (record.fileType === "Z") {
          totalZFiles++;
          totalInwardQty += qty;
          return {
            ...record,
            remainingQty: lotsByRecordId.get(record.id) || "0",
          };
        } else if (record.fileType === "T") {
          totalTFiles++;
          totalOutwardQty += qty;
          return record;
        }
        return record;
      });

      const remainingQty = totalInwardQty - totalOutwardQty;

      res.json({
        summary: {
          totalZFiles,
          totalTFiles,
          totalInwardQty: totalInwardQty.toFixed(3),
          totalOutwardQty: totalOutwardQty.toFixed(3),
          remainingQty: remainingQty.toFixed(3),
        },
        records: enrichedRecords,
      });
    } catch (error: any) {
      console.error("Fetch item history error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to fetch item history" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
