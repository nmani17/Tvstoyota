
import { db } from "./db";
import { uploadRecords, jobs } from "@shared/schema";
import type { InsertUploadRecord, UploadRecord, InsertJob, Job } from "@shared/schema";
import { eq } from "drizzle-orm";

export const storage = {
  async createUploadRecords(records: InsertUploadRecord[]): Promise<UploadRecord[]> {
    if (records.length === 0) {
      return [];
    }

    // Insert in smaller batches to avoid parameter limit issues
    const batchSize = 100;
    const allCreatedRecords: UploadRecord[] = [];

    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      const createdBatch = await db.insert(uploadRecords).values(batch).returning();
      allCreatedRecords.push(...createdBatch);
    }

    return allCreatedRecords;
  },

  async getAllUploadRecords(): Promise<UploadRecord[]> {
    return await db.select().from(uploadRecords);
  },

  async getUploadRecordsByType(fileType: string): Promise<UploadRecord[]> {
    return await db.select().from(uploadRecords).where(eq(uploadRecords.fileType, fileType));
  },

  async deleteAllUploadRecords(): Promise<void> {
    await db.delete(uploadRecords);
  },

  async createJob(job: InsertJob): Promise<Job> {
    const [created] = await db.insert(jobs).values(job).returning();
    return created;
  },

  async getJobById(id: string): Promise<Job | undefined> {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    return job;
  },

  async updateJob(id: string, updates: Partial<InsertJob>): Promise<Job | undefined> {
    const [updated] = await db.update(jobs).set(updates).where(eq(jobs.id, id)).returning();
    return updated;
  },
};
