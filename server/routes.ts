import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { allocationService } from "./allocation";
import { jobService } from "./jobs";
import multer from "multer";
import * as XLSX from "xlsx";
import crypto from "crypto";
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
  users,
} from "@shared/schema";
import { eq, and, sql, desc, gt, asc } from "drizzle-orm";

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.session && req.session.userId) {
    next();
  } else {
    res.status(401).json({ message: "Unauthorized" });
  }
}
function parseExcelDate(value: any): string | null {
  if (!value) return null;

  let date: Date | null = null;

  // ✅ JS Date object
  if (value instanceof Date) {
    date = value;
  }

  // ✅ Excel serial number
  else if (typeof value === "number") {
    const excelEpoch = new Date(1899, 11, 30);
    date = new Date(excelEpoch.getTime() + value * 86400000);
  }

  // ✅ String date (handles DD/MM/YYYY safely)
  else if (typeof value === "string") {
    const parts = value.split("/");

    // if format looks like DD/MM/YYYY or MM/DD/YYYY
    if (parts.length === 3) {
      const [d, m, y] = parts.map(Number);

      // if day > 12 → must be DD/MM
      if (d > 12) {
        date = new Date(y, m - 1, d);
      } else {
        // fallback MM/DD
        date = new Date(y, d - 1, m);
      }
    }

    // fallback generic
    if (!date || isNaN(date.getTime())) {
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) date = parsed;
    }
  }

  if (!date || isNaN(date.getTime())) return null;

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();

  return `${day}-${month}-${year}`;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/records/count", async (_req, res) => {
  try {
    const result = await db
      .select({
        total: sql<number>`count(*)`,
        zCount: sql<number>`count(*) filter (where ${uploadRecords.fileType} = 'Z')`,
        tCount: sql<number>`count(*) filter (where ${uploadRecords.fileType} = 'T')`,
      })
      .from(uploadRecords);

    res.json(result[0]);
  } catch (error: any) {
    console.error("Fetch record count error:", error);
    res.status(500).json({
      message: error.message || "Failed to fetch record count",
    });
  }
});

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ message: "Username and password are required" });
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.username, username))
        .limit(1);

      if (!user) {
        return res.status(401).json({ message: "Username not found" });
      }

      const passwordHash = hashPassword(password);
      if (user.passwordHash !== passwordHash) {
        return res.status(401).json({ message: "Incorrect password" });
      }

      if (!user.isActive) {
        return res.status(403).json({ message: "Account is disabled" });
      }

      req.session.userId = user.id;
      req.session.username = user.username;

      res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
        },
      });
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(500).json({ message: error.message || "Login failed" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Logout failed" });
      }
      res.clearCookie("connect.sid");
      res.json({ success: true, message: "Logged out successfully" });
    });
  });

  app.post("/api/auth/register", async (req, res) => {
    try {
      const { username, email, password, confirmPassword } = req.body;

      if (!username || !email || !password) {
        return res.status(400).json({ message: "Username, email, and password are required" });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ message: "Passwords do not match" });
      }

      if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      // Check if username already exists
      const [existingUser] = await db
        .select()
        .from(users)
        .where(eq(users.username, username))
        .limit(1);

      if (existingUser) {
        return res.status(400).json({ message: "Username already exists" });
      }

      // Check if email already exists
      const [existingEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (existingEmail) {
        return res.status(400).json({ message: "Email already exists" });
      }

      const passwordHash = hashPassword(password);
      const [newUser] = await db
        .insert(users)
        .values({
          username,
          email,
          passwordHash,
          isActive: true,
        })
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
        });

      req.session.userId = newUser.id;
      req.session.username = newUser.username;

      res.json({
        success: true,
        user: newUser,
      });
    } catch (error: any) {
      console.error("Register error:", error);
      res.status(500).json({ message: error.message || "Registration failed" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      if (!req.session || !req.session.userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }

      const [user] = await db
        .select({
          id: users.id,
          username: users.username,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, req.session.userId))
        .limit(1);

      if (!user) {
        return res.status(401).json({ message: "User not found" });
      }

      res.json({ user });
    } catch (error: any) {
      console.error("Get user error:", error);
      res.status(500).json({ message: error.message || "Failed to get user" });
    }
  });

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

    if (term.length < 2) {
      return res.json([]);
    }

    const results = await db
      .selectDistinctOn([uploadRecords.itemCode], {
        itemCode: uploadRecords.itemCode,
        description: uploadRecords.description,
      })
      .from(uploadRecords)
      .where(
        sql`
          ${uploadRecords.itemCode} ILIKE ${"%" + term + "%"}
          OR ${uploadRecords.description} ILIKE ${"%" + term + "%"}
        `
      )
      .orderBy(
        uploadRecords.itemCode,
        desc(uploadRecords.createdAt) // latest description wins
      )
      .limit(50);

    res.json(results);
  } catch (error: any) {
    console.error("Search records error:", error);
    res.status(500).json({
      message: error.message || "Failed to search records",
    });
  }
});


app.get("/api/records/by-item-code/:itemCode", async (req, res) => {
  try {
    const itemCode = decodeURIComponent(req.params.itemCode).trim();

    const records = await db
      .select()
      .from(inventoryAllocations)
      .where(eq(inventoryAllocations.itemcode, itemCode))
      .orderBy(asc(inventoryAllocations.createdAt));

    res.json(records);
  } catch (error: any) {
    console.error("Fetch allocation records error:", error);
    res.status(500).json({ message: error.message });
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
      itemCode: row["Part Code"]
  ? String(row["Part Code"]).trim().toUpperCase()
  : null,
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
        beDate: parseExcelDate(row["BE Date"]),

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
        invoicesrno: row["Invoice Sr.No"] || null,
        invoiceno: row["Invoice Number"] || null,
        invoiceamt: row["Total Assessable Value"] || null,
        invoicedate: parseExcelDate(row["Invoice Date"]),
        Curenncy: row["Curenncy"] || null,
        cqty: row["Cus Qty"] || null,
        cuqc: row["UOM"] || null,
        sqty: row["sqty"] || null,
        suqc: row["suqc"] || null,
        dateOfIssue: parseExcelDate(row["Shipped Date"]),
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
    const { itemCode, beNumber, jobNumber, hsn } = req.query;

    let query = db.select().from(inventoryLots);
    const conditions = [];

    if (itemCode) conditions.push(eq(inventoryLots.itemCode, (itemCode as string).trim()));
    if (beNumber) conditions.push(eq(inventoryLots.beNumber, beNumber as string));
    if (jobNumber) conditions.push(eq(inventoryLots.jobNumber, jobNumber as string));
    if (hsn) conditions.push(eq(inventoryLots.hsn, hsn as string));

    // ⚡ Apply conditions and order by BE date (FIFO)
    if (conditions.length > 0) {
      query = query.where(and(...conditions)).orderBy(asc(inventoryLots.beDate), asc(inventoryLots.createdAt));
    } else {
      query = query.orderBy(asc(inventoryLots.beDate), asc(inventoryLots.createdAt));
    }

    const lots = await query;

    res.json(lots);
  } catch (error: any) {
    console.error("Fetch lots error:", error);
    res.status(500).json({ message: error.message || "Failed to fetch lots" });
  }
});

app.get("/api/status/concat-desc/:value", async (req, res) => {
  try {
    // value is already the itemCode like: 589925901#HQ
    const itemCode = decodeURIComponent(req.params.value).trim();

    if (!itemCode) {
      return res.status(400).json({ message: "Invalid item code" });
    }

    const lots = await db
      .select()
      .from(inventoryLots)
      .where(eq(inventoryLots.itemCode, itemCode));

    const totalInward = lots.reduce(
      (sum, lot) => sum + (Number(lot.totalQty) || 0),
      0
    );

    const totalAllocated = lots.reduce(
      (sum, lot) => sum + (Number(lot.allocatedQty) || 0),
      0
    );

    const totalRemaining = lots.reduce(
      (sum, lot) => sum + (Number(lot.remainingQty) || 0),
      0
    );

    res.json({
      itemCode,
      totalInward,
      totalAllocated,
      totalRemaining,
      lots: lots.length,
      status: totalRemaining > 0 ? "Available" : "Fully Allocated",
    });
  } catch (error: any) {
    console.error("Fetch status error:", error);
    res.status(500).json({
      message: error.message || "Failed to fetch status",
    });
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
        importerName,
        supplierName,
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
            importerName: importerName || null,
            supplierName: supplierName || null,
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
          .orderBy(
  sql`to_date(${inventoryLots.beDate}, 'DD-MM-YYYY') ASC`,
  asc(inventoryLots.createdAt)
);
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
            itemSrNo: lot.item_sr_no,
            jobNumber: lot.jobNumber,
            itemCode: lot.itemCode,
            description: lot.description,
            allocatedQty: toAllocate,
            cusQty: lot.cusQty,
            invoicesrno: lot.invoicesrno,
            invoiceno: lot.invoiceno,
            invoiceamt: lot.invoiceamt,
            Curenncy: lot.Curenncy,
            cqty: lot.cqty,
            cuqc: lot.cuqc,
            sqty: lot.sqty,
            suqc: lot.suqc,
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
        const createdTRecords: string[] = [];

        for (const item of items) {
          const qtyNeeded = parseFloat(item.qty);
          let remaining = qtyNeeded;
          let allocatedQtyForItem = 0;
          const allocatedLotsForItem: { lotId: string; qty: number }[] = [];

          const matchingLots = await tx
  .select()
  .from(inventoryLots)
  .where(
    and(
      eq(inventoryLots.itemCode, item.partNo || ""),
      gt(inventoryLots.remainingQty, "0"),
    ),
  )
  .orderBy(
    sql`to_date(${inventoryLots.beDate}, 'DD-MM-YYYY') ASC`,
    asc(inventoryLots.createdAt)
  )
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
              item_sr_no: lot.item_sr_no,
              beNumber: lot.beNumber,
              itemCode: lot.itemCode,
              beDate: lot.beDate,
              jobNumber: lot.jobNumber,
              cusQty: lot.cusQty ?? "0",
              allocatedQty: toAllocate.toString(),
              lotBalanceBefore: balanceBefore.toString(),
              lotBalanceAfter: balanceAfter.toString(),
              allocationSequence: sequence,
              invoicesrno: lot.invoicesrno || null,
              invoiceno: lot.invoiceno || null,
              invoiceamt: lot.invoiceamt || null,
              Curenncy: lot.Curenncy || null,
              cqty: lot.cqty || null,
              cuqc: lot.cuqc || null,
              sqty: lot.sqty || null,
              suqc: lot.suqc || null,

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
            allocatedQtyForItem += toAllocate;
            allocatedLotsForItem.push({ lotId: lot.id, qty: toAllocate });
            totalAllocated += toAllocate;
            sequence++;
          }

          // Create T record (outward record) for allocated items - use partcode only
          if (allocatedQtyForItem > 0.001 && allocatedLotsForItem.length > 0) {
            // Get first inward lot details for concat description and BE details
            const firstInwardLotId = allocatedLotsForItem[0].lotId;
            const [firstInwardLot] = await tx
              .select()
              .from(inventoryLots)
              .where(eq(inventoryLots.id, firstInwardLotId))
              .limit(1);

            // Create T record with partcode, concat description, and BE details from inward lot
           const [tRecord] = await tx
  .insert(uploadRecords)
  .values({
    fileType: "T",
    itemCode: item.partNo || "",
    itemSrNo:firstInwardLot?.item_sr_no,
    hsn: firstInwardLot?.hsn || null,
    concatDescription: firstInwardLot?.concatDescription || "",
    qty: allocatedQtyForItem.toString(),
    cusQty: firstInwardLot.cusQty.toString(),
    uom: item.qtyInUnit || firstInwardLot?.uom || "PC",
    beNumber: firstInwardLot?.beNumber || null,
    beDate: firstInwardLot?.beDate || null,
    jobNumber: firstInwardLot?.jobNumber || null,
    description: firstInwardLot?.description || "",
    importerName: da.importerName || null,
    invSupplierName: da.supplierName || null,
    jobSupplierName: da.supplierName || null,
    invoicesrno: firstInwardLot?.invoicesrno || null,
    invoiceno: firstInwardLot?.invoiceno || null,
    invoiceamt: firstInwardLot?.invoiceamt || null,
    Curenncy: firstInwardLot?.Curenncy || null,
    cqty: firstInwardLot?.cqty || null,
    cuqc: firstInwardLot?.cuqc || null,
    sqty: firstInwardLot?.sqty || null,
    suqc: firstInwardLot?.suqc || null,

  })
  .returning();


            if (tRecord) {
              createdTRecords.push(tRecord.id);

              // Create allocation records linking T record to all inward lots (no T lot insertion)
              let allocSeq = 1;
              for (const { lotId, qty } of allocatedLotsForItem) {
                await tx.insert(inventoryAllocations).values({
                  outwardRecordId: tRecord.id,
                  inwardLotId: lotId,
                  allocationQty: qty.toString(),
                  allocationSequence: allocSeq,
                  daNumber: da.daNumber,
                  daItemId: item.id,
                });
                allocSeq++;
              }
            }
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

        return { totalAllocated, createdTRecords };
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

  app.get("/api/delivery-advices/:id/refresh", async (req, res) => {
    try {
      const daId = req.params.id;

      const [da] = await db
        .select()
        .from(deliveryAdvices)
        .where(eq(deliveryAdvices.id, daId));

      if (!da) {
        return res.status(404).json({ message: "DA not found" });
      }

      // Fetch updated DA items with allocations
      const items = await db
        .select()
        .from(deliveryAdviceItems)
        .where(eq(deliveryAdviceItems.deliveryAdviceId, daId));

      // Fetch all inventory lots for display
      const allLots = await db.select().from(inventoryLots);

      // Fetch all upload records
      const records = await db.select().from(uploadRecords);

      res.json({
        da,
        items,
        lots: allLots,
        records,
        message: "Data refreshed successfully",
      });
    } catch (error: any) {
      console.error("Refresh DA error:", error);
      res
        .status(500)
        .json({ message: error.message || "Failed to refresh DA" });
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
          item_sr_no: allocationHistory.item_sr_no,
          invoicesrno: allocationHistory.invoicesrno,
          invoiceno: allocationHistory.invoiceno,
          invoiceamt: allocationHistory.invoiceamt,
          Curenncy: allocationHistory.Curenncy,
          cqty: allocationHistory.cqty,
          cuqc: allocationHistory.cuqc,
          sqty: allocationHistory.sqty,
          suqc: allocationHistory.suqc,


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

      await db.transaction(async (tx) => {
        const [da] = await tx
          .select()
          .from(deliveryAdvices)
          .where(eq(deliveryAdvices.id, daId));

        if (!da) {
          throw new Error("DA not found");
        }

        // ✅ FIXED: use selectDistinct
        const allocations = await tx
          .selectDistinct({
            outwardRecordId: inventoryAllocations.outwardRecordId,
          })
          .from(inventoryAllocations)
          .where(eq(inventoryAllocations.daNumber, da.daNumber));

        for (const allocation of allocations) {
          await tx
            .update(uploadRecords)
            .set({
              beNumber: outwardBeNumber,
              beDate: outwardBeDate,
            })
            .where(eq(uploadRecords.id, allocation.outwardRecordId));
        }

        await tx
          .update(deliveryAdvices)
          .set({
            outwardBeNumber,
            outwardBeDate,
          })
          .where(eq(deliveryAdvices.id, daId));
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

app.get("/api/item-history/:itemCode", async (req, res) => {
  try {
    const itemCode = decodeURIComponent(req.params.itemCode).trim();

    if (!itemCode) {
      return res.status(400).json({ message: "Invalid item code" });
    }

    // 1️⃣ Fetch all upload records (Z & T) for this itemCode
    const records = await db
      .select()
      .from(uploadRecords)
      .where(eq(uploadRecords.itemCode, itemCode))
      .orderBy(asc(uploadRecords.createdAt));

    // 2️⃣ Fetch all inventory lots for this itemCode
    const lots = await db
      .select()
      .from(inventoryLots)
      .where(eq(inventoryLots.itemCode, itemCode));

    // 3️⃣ Map lots by uploadRecordId
    const lotsByRecordId = new Map<string, any>();
    lots.forEach((lot) => {
      lotsByRecordId.set(lot.uploadRecordId, {
        remainingQty: lot.remainingQty,
        beNumber: lot.beNumber,
        beDate: lot.beDate,
        jobNumber: lot.jobNumber,
        hsn: lot.hsn,
        description: lot.description,
        uom: lot.uom,
        invoicesrno: lot.invoicesrno,
        invoiceno: lot.invoiceno,
        invoiceamt: lot.invoiceamt,
        Curenncy: lot.Curenncy,
        cqty: lot.cqty,
        cuqc: lot.cuqc,
        sqty: lot.sqty,
        suqc: lot.suqc,
        
      });
    });

    // 4️⃣ Summary counters
    let totalZFiles = 0;
    let totalTFiles = 0;
    let totalInwardQty = 0;
    let totalOutwardQty = 0;

    // 5️⃣ Enrich records
    const enrichedRecords = records.map((record) => {
      const qty = parseFloat(record.qty || "0");
      const lotDetails = lotsByRecordId.get(record.id);

      if (record.fileType === "Z") {
        totalZFiles++;
        totalInwardQty += qty;

        return {
          ...record,
          remainingQty: lotDetails?.remainingQty || "0",
          beNumber: lotDetails?.beNumber || record.beNumber || null,
          beDate: lotDetails?.beDate || record.beDate || null,
          jobNumber: lotDetails?.jobNumber || record.jobNumber || null,
          hsn: lotDetails?.hsn || record.hsn || null,
          description: lotDetails?.description || record.description || "",
          invoicesrno: lotDetails?.invoicesrno || record.invoicesrno || "-",
    invoiceNo: lotDetails?.invoiceno || record.invoiceno || "-",
    invoiceAmount: lotDetails?.invoiceamt || record.invoiceamt || "-",
    cqty: lotDetails?.cqty || record.cqty || "-",
    cuqc: lotDetails?.cuqc || record.cuqc || "-",
    sqty: lotDetails?.sqty || record.sqty || "-",
    suqc: lotDetails?.suqc || record.suqc || "-",
        };
      }

      if (record.fileType === "T") {
        totalTFiles++;
        totalOutwardQty += qty;

        return {
          ...record,
          remainingQty: "0",
          beNumber: record.beNumber || lotDetails?.beNumber || null,
          beDate: record.beDate || lotDetails?.beDate || null,
          jobNumber: record.jobNumber || lotDetails?.jobNumber || null,
          hsn: record.hsn || lotDetails?.hsn || null,
          description: record.description || lotDetails?.description || "",
            invoicesrno: lotDetails?.invoicesrno || record.invoicesrno || "-",
    invoiceNo: lotDetails?.invoiceno || record.invoiceno || "-",
    invoiceAmount: lotDetails?.invoiceamt || record.invoiceamt || "-",
    cqty: lotDetails?.cqty || record.cqty || "-",
    cuqc: lotDetails?.cuqc || record.cuqc || "-",
    sqty: lotDetails?.sqty || record.sqty || "-",
    suqc: lotDetails?.suqc || record.suqc || "-",
        };
      }

      return record;
    });

    const remainingQty = totalInwardQty - totalOutwardQty;

    res.json({
      itemCode,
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
