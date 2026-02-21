import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  decimal,
  integer,
  timestamp,
  boolean,
  bigserial,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  username: varchar("username", { length: 50 }).notNull().unique(),
  email: varchar("email", { length: 100 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;

export const uploadRecords = pgTable("upload_records", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  fileType: varchar("file_type", { length: 1 }).notNull(),
  jobNumber: text("job_number"),
  itemSrNo: text("item_sr_no"),
  warehouseItemSrNo: text("warehouse_item_sr_no"),
  concatDescription: text("concat_description"),
  partcode: text("partcode"),
  itemCode: text("item_code"),
  description: text("description"),
  hsn: text("hsn"),
  qty: decimal("qty", { precision: 15, scale: 3 }),
  uom: text("uom"),
  cusQty: decimal("cus_qty", { precision: 15, scale: 3 }),
  amount: text("amount"),
  individualInsuranceValueInInr: text("individual_insurance_value_in_inr"),
  individualFreightValueInInr: text("individual_freight_value_in_inr"),
  individualMiscellaneousValueInInr: text(
    "individual_miscellaneous_value_in_inr",
  ),
  countryOfOrigin: text("country_of_origin"),
  bcdNotificationNo: text("bcd_notification_no"),
  bcdNotificationSrNo: text("bcd_notification_sr_no"),
  swsNotificationNo: text("sws_notification_no"),
  swsNotificationSrNo: text("sws_notification_sr_no"),
  saptaNotificationSrNo: text("sapta_notification_sr_no"),
  tariffValueNotificationNo: text("tariff_value_notification_no"),
  tariffValueNotificationSrNo: text("tariff_value_notification_sr_no"),
  addNotificationSrNo: text("add_notification_sr_no"),
  cthSerialNumber: text("cth_serial_number"),
  igstLevyNotificationNo: text("igst_levy_notification_no"),
  igstLevyNotificationSrNo: text("igst_levy_notification_sr_no"),
  igstExemptionNotificationNo: text("igst_exemption_notification_no"),
  igstExemptionNotificationSrNo: text("igst_exemption_notification_sr_no"),
  igstCompCessLevyNotificationNo: text("igst_comp_cess_levy_notification_no"),
  igstCompCessLevyNotificationSrNo: text(
    "igst_comp_cess_levy_notification_sr_no",
  ),
  igstCompCessExmpNo: text("igst_comp_cess_exmp_no"),
  igstCompCessExmpNotificationSrNo: text(
    "igst_comp_cess_exmp_notification_sr_no",
  ),
  ceth: text("ceth"),
  eximSchemeBcdNotification: text("exim_scheme_bcd_notification"),
  svbReferenceDate: text("svb_reference_date"),
  dateOfIssue: text("date_of_issue"),
  countryOfIssue: text("country_of_issue"),
  originCriteria: text("origin_criteria"),
  saptaNotificationNo: text("sapta_notification_no"),
  unitPrice: text("unit_price"),
  genericDescription: text("generic_description"),
  addNotificationNo: text("add_notification_no"),
  addAmount: text("add_amount"),
  addRate: text("add_rate"),
  schemeCode: text("scheme_code"),
  eximSchemeBcdNotificationSrNo: text("exim_scheme_bcd_notification_sr_no"),
  cooNo: text("coo_no"),
  totalAssessableValue: text("total_assessable_value"),
  lineItemAssessableValue: text("line_item_assessable_value"),
  igstAssessableValue: text("igst_assessable_value"),
  bcdStandardRate: text("bcd_standard_rate"),
  bcdStandardAmount: text("bcd_standard_amount"),
  bcdStandardFinalValue: text("bcd_standard_final_value"),
  bcdNotificationRate: text("bcd_notification_rate"),
  bcdNotificationAmount: text("bcd_notification_amount"),
  bcdNotificationFinalValue: text("bcd_notification_final_value"),
  importerName: text("importer_name"),
  invSupplierName: text("inv_supplier_name"),
  jobSupplierName: text("job_supplier_name"),
  beTypeZ: text("be_type_z"),
  beType: text("be_type"),
  beNumber: text("be_number"),
  beDate: text("be_date"),
  modeOfTransport: text("mode_of_transport"),
  noOfInvoices: text("no_of_invoices"),
  invoicesrno: text("Invoice_Sr_no"),
  invoiceno: text("Invoice_no"),
  invoiceamt: text("Inv_Amt"),
  invoicedate: text("Inv_date"),
  Curenncy: text("Currency"),
  cqty:text("c_qty"),
  cuqc:text("c_uqc"),
  sqty:text("s_qty"),
  suqc:text("s_uqc"),
  allocbedate:text("alloc_bedate"),
  allocbeno:text("alloc_beno"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const inventoryLots = pgTable("inventory_lots", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  uploadRecordId: varchar("upload_record_id")
    .notNull()
    .references(() => uploadRecords.id, { onDelete: "cascade" }),
  concatDescription: text("concat_description"),
  itemCode: text("item_code"),
  description: text("description"),
  hsn: text("hsn"),
  item_sr_no: text("item_sr_no"),
  uom: text("uom"),
  jobNumber: text("job_number"),
  beNumber: text("be_number"),
  beDate: text("be_date"),
  totalQty: decimal("total_qty", { precision: 15, scale: 3 }).notNull(),
  allocatedQty: decimal("allocated_qty", { precision: 15, scale: 3 })
    .default("0")
    .notNull(),
  remainingQty: decimal("remaining_qty", { precision: 15, scale: 3 }).notNull(),
  reservedQty: decimal("reserved_qty", { precision: 15, scale: 3 })
    .default("0")
    .notNull(),
  cusQty: decimal("cus_qty", { precision: 15, scale: 3 })
    .default("0")
    .notNull(),
  invoicesrno: text("Invoice_Sr_no"),
  invoiceno: text("Invoice_no"),
  invoiceamt: text("Inv_Amt"),
  Curenncy: text("Currency"),
  cqty:text("c_qty"),
  cuqc:text("c_uqc"),
  sqty:text("s_qty"),
  suqc:text("s_uqc"),
  firstReceivedAt: timestamp("first_received_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pickLists = pgTable("pick_lists", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  pickListNumber: varchar("pick_list_number", { length: 50 })
    .notNull()
    .unique(),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  notes: text("notes"),
  createdBy: varchar("created_by", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const pickListItems = pgTable("pick_list_items", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  pickListId: varchar("pick_list_id")
    .notNull()
    .references(() => pickLists.id, { onDelete: "cascade" }),
  concatDescription: text("concat_description").notNull(),
  beNumber: text("be_number"),
  beDate: text("be_date"),
  jobNumber: text("job_number"),
  qtyToPick: decimal("qty_to_pick", { precision: 15, scale: 3 }).notNull(),
  uom: text("uom"),
  inventoryLotId: varchar("inventory_lot_id")
    .notNull()
    .references(() => inventoryLots.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const deliveryAdvices = pgTable("delivery_advices", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  daNumber: varchar("da_number", { length: 100 }).notNull().unique(),
  daDate: text("da_date"),
  shipperDetails: text("shipper_details"),
  consigneeDetails: text("consignee_details"),
  importerName:text("importer_name"),
  supplierName:text("inv_supplier_name"),
  outwardBeNumber: text("outward_be_number"),
  outwardBeDate: text("outward_be_date"),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  totalQty: decimal("total_qty", { precision: 15, scale: 3 }),
  uploadedBy: varchar("uploaded_by", { length: 255 }),
  approvedBy: varchar("approved_by", { length: 255 }),
  approvedAt: timestamp("approved_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const deliveryAdviceItems = pgTable("delivery_advice_items", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  deliveryAdviceId: varchar("delivery_advice_id")
    .notNull()
    .references(() => deliveryAdvices.id, { onDelete: "cascade" }),
  slNo: text("sl_no"),
  partNo: text("part_no"),
  productDescription: text("product_description").notNull(),
  qty: decimal("qty", { precision: 15, scale: 3 }).notNull(),
  qtyInUnit: text("qty_in_unit"),
  unitPriceInr: decimal("unit_price_inr", { precision: 15, scale: 2 }),
  valueInr: decimal("value_inr", { precision: 15, scale: 2 }),
  qtyAllocated: decimal("qty_allocated", { precision: 15, scale: 3 })
    .default("0")
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const inventoryAllocations = pgTable("inventory_allocations", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  outwardRecordId: varchar("outward_record_id").references(
    () => uploadRecords.id,
    { onDelete: "cascade" },
  ),
  inwardLotId: varchar("inward_lot_id")
    .notNull()
    .references(() => inventoryLots.id, { onDelete: "cascade" }),
  allocationQty: decimal("allocation_qty", {
    precision: 15,
    scale: 3,
  }).notNull(),
  allocationSequence: integer("allocation_sequence").notNull(),
  daNumber: varchar("da_number", { length: 100 }),
  daItemId: varchar("da_item_id").references(() => deliveryAdviceItems.id, {
    onDelete: "cascade",
  }),
  allocbedate:text("Alloc_bedate"),
  allocbeno:text("Alloc_beno"),
  beNumber: text("be_no"),
  beDate: text("be_date"),
  itemcode: text("item_code"),
  description: text("description"),
  shipmentdate: text("shipmentdate"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const jobs = pgTable("jobs", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  type: varchar("type", { length: 50 }).notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  progress: integer("progress").notNull().default(0),
  message: text("message"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const allocationHistory = pgTable("allocation_history", {
  id: varchar("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  daNumber: varchar("da_number", { length: 100 }).notNull(),
  daItemId: varchar("da_item_id")
    .notNull()
    .references(() => deliveryAdviceItems.id, { onDelete: "cascade" }),
  productDescription: text("product_description").notNull(),
  itemCode: varchar("item_code"),
  lotId: varchar("lot_id")
    .notNull()
    .references(() => inventoryLots.id),
  beNumber: text("be_number"),
  beDate: text("be_date"),
  jobNumber: text("job_number"),
  allocatedQty: decimal("allocated_qty", { precision: 15, scale: 3 }).notNull(),
  lotBalanceBefore: decimal("lot_balance_before", {
    precision: 15,
    scale: 3,
  }).notNull(),
  lotBalanceAfter: decimal("lot_balance_after", {
    precision: 15,
    scale: 3,
  }).notNull(),
  cusQty: decimal("cus_qty", { precision: 15, scale: 3 })
    .default("0")
    .notNull(),
  item_sr_no: text("item_sr_no"),
  invoicesrno: text("Invoice_Sr_no"),
  invoiceno: text("Invoice_no"),
  invoiceamt: text("Inv_Amt"),

  Curenncy: text("Currency"),
  cqty:text("c_qty"),
  cuqc:text("c_uqc"),
  sqty:text("s_qty"),
  suqc:text("s_uqc"),
  allocationSequence: integer("allocation_sequence").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUploadRecordSchema = createInsertSchema(uploadRecords).omit({
  id: true,
  createdAt: true,
});

export const insertInventoryLotSchema = createInsertSchema(inventoryLots).omit({
  id: true,
  createdAt: true,
});

export const insertInventoryAllocationSchema = createInsertSchema(
  inventoryAllocations,
).omit({
  id: true,
  createdAt: true,
});

export const insertJobSchema = createInsertSchema(jobs).omit({
  id: true,
  createdAt: true,
});

export const insertPickListSchema = createInsertSchema(pickLists).omit({
  id: true,
  createdAt: true,
});

export const insertPickListItemSchema = createInsertSchema(pickListItems).omit({
  id: true,
  createdAt: true,
});

export const insertAllocationHistorySchema = createInsertSchema(
  allocationHistory,
).omit({
  id: true,
  createdAt: true,
});

export type InsertUploadRecord = z.infer<typeof insertUploadRecordSchema>;
export type UploadRecord = typeof uploadRecords.$inferSelect;
export type InsertInventoryLot = z.infer<typeof insertInventoryLotSchema>;
export type InventoryLot = typeof inventoryLots.$inferSelect;
export type InsertInventoryAllocation = z.infer<
  typeof insertInventoryAllocationSchema
>;
export type InventoryAllocation = typeof inventoryAllocations.$inferSelect;
export type InsertJob = z.infer<typeof insertJobSchema>;
export type Job = typeof jobs.$inferSelect;
export type InsertPickList = z.infer<typeof insertPickListSchema>;
export type PickList = typeof pickLists.$inferSelect;
export type InsertPickListItem = z.infer<typeof insertPickListItemSchema>;
export type PickListItem = typeof pickListItems.$inferSelect;
export type InsertAllocationHistory = z.infer<
  typeof insertAllocationHistorySchema
>;
export type AllocationHistory = typeof allocationHistory.$inferSelect;
export type DeliveryAdvice = typeof deliveryAdvices.$inferSelect;
export type DeliveryAdviceItem = typeof deliveryAdviceItems.$inferSelect;
