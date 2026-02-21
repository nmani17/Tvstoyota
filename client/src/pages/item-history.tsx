import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Search,
  ArrowUpCircle,
  ArrowDownCircle,
  Package,
  Loader2,
  Download,
} from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export default function ItemHistory() {
 const [selectedItemCode, setSelectedItemCode] = useState<string>("");
const [selectedLabel, setSelectedLabel] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [open, setOpen] = useState(false);

  // Search for concat descriptions
  const { data: searchResults, isLoading: searchLoading } = useQuery({
    queryKey: ["/api/records/search", searchTerm],
    queryFn: async () => {
      const res = await fetch(
        `/api/records/search?term=${encodeURIComponent(searchTerm)}`,
      );
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    enabled: searchTerm.length >= 2,
  });

  // Fetch item history when description is selected
  const {
    data: historyData,
    isLoading: historyLoading,
    refetch,
  } = useQuery({
   queryKey: ["/api/item-history", selectedItemCode],
queryFn: async () => {
  if (!selectedItemCode) return null;
  const res = await fetch(
    `/api/item-history/${encodeURIComponent(selectedItemCode)}`
  );
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    enabled: !!selectedItemCode,
  });

  const handleSelectDescription = (description: string) => {
    setSelectedItemCode(description);
    setOpen(false);
    setSearchTerm("");
  };

  const handleClear = () => {
    setSelectedItemCode("");
    setSearchTerm("");
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Item-level History</h1>
        <p className="text-muted-foreground">
          Track inward and outward movements for any item
        </p>
      </div>

      {/* Search Section */}
      <Card>
        <CardHeader>
          <CardTitle>Search Item</CardTitle>
          <CardDescription>
            Search by Product description or Item code to view movement history
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={open}
                  className="flex-1 justify-between"
                >
                 {selectedLabel || "Search item code or description..."}
                  <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[600px] p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Type to search..."
                    value={searchTerm}
                    onValueChange={setSearchTerm}
                  />
                  <CommandList>
                    {searchLoading && (
                      <div className="py-6 text-center text-sm">
                        <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                      </div>
                    )}
                    {!searchLoading && searchTerm.length < 2 && (
                      <CommandEmpty>Type at least 2 characters...</CommandEmpty>
                    )}
                    {!searchLoading &&
                      searchTerm.length >= 2 &&
                      (!searchResults || searchResults.length === 0) && (
                        <CommandEmpty>No items found.</CommandEmpty>
                      )}
                    {searchResults && searchResults.length > 0 && (
                      <CommandGroup>
                        {searchResults.map((item: any) => {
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
        setOpen(false);
        setSearchTerm("");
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
                    )}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {selectedItemCode&& (
              <Button variant="outline" onClick={handleClear}>
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Summary Statistics */}
      {selectedItemCode&& historyData && (
        <>
          <Card className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/50 dark:to-purple-950/50 border-2 border-primary/30 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Movement History For:
              </CardTitle>
<CardDescription className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
  {selectedLabel}
</CardDescription>

            </CardHeader>
          </Card>

          <div className="grid gap-4 md:grid-cols-5">
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total Z Files</CardDescription>
                <CardTitle className="text-3xl flex items-center gap-2">
                  <ArrowUpCircle className="h-6 w-6 text-green-600" />
                  {historyData.summary.totalZFiles}
                </CardTitle>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total T Files</CardDescription>
                <CardTitle className="text-3xl flex items-center gap-2">
                  <ArrowDownCircle className="h-6 w-6 text-red-600" />
                  {historyData.summary.totalTFiles}
                </CardTitle>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total Inward Qty</CardDescription>
                <CardTitle className="text-3xl text-green-600">
                  {parseFloat(historyData.summary.totalInwardQty).toFixed(3)}
                </CardTitle>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total Outward Qty</CardDescription>
                <CardTitle className="text-3xl text-red-600">
                  {parseFloat(historyData.summary.totalOutwardQty).toFixed(3)}
                </CardTitle>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Quantity in Hand</CardDescription>
                <CardTitle className="text-3xl text-blue-600">
                  {parseFloat(historyData.summary.remainingQty).toFixed(3)}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Detailed History Table */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle>Movement History</CardTitle>
                  <CardDescription>
                    Chronological record of all inward (Z) and outward (T)
                    transactions
                  </CardDescription>
                </div>
                <Button
                  className="bg-teal-500 hover:bg-teal-600 text-white font-semibold px-4 py-2 rounded-md flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                  size="sm"
                  onClick={() => {
                    // Create Excel with summary and details
                    const wb = XLSX.utils.book_new();

                    // Summary Sheet Data
                    const summaryData = [
                      ["Item Description:", selectedLabel],
                      [],
                      ["Summary Statistics"],
                      ["Total Z Files", historyData.summary.totalZFiles],
                      ["Total T Files", historyData.summary.totalTFiles],
                      ["Total Inward Qty", historyData.summary.totalInwardQty],
                      [
                        "Total Outward Qty",
                        historyData.summary.totalOutwardQty,
                      ],
                      ["Quantity in Hand", historyData.summary.remainingQty],
                      [],
                      ["Movement History"],
                    ];

                    // Prepare detailed data for Excel
                    const excelData = historyData.records.map(
                      (record: any) => ({
                        Type:
                          record.fileType === "Z"
                            ? "Inward (Z)"
                            : "Outward (T)",
                        "BE Date": record.beDate || "-",
                        "BE/DA Number": record.beNumber || "-",
                        "Job Number": record.jobNumber || "-",
                        "Item Sr.No": record.itemSrNo || "-",
                        HSN: record.hsn || "-",
                        Quantity: parseFloat(record.qty || 0).toFixed(3),
                        "Remaining Qty":
                          record.fileType === "Z" && record.remainingQty
                            ? parseFloat(record.remainingQty).toFixed(3)
                            : "-",
                        UOM: record.uom || "-",
                        "Cus Qty": record.cusQty || "-",
                        "Inv sr no": record.invoicesrno || "-",
                        "Inv no": record.invoiceNo || "-",
                        "Inv amount": record.invoiceAmount || "-",
                        "C.qty": record.cqty || "-",
                        "C.uqc": record.cuqc || "-",
                        "S.qty": record.sqty || "-",
                        "S.uqc": record.suqc || "-",
                        // Amount: record.amount || "-", 
                        Importer: record.importerName || "-",
                      }),
                    );

                    // Create worksheet with summary at top
                    const ws = XLSX.utils.aoa_to_sheet(summaryData);
                    XLSX.utils.sheet_add_json(ws, excelData, {
                      origin: -1,
                      skipHeader: false,
                    });

                    // Style the summary section
                    ws["!cols"] = [
                      { wch: 25 },
                      { wch: 60 },
                      { wch: 20 },
                      { wch: 20 },
                      { wch: 20 },
                      { wch: 15 },
                      { wch: 15 },
                      { wch: 15 },
                      { wch: 10 },
                      { wch: 15 },
                      { wch: 30 },
                    ];

                    XLSX.utils.book_append_sheet(wb, ws, "Item History");

                    // Download
                    XLSX.writeFile(
                      wb,
                    `Item_History_${selectedItemCode}.xlsx`
                    );
                  }}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download Excel
                </Button>
              </div>
            </CardHeader>
          <CardContent>
  <div className="border rounded-md overflow-x-auto">
    <Table className="min-w-max">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="font-semibold">Type</TableHead>
                      <TableHead className="font-semibold">Date</TableHead>
                      <TableHead className="font-semibold">
                        BE Number
                      </TableHead>
                      <TableHead className="font-semibold">
                        Job Number
                      </TableHead>
                      <TableHead className="font-semibold">
                        Item Sr.No
                      </TableHead>
                      <TableHead className="font-semibold">HSN</TableHead>
                      <TableHead className="font-semibold text-right">
                        Quantity
                      </TableHead>
                      <TableHead className="font-semibold text-right">
                        Remaining Qty
                      </TableHead>
                      <TableHead className="font-semibold">UOM</TableHead>
                      <TableHead className="font-semibold">Inv sr no</TableHead>
                      <TableHead className="font-semibold">Inv no</TableHead>
                      <TableHead className="font-semibold">Inv amount</TableHead>
                      <TableHead className="font-semibold">C.qty</TableHead>
                      <TableHead className="font-semibold">C.uqc</TableHead>
                      <TableHead className="font-semibold">S.qty</TableHead>
                      <TableHead className="font-semibold">S.uqc</TableHead>
                      {/* <TableHead className="font-semibold text-right">
                        Amount
                      </TableHead> */}
                      <TableHead className="font-semibold">Importer</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyData.records.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={11}
                          className="text-center py-8 text-muted-foreground"
                        >
                          No movement records found
                        </TableCell>
                      </TableRow>
                    ) : (
                      historyData.records.map((record: any) => {
                        const qty = parseFloat(record.qty || 0);

                        return (
                          <TableRow
                            key={record.id}
                            className={
                              record.fileType === "Z"
                                ? "bg-green-50 dark:bg-green-950/20"
                                : "bg-red-50 dark:bg-red-950/20"
                            }
                          >
                            <TableCell>
                              <Badge
                                variant={
                                  record.fileType === "Z"
                                    ? "default"
                                    : "destructive"
                                }
                                className="flex items-center gap-1 w-fit"
                              >
                                {record.fileType === "Z" ? (
                                  <ArrowUpCircle className="h-3 w-3" />
                                ) : (
                                  <ArrowDownCircle className="h-3 w-3" />
                                )}
                                {record.fileType === "Z"
                                  ? "Inward (Z)"
                                  : "Outward (T)"}
                              </Badge>
                            </TableCell>
                            <TableCell>{record.beDate || "-"}</TableCell>
                            <TableCell className="font-mono text-sm">
                              {record.beNumber || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {record.jobNumber || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {record.itemSrNo || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-sm">
                              {record.hsn || "-"}
                            </TableCell>
                            <TableCell
                              className={`text-right font-semibold ${
                                record.fileType === "Z"
                                  ? "text-green-600"
                                  : "text-red-600"
                              }`}
                            >
                              {record.fileType === "Z" ? "+" : "-"}
                              {qty.toFixed(3)}
                            </TableCell>
                            <TableCell className="text-right font-bold text-blue-600">
                              {record.fileType === "Z" && record.remainingQty
                                ? parseFloat(record.remainingQty).toFixed(3)
                                : "-"}
                            </TableCell>
                            <TableCell>{record.uom || "-"}</TableCell>
                             <TableCell>{record.invoicesrno || "-"}</TableCell>
                            <TableCell>{record.invoiceNo || "-"}</TableCell>
                            <TableCell>{record.invoiceAmount || "-"}</TableCell>
                            <TableCell>{record.cqty || "-"}</TableCell>
                            <TableCell>{record.cuqc || "-"}</TableCell>
                            <TableCell>{record.sqty || "-"}</TableCell>
                            <TableCell>{record.suqc || "-"}</TableCell>                                                     
                            {/* <TableCell className="text-right">
                              {record.amount || "-"}
                            </TableCell> */}
                            <TableCell>{record.importerName || "-"}</TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Loading State */}
      {historyLoading && (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      {/* Empty State */}
      {!selectedItemCode&& !historyLoading && (
        <Card>
          <CardContent className="py-12">
            <div className="text-center text-muted-foreground">
              <Package className="h-16 w-16 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-semibold">No Item Selected</p>
              <p className="text-sm">
                Search and select a product description to view its movement
                history
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
