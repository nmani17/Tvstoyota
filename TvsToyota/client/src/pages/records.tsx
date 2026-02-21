import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RefreshCw,
  Package,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  X,
  Check,
  ChevronsUpDown,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ProgressIndicator } from "@/components/ProgressIndicator";
import type { UploadRecord, InventoryLot, Job } from "@shared/schema";

type StatusSummary = {
  concatDescription: string;
  totalInward: number;
  totalAllocated: number;
  totalRemaining: number;
  lots: number;
  status: string;
};

export default function RecordsPage() {
  const [selectedDescription, setSelectedDescription] = useState<string>("");
  const [jobNumberFilter, setJobNumberFilter] = useState<string>("");
  const [beNumberFilter, setBeNumberFilter] = useState<string>("");
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const { toast } = useToast();

  // const { data: records = [], isLoading: recordsLoading, refetch: refetchRecords } = useQuery<UploadRecord[]>({
  //   queryKey: ["/api/records"],
  // });

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<UploadRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);

  const {
    data: lots = [],
    isLoading: lotsLoading,
    refetch: refetchLots,
  } = useQuery<InventoryLot[]>({
    queryKey: ["/api/lots"],
    enabled: !!selectedDescription,
  });

  const {
    data: allRecordsForDescription = [],
    isLoading: allRecordsLoading,
    refetch: refetchAllRecords,
  } = useQuery<UploadRecord[]>({
    queryKey: [`/api/records/by-description/${encodeURIComponent(selectedDescription)}`],
    enabled: !!selectedDescription,
  });

  const {
    data: statusSummary,
    isLoading: statusLoading,
    refetch: refetchStatus,
  } = useQuery<StatusSummary>({
    queryKey: [`/api/status/concat-desc/${selectedDescription}`],
    enabled: !!selectedDescription,
  });

  const { data: jobStatus } = useQuery<Job>({
    queryKey: ["/api/jobs", activeJobId],
    enabled: !!activeJobId,
    queryFn: async () => {
      const response = await fetch(`/api/jobs/${activeJobId}`);
      if (!response.ok) {
        throw new Error("Failed to fetch job status");
      }
      return response.json();
    },
    refetchInterval: activeJobId ? 2000 : false,
  });

  useEffect(() => {
    if (jobStatus?.status === "completed") {
      toast({
        title: "Rebuild Complete",
        description: jobStatus.message || "Allocations rebuilt successfully",
      });
      setActiveJobId(null);
      refetchLots();
      refetchAllRecords();
      if (selectedDescription) {
        refetchStatus();
      }
    } else if (jobStatus?.status === "failed") {
      toast({
        variant: "destructive",
        title: "Rebuild Failed",
        description: jobStatus.message || "Failed to rebuild allocations",
      });
      setActiveJobId(null);
    }
  }, [jobStatus]);

  useEffect(() => {
    const fetchSearchResults = async () => {
      if (searchTerm.length < 2) {
        setSearchResults([]);
        return;
      }

      setRecordsLoading(true);
      try {
        const response = await fetch(
          `/api/records/search?term=${encodeURIComponent(searchTerm)}`,
        );
        const data = await response.json();
        setSearchResults(data);
      } catch (error) {
        console.error("Search failed", error);
      } finally {
        setRecordsLoading(false);
      }
    };

    const delayDebounce = setTimeout(fetchSearchResults, 400); // debounce typing
    return () => clearTimeout(delayDebounce);
  }, [searchTerm]);

  // const uniqueDescriptions = Array.from(
  //   new Set(records.map(r => r.concatDescription).filter(Boolean))
  // ).sort();

  let filteredLots = selectedDescription
    ? lots.filter((lot) => lot.concatDescription === selectedDescription)
    : [];

  if (jobNumberFilter) {
    filteredLots = filteredLots.filter((lot) =>
      lot.jobNumber?.toLowerCase().includes(jobNumberFilter.toLowerCase()),
    );
  }

  if (beNumberFilter) {
    filteredLots = filteredLots.filter((lot) =>
      lot.beNumber?.toLowerCase().includes(beNumberFilter.toLowerCase()),
    );
  }

  const zTypeRecords = allRecordsForDescription.filter((r) => r.fileType === "Z");
  const tTypeRecords = allRecordsForDescription.filter((r) => r.fileType === "T");

  const handleRebuild = async () => {
    try {
      toast({
        title: "Starting rebuild...",
        description: "Starting background job",
      });

      const response = await apiRequest("POST", "/api/allocations/rebuild");
      const result = await response.json();

      setActiveJobId(result.jobId);

      toast({
        title: "Rebuild Started",
        description: "Progress will be shown below",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Failed to Start",
        description: error.message || "Failed to start rebuild job",
      });
    }
  };

  const isRebuildActive =
    !!activeJobId &&
    (jobStatus?.status === "pending" || jobStatus?.status === "running");

  const StatusCard = () => {
    if (!selectedDescription || statusLoading) return null;

    const percentAllocated = statusSummary?.totalInward
      ? (
          (statusSummary.totalAllocated / statusSummary.totalInward) *
          100
        ).toFixed(1)
      : "0";

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            Inventory Status
          </CardTitle>
          <CardDescription>{selectedDescription}</CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[200px] w-full">
            <div className="grid grid-cols-4 gap-4">
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">
                  Total Inward
                </div>
                <div className="text-2xl font-bold font-mono flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-green-500" />
                  {statusSummary?.totalInward.toFixed(3) || "0"}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">Allocated</div>
                <div className="text-2xl font-bold font-mono">
                  {statusSummary?.totalAllocated.toFixed(3) || "0"}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">Remaining</div>
                <div className="text-2xl font-bold font-mono flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 text-blue-500" />
                  {statusSummary?.totalRemaining.toFixed(3) || "0"}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-sm text-muted-foreground">
                  Allocation %
                </div>
                <div className="text-2xl font-bold font-mono">
                  {percentAllocated}%
                </div>
              </div>
            </div>
            <div className="mt-4">
              <Badge
                variant={
                  statusSummary?.status === "Available"
                    ? "default"
                    : "secondary"
                }
              >
                {statusSummary?.status || "Unknown"}
              </Badge>
              <span className="ml-2 text-sm text-muted-foreground">
                {statusSummary?.lots || 0} inventory lots
              </span>
            </div>
            <ScrollBar orientation="vertical" />
          </ScrollArea>
        </CardContent>
      </Card>
    );
  };

  const LotsTable = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Type Z - Inventory Lots
          <Badge variant="default">
            {filteredLots.length} {filteredLots.length === 1 ? "lot" : "lots"}
          </Badge>
        </CardTitle>
        <CardDescription>
          Inward inventory with remaining quantities (FIFO)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {filteredLots.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground flex flex-col items-center gap-2">
            <AlertCircle className="w-12 h-12 opacity-50" />
            <div>No inventory lots found for this description</div>
          </div>
        ) : (
          <ScrollArea className="h-[500px] w-full rounded-md border">
            <div className="min-w-max">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow>
                    <TableHead className="min-w-[250px]">Concat Desc</TableHead>
                    <TableHead>BE Number</TableHead>
                    <TableHead>BE Date</TableHead>
                    <TableHead>Job Number</TableHead>
                    <TableHead className="text-right">Total Qty</TableHead>
                    <TableHead className="text-right">Allocated</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLots.map((lot) => {
                    const totalQty = parseFloat(lot.totalQty);
                    const allocated = parseFloat(lot.allocatedQty);
                    const remaining = parseFloat(lot.remainingQty);
                    const percentUsed =
                      totalQty > 0 ? (allocated / totalQty) * 100 : 0;

                    return (
                      <TableRow key={lot.id} data-testid={`row-lot-${lot.id}`}>
                        <TableCell className="text-sm">
                          {lot.concatDescription || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {lot.beNumber || "-"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {lot.beDate || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {lot.jobNumber || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {totalQty.toFixed(3)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {allocated.toFixed(3)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm font-semibold">
                          {remaining.toFixed(3)}
                        </TableCell>
                        <TableCell>
                          {remaining <= 0 ? (
                            <Badge variant="secondary">Fully Allocated</Badge>
                          ) : percentUsed > 50 ? (
                            <Badge variant="outline">Partially Used</Badge>
                          ) : (
                            <Badge variant="default">Available</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );

  const TRecordsTable = () => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Type T - Outward Records
          <Badge variant="secondary">
            {tTypeRecords.length}{" "}
            {tTypeRecords.length === 1 ? "record" : "records"}
          </Badge>
        </CardTitle>
        <CardDescription>
          Outward allocations against inward lots
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tTypeRecords.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground flex flex-col items-center gap-2">
            <AlertCircle className="w-12 h-12 opacity-50" />
            <div>No T type records found for this description</div>
          </div>
        ) : (
          <ScrollArea className="h-[500px] w-full rounded-md border">
            <div className="min-w-max">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/80 backdrop-blur-sm z-10">
                  <TableRow>
                    <TableHead className="min-w-[250px]">Concat Desc</TableHead>
                    <TableHead>BE Number</TableHead>
                    <TableHead>BE Date</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tTypeRecords.map((record) => (
                    <TableRow
                      key={record.id}
                      data-testid={`row-t-record-${record.id}`}
                    >
                      <TableCell className="text-sm">
                        {record.concatDescription || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {record.beNumber || "-"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {record.beDate || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {record.qty || "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );

  return (
    <>
      <ScrollArea className="flex-1">
        <div className="max-w-7xl mx-auto space-y-6 p-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">
                Inventory Status
              </h1>
              <p className="text-muted-foreground mt-2">
                View inventory lots, allocations, and balances by description
              </p>
            </div>
            <Button
              onClick={handleRebuild}
              variant="outline"
              size="sm"
              disabled={isRebuildActive}
              data-testid="button-rebuild-allocations"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${isRebuildActive ? "animate-spin" : ""}`}
              />
              {isRebuildActive ? "Rebuilding..." : "Rebuild Allocations"}
            </Button>
          </div>

          {jobStatus && isRebuildActive && (
            <ProgressIndicator job={jobStatus} />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Filters</CardTitle>
              <CardDescription>
                Choose a description and optionally filter by Job Number or BE
                Number
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* ✅ Combobox starts */}
              <div className="space-y-2">
                <Label htmlFor="description-select">
                  Concatenated Description
                </Label>
                <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={comboboxOpen}
                      className="w-full justify-between font-normal"
                      data-testid="select-description"
                    >
                      <span className="truncate">
                        {selectedDescription || "Search descriptions..."}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>

                  <PopoverContent className="w-[600px] p-0" align="start">
                    <Command>
                      <CommandInput
                        placeholder="Search descriptions..."
                        value={searchTerm}
                        onValueChange={(val) => {
                          setSearchTerm(val);
                          if (!comboboxOpen) setComboboxOpen(true);
                        }}
                      />
                      <CommandList>
                        {recordsLoading ? (
                          <CommandEmpty>Loading...</CommandEmpty>
                        ) : (
                          <>
                            <CommandEmpty>
                              {searchTerm.length < 2
                                ? "Type at least 2 characters to search..."
                                : searchResults.length === 0
                                  ? "No description found."
                                  : null}
                            </CommandEmpty>

                            <CommandGroup>
                              {searchResults.map((item) => (
                                <CommandItem
                                  key={item.concatDescription}
                                  value={item.concatDescription}
                                  onSelect={(currentValue) => {
                                    setSelectedDescription(
                                      currentValue === selectedDescription
                                        ? ""
                                        : currentValue,
                                    );
                                    setComboboxOpen(false);
                                  }}
                                >
                                  {item.concatDescription}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {selectedDescription && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t">
                  <div className="space-y-2">
                    <Label htmlFor="job-number-filter">
                      Job Number (Optional)
                    </Label>
                    <div className="relative">
                      <Input
                        id="job-number-filter"
                        type="text"
                        placeholder="Filter by job number..."
                        value={jobNumberFilter}
                        onChange={(e) => setJobNumberFilter(e.target.value)}
                        data-testid="input-job-number-filter"
                      />
                      {jobNumberFilter && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                          onClick={() => setJobNumberFilter("")}
                          data-testid="button-clear-job-filter"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="be-number-filter">
                      BE Number (Optional)
                    </Label>
                    <div className="relative">
                      <Input
                        id="be-number-filter"
                        type="text"
                        placeholder="Filter by BE number..."
                        value={beNumberFilter}
                        onChange={(e) => setBeNumberFilter(e.target.value)}
                        data-testid="input-be-number-filter"
                      />
                      {beNumberFilter && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                          onClick={() => setBeNumberFilter("")}
                          data-testid="button-clear-be-filter"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {selectedDescription && (
            <>
              <StatusCard />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <LotsTable />
                <TRecordsTable />
              </div>
            </>
          )}
        </div>
        <ScrollBar />
      </ScrollArea>
    </>
  );
}