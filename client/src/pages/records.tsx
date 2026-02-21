import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";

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
type SearchItem = {
  itemCode: string;
  description: string | null;
};


export default function RecordsPage() {
 const [selectedItemCode, setSelectedItemCode] = useState<string>("");
  const [jobNumberFilter, setJobNumberFilter] = useState<string>("");
  const [beNumberFilter, setBeNumberFilter] = useState<string>("");
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const { toast } = useToast();
  const [location] = useLocation();

  

  // const { data: records = [], isLoading: recordsLoading, refetch: refetchRecords } = useQuery<UploadRecord[]>({
  //   queryKey: ["/api/records"],
  // });

  const [searchTerm, setSearchTerm] = useState("");
const [searchResults, setSearchResults] = useState<SearchItem[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState<string>("");


const {
  data: lots = [],
  refetch: refetchLots,
} = useQuery<InventoryLot[]>({
  queryKey: ["/api/lots", selectedItemCode],
  enabled: !!selectedItemCode,
  queryFn: async () => {
    const res = await fetch(
      `/api/lots?itemCode=${encodeURIComponent(selectedItemCode)}`
    );
    if (!res.ok) throw new Error("Failed to fetch lots");
    return res.json();
  },
});

  const {
    data: allRecordsForDescription = [],
    isLoading: allRecordsLoading,
    refetch: refetchAllRecords,
  } = useQuery<any[]>({

  queryKey: [
    `/api/records/by-item-code/${encodeURIComponent(selectedItemCode)}`
  ],
  enabled: !!selectedItemCode,
});


 const {
  data: statusSummary,
  isLoading: statusLoading,
  refetch: refetchStatus,
} = useQuery<StatusSummary>({
  queryKey: [
    `/api/status/concat-desc/${encodeURIComponent(selectedItemCode)}`,
  ],
  enabled: !!selectedItemCode,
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
      if (selectedItemCode) {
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
  if (location === "/records" && selectedItemCode) {
    refetchAllRecords();
    refetchStatus();
  }
}, [location, selectedItemCode]);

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

let filteredLots = lots;

// existing filters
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

// ✅ ADD THIS SORTING
filteredLots = [...filteredLots].sort((a, b) => {
  const totalA = parseFloat(a.totalQty);
  const allocatedA = parseFloat(a.allocatedQty);
  const remainingA = parseFloat(a.remainingQty);

  const totalB = parseFloat(b.totalQty);
  const allocatedB = parseFloat(b.allocatedQty);
  const remainingB = parseFloat(b.remainingQty);

  // ----- status priority -----
  const getPriority = (remaining: number, allocated: number) => {
    if (remaining > 0 && allocated > 0) return 1; // Partial
    if (remaining > 0) return 2;                  // Available
    return 3;                                     // Fully Allocated
  };

  const priorityDiff =
    getPriority(remainingA, allocatedA) -
    getPriority(remainingB, allocatedB);

  if (priorityDiff !== 0) return priorityDiff;

  // ----- BE date ascending (OLD FIRST) -----
const parseBeDate = (dateStr?: string) => {
  if (!dateStr || dateStr === "0000-00-00") return Infinity;

  const parts = dateStr.split("-"); // DD-MM-YYYY

  if (parts.length !== 3) return Infinity;

  const [day, month, year] = parts;

  const formatted = `${year}-${month}-${day}`; // Convert to YYYY-MM-DD

  const time = new Date(formatted).getTime();

  return isNaN(time) ? Infinity : time;
};


  const dateA = parseBeDate(a.beDate);
  const dateB = parseBeDate(b.beDate);

  if (dateA !== dateB) return dateA - dateB;

  // ----- lower remaining qty first -----
  return remainingA - remainingB;
});

 const tTypeRecords = allRecordsForDescription;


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
    if (!selectedItemCode|| statusLoading) return null;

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
         <CardDescription>Item Code: {selectedItemCode}</CardDescription>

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
  
// Find duplicate invoice numbers
const invoiceCountMap: Record<string, number> = {};

lots.forEach((lot) => {

  const invoice = lot.invoiceno?.trim();
  if (!invoice) return;

  invoiceCountMap[invoice] = (invoiceCountMap[invoice] || 0) + 1;
});

const duplicateInvoiceQty = new Set();

const invoiceQtyMap = new Map();

filteredLots.forEach((lot) => {
  const invoice = lot.invoiceno?.trim();
  const totalQty = parseFloat(lot.totalQty);

  if (!invoice || isNaN(totalQty)) return;

  const key = `${invoice}-${totalQty}`;

  if (invoiceQtyMap.has(key)) {
    duplicateInvoiceQty.add(key);
  } else {
    invoiceQtyMap.set(key, true);
  }
});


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
                    <TableHead>Item Sr.no</TableHead>
                    <TableHead>Item Code</TableHead>
                    <TableHead className="min-w-[250px]">Concat Desc</TableHead>
                    <TableHead>BE Number</TableHead>
                    <TableHead>BE Date</TableHead>
                    <TableHead>Job Number</TableHead>
                    <TableHead>Inv Sr no</TableHead>
                    <TableHead>Inv No</TableHead>
                    <TableHead className="text-right">Cus Qty</TableHead>                    
                    <TableHead>C.uqc</TableHead> 
                    <TableHead>S.qty</TableHead> 
                    <TableHead>S.uqc</TableHead>   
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
                    const cusQty = lot.cusQty ? parseFloat(lot.cusQty) : 0;
                    const percentUsed =
                      totalQty > 0 ? (allocated / totalQty) * 100 : 0;
                  const isBeMissing =
  (!lot.beNumber || lot.beNumber.trim() === "") ||
  (!lot.beDate ||
    lot.beDate.trim() === "" ||
    lot.beDate === "0000-00-00");

const invoice = lot.invoiceno?.trim();
const key = `${invoice}-${totalQty}`;

const isDuplicateInvoiceWithSameQty =
  invoice &&
  !isNaN(totalQty) &&
  duplicateInvoiceQty.has(key);


const shouldHighlight =
  isBeMissing || isDuplicateInvoiceWithSameQty;




                    return (
                   <TableRow
  key={lot.id}
  data-testid={`row-lot-${lot.id}`}
  className={shouldHighlight ? "bg-red-100 hover:bg-red-200" : ""}
>
                          <TableCell className="text-sm">
                          {lot.item_sr_no || "-"}
                        </TableCell>                       
                           <TableCell className="text-sm">
                          {lot.itemCode || "-"}
                        </TableCell>

                        <TableCell className="text-sm">
                          {lot.description || "-"}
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
                         <TableCell className="font-mono text-sm">
                          {lot.invoicesrno || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {lot.invoiceno || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {cusQty.toFixed(3)}
                        </TableCell>
                        <TableCell className="text-sm">
                          {lot.cuqc || "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {lot.sqty || "-"}
                        </TableCell>
                        <TableCell className="text-sm">
                          {lot.suqc || "-"}
                        </TableCell>

                        <TableCell className="text-right font-mono text-sm">
                          {totalQty.toFixed(3)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-sm">
                          {allocated.toFixed(3)}
                        </TableCell>
                       <TableCell
  className={`text-right font-mono text-sm font-semibold ${
  remaining <= 0
  ? "text-amber-600"
  : percentUsed > 0
  ? "text-blue-600"
  : "text-green-700"
  }`}
>
  {remaining.toFixed(3)}
</TableCell>
                        <TableCell>
{remaining <= 0 ? (
  <Badge className="bg-amber-500 text-white hover:bg-amber-600">
    Fully Allocated
  </Badge>
) : percentUsed > 0 ? (
  <Badge className="bg-blue-500 text-white hover:bg-blue-600">
    Partially Used
  </Badge>
) : (
  <Badge className="bg-green-600 text-white hover:bg-green-700">
    Available
  </Badge>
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
        Type T - Outward Allocations
        <Badge variant="destructive">
          {tTypeRecords.length}{" "}
          {tTypeRecords.length === 1 ? "record" : "records"}
        </Badge>
      </CardTitle>
      <CardDescription>
        Actual outward allocations (from inventory allocations)
      </CardDescription>
    </CardHeader>

    <CardContent>
      {tTypeRecords.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <AlertCircle className="w-12 h-12 mx-auto mb-2 opacity-50" />
          No outward allocations found
        </div>
      ) : (
   <ScrollArea className="h-[500px] w-full rounded-md border">
  <div className="min-w-max">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="whitespace-nowrap">Item Code</TableHead>
          <TableHead className="whitespace-nowrap">Description</TableHead>
          <TableHead className="whitespace-nowrap">BE</TableHead>
          <TableHead className="whitespace-nowrap">BE Date</TableHead>
          <TableHead className="whitespace-nowrap">Shipment Date</TableHead>
          <TableHead className="whitespace-nowrap">Alloc BE</TableHead>
          <TableHead className="whitespace-nowrap">Alloc BE Date</TableHead>
          <TableHead className="text-right whitespace-nowrap">
            Allocated Qty
          </TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {tTypeRecords.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="font-mono whitespace-nowrap">
              {r.itemcode}
            </TableCell>

            <TableCell className="whitespace-nowrap">
              {r.description || "-"}
            </TableCell>

            <TableCell className="font-mono whitespace-nowrap">
              {r.beNumber || "-"}
            </TableCell>

            <TableCell className="font-mono whitespace-nowrap">
              {r.beDate || "-"}
            </TableCell>
             <TableCell className="font-mono whitespace-nowrap">
              {r.shipmentdate || "-"}
            </TableCell>

            <TableCell className="font-mono whitespace-nowrap">
              {r.allocbeno || "-"}
            </TableCell>

            <TableCell className="font-mono whitespace-nowrap">
              {r.allocbedate || "-"}
            </TableCell>

            <TableCell className="text-right font-mono text-red-600 whitespace-nowrap">
              {Number(r.allocationQty).toFixed(3)}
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
                View inventory lots, allocations, and balances by description or Item code
              </p>
            </div>
            {/* <Button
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
            </Button> */}
          </div>

          {jobStatus && isRebuildActive && (
            <ProgressIndicator job={jobStatus} />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Filters</CardTitle>
              <CardDescription>
                Choose a description Or item code to view inventory status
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
                     {selectedLabel || "Search item code or description..."}


                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>

                  <PopoverContent className="w-[600px] p-0" align="start">
                    <Command>
                     <CommandInput
  placeholder="Search by item code or description..."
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
                             {searchResults.map((item) => {
  const label = item.description
    ? `${item.itemCode} - ${item.description}`
    : item.itemCode;

  return (
    <CommandItem
      key={item.itemCode}
      value={label}
      onSelect={() => {
        setSelectedItemCode(item.itemCode); // 🔒 internal
        setSelectedLabel(label);            // 👀 display
        setComboboxOpen(false);
      }}
    >
      <Package className="mr-2 h-4 w-4" />
      <div className="flex flex-col">
        <span className="font-mono">{item.itemCode}</span>
        {item.description && (
          <span className="text-xs text-muted-foreground truncate">
            {item.description}
          </span>
        )}
      </div>
    </CommandItem>
  );
})}
                            </CommandGroup>
                          </>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* {selectedItemCode&& (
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
              )} */}
            </CardContent>
          </Card>

          {selectedItemCode&& (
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
