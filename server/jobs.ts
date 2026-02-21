import { storage } from "./storage";
import type { Job } from "@shared/schema";
import { AllocationService } from "./allocation";
import { db } from "./db";
import { uploadRecords } from "@shared/schema";
import { eq } from "drizzle-orm";

export type ProgressCallback = (progress: number, message: string) => Promise<void>;

export class JobService {
  async startRebuildJob(): Promise<string> {
    const job = await storage.createJob({
      type: "rebuild_allocations",
      status: "pending",
      progress: 0,
      message: "Job queued",
    });

    this.executeRebuild(job.id).catch(async (error) => {
      console.error("Rebuild job failed:", error);
      await storage.updateJob(job.id, {
        status: "failed",
        message: `Error: ${error.message}`,
        completedAt: new Date(),
      });
    });

    return job.id;
  }

  private async executeRebuild(jobId: string): Promise<void> {
    const progressCallback: ProgressCallback = async (progress: number, message: string) => {
      await storage.updateJob(jobId, {
        progress,
        message,
      });
    };

    await storage.updateJob(jobId, {
      status: "running",
      startedAt: new Date(),
      message: "Starting rebuild...",
    });

    const allocationService = new AllocationService();
    await allocationService.rebuildAllAllocations(progressCallback);

    await storage.updateJob(jobId, {
      status: "completed",
      progress: 100,
      message: "Rebuild completed successfully",
      completedAt: new Date(),
    });
  }

  async getJobStatus(jobId: string): Promise<Job | undefined> {
    return await storage.getJobById(jobId);
  }
}

export const jobService = new JobService();
