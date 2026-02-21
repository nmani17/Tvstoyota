import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import type { Job } from "@shared/schema";

interface ProgressIndicatorProps {
  job: Job;
}

export function ProgressIndicator({ job }: ProgressIndicatorProps) {
  const isRunning = job.status === "running" || job.status === "pending";
  const isCompleted = job.status === "completed";
  const isFailed = job.status === "failed";

  return (
    <Card data-testid="card-progress-indicator">
      <CardContent className="pt-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isRunning && <Loader2 className="h-5 w-5 animate-spin text-primary" data-testid="icon-loading" />}
              {isCompleted && <CheckCircle2 className="h-5 w-5 text-green-600" data-testid="icon-success" />}
              {isFailed && <XCircle className="h-5 w-5 text-destructive" data-testid="icon-error" />}
              <span className="font-medium capitalize" data-testid="text-job-status">{job.status}</span>
            </div>
            <span className="text-sm text-muted-foreground" data-testid="text-progress-percentage">
              {job.progress}%
            </span>
          </div>
          
          <Progress value={job.progress} className="h-2" data-testid="progress-bar" />
          
          {job.message && (
            <p className="text-sm text-muted-foreground" data-testid="text-progress-message">
              {job.message}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
