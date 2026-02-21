import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ScrollBar } from "@/components/ui/scroll-area";
import {
  Loader2,
  Upload,
  CheckCircle,
  AlertCircle,
  FileSpreadsheet,
  Eye,
  X,
  Check,
  Search,
  Calendar,
  Download,
  Save,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";

interface DAItem {
  slNo: string;
  partNo: string;
  productDescription: string;
  qty: number;
  qtyInUnit: string;
  unitPriceInr: number;
  valueInr: number;
}

interface ParsedDA {
  daNumber: string;
  daDate: string;
  supplierName: string;
  importerName: string;
  shipperDetails: string;
  consigneeDetails: string;
  items: DAItem[];
  totalQty: number;
}

export default function UploadDA() {
  const [file, setFile] = useState<File | null>(null);
  const [parsedDA, setParsedDA] = useState<ParsedDA | null>(null);
  const [selectedDAId, setSelectedDAId] = useState<string | null>(null);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [historyDialogOpen, setHistoryDialogOpen] = useState(false);

  // History search states
  const [searchDANumber, setSearchDANumber] = useState("");
  const [searchFromDate, setSearchFromDate] = useState("");
  const [searchToDate, setSearchToDate] = useState("");

  // Outward BE states
  const [outwardBeNumber, setOutwardBeNumber] = useState("");
  const [outwardBeDate, setOutwardBeDate] = useState("");

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: daList } = useQuery({
    queryKey: ["/api/delivery-advices"],
  });

  // Fetch preview data for a DA
  const {
    data: previewData,
    isLoading: previewLoading,
    refetch: refetchPreview,
  } = useQuery({
    queryKey: ["/api/delivery-advices", selectedDAId, "preview"],
    queryFn: async () => {
      if (!selectedDAId) return null;
      const res = await fetch(`/api/delivery-advices/${selectedDAId}/preview`);
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    enabled: !!selectedDAId && previewDialogOpen,
  });

  const displayValue = (value: any, decimals?: number) => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "number" && decimals !== undefined) {
    return value.toFixed(decimals);
  }
  if (!isNaN(value) && decimals !== undefined) {
    return Number(value).toFixed(decimals);
  }
  return value;
};

  // Fetch history data for a DA
  const {
    data: historyData,
    isLoading: historyLoading,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ["/api/delivery-advices", selectedDAId, "history"],
    queryFn: async () => {
      if (!selectedDAId) return null;
      const res = await fetch(`/api/delivery-advices/${selectedDAId}/history`);
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    enabled: !!selectedDAId && historyDialogOpen,
  });

  const uploadMutation = useMutation({
    mutationFn: async (data: ParsedDA) => {
      const res = await fetch("/api/delivery-advices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/delivery-advices"] });
      toast({
        title: "Success",
        description: "DA uploaded and pick list generated successfully",
      });
      setFile(null);
      setParsedDA(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Mutation to approve and allocate DA
  const approveMutation = useMutation({
    mutationFn: async (daId: string) => {
      const res = await fetch(`/api/delivery-advices/${daId}/approve`, {
        method: "POST",
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/delivery-advices"] });
      toast({
        title: "Success",
        description: "DA approved and allocated successfully",
      });
      setPreviewDialogOpen(false);
      setSelectedDAId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Mutation to update outward BE number
  const updateBEMutation = useMutation({
    mutationFn: async (data: {
      daId: string;
      outwardBeNumber: string;
      outwardBeDate: string;
    }) => {
      const res = await fetch(`/api/delivery-advices/${data.daId}/update-be`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outwardBeNumber: data.outwardBeNumber,
          outwardBeDate: data.outwardBeDate,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/delivery-advices"] });
      toast({
        title: "Success",
        description: "Outward BE Number and Date saved successfully",
      });
      setOutwardBeNumber("");
      setOutwardBeDate("");
      setHistoryDialogOpen(false);
      setSelectedDAId(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      parseExcelFile(selectedFile);
    }
  };

  const parseExcelFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];

        const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1");

        // Extract DA Number - handle both value and formula results
        const daNumberCell = worksheet["C3"];
        let daNumber = "";
        if (daNumberCell) {
          // Use .w (formatted text) if available, otherwise .v (value)
          daNumber = String(daNumberCell.w || daNumberCell.v || "").trim();
        }

        const dateCell = worksheet["G3"];
        let daDate = "";

        if (dateCell) {
          if (dateCell.t === "n") {
            // Excel stores as number → convert
            const excelDate = dateCell.v;
            const jsDate = new Date((excelDate - 25569) * 86400 * 1000);
            daDate = jsDate.toISOString().split("T")[0]; // "2025-08-06"
          } else {
            // Already a string
            daDate = String(dateCell.v).trim();
          }
        }

        let shipperDetails = "";
        for (let row = 5; row <= 15; row++) {
          const cell = worksheet[`B${row}`];
          if (cell && cell.v) {
            shipperDetails += String(cell.v).trim() + "\n";
          }
        }

        let consigneeDetails = "";
        for (let row = 16; row <= 22; row++) {
          const cell = worksheet[`B${row}`];
          if (cell && cell.v) {
            consigneeDetails += String(cell.v).trim() + "\n";
          }
        }

        let supplierName = "";
const supplierCell = worksheet["B6"];
if (supplierCell && supplierCell.v) {
  supplierName = String(supplierCell.v).trim();
}

// Importer (Row 17)
let importerName = "";
const importerCell = worksheet["B17"];
if (importerCell && importerCell.v) {
  importerName = String(importerCell.v).trim();
}

        const items: DAItem[] = [];
        let totalQty = 0;

        // Start reading items from row 24
        for (let row = 24; row <= range.e.r; row++) {
          const slNoCell = worksheet[`A${row}`];
          const partNoCell = worksheet[`B${row}`];
          const descCell = worksheet[`C${row}`];
          const qtyCell = worksheet[`D${row}`];
          const qtyUnitCell = worksheet[`E${row}`];
          const priceCell = worksheet[`F${row}`];
          const valueCell = worksheet[`G${row}`];

          if (!slNoCell || String(slNoCell.v).toLowerCase().includes("total")) {
            break;
          }

          const qty = qtyCell ? Number(qtyCell.v) : 0;
          totalQty += qty;

          items.push({
            slNo: slNoCell ? String(slNoCell.v).trim() : "",
            partNo: partNoCell ? String(partNoCell.v).trim() : "",
            productDescription: descCell ? String(descCell.v).trim() : "",
            qty,
            qtyInUnit: qtyUnitCell ? String(qtyUnitCell.v).trim() : "",
            unitPriceInr: priceCell ? Number(priceCell.v) : 0,
            valueInr: valueCell ? Number(valueCell.v) : 0,
          });
        }

        const parsed: ParsedDA = {
          daNumber,
          daDate,
          supplierName,
          importerName,
          shipperDetails: shipperDetails.trim(),
          consigneeDetails: consigneeDetails.trim(),
          items,
          totalQty,
        };

        setParsedDA(parsed);
        toast({
          title: "File Parsed",
          description: `Found ${items.length} items in DA ${daNumber}`,
        });
      } catch (error) {
        toast({
          title: "Parse Error",
          description: "Failed to parse Excel file. Please check the format.",
          variant: "destructive",
        });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleUpload = () => {
    if (parsedDA) {
      uploadMutation.mutate(parsedDA);
    }
  };

  const handlePreviewClick = (daId: string) => {
    setSelectedDAId(daId);
    setPreviewDialogOpen(true);
  };

  const handleHistoryClick = (daId: string) => {
    setSelectedDAId(daId);
    setHistoryDialogOpen(true);
    setOutwardBeNumber("");
    setOutwardBeDate("");
  };

  const handleUpdateBE = () => {
    if (!selectedDAId || !outwardBeNumber || !outwardBeDate) {
      toast({
        title: "Validation Error",
        description: "Please enter both Outward BE Number and Date",
        variant: "destructive",
      });
      return;
    }
    updateBEMutation.mutate({
      daId: selectedDAId,
      outwardBeNumber,
      outwardBeDate,
    });
  };

  const handleDownloadExcel = () => {
    if (!historyData || !historyData.history) return;

    const exportData = historyData.history.map((record: any) => ({
      "Item Sr.No": record.itemSrNo|| "",
      "Item Code": record.itemCode || record.item_code || "",
      "Product Description": record.productDescription,
      "Inward BE Number": record.beNumber,
      "Inward BE Date": record.beDate,
      "Job Number": record.jobNumber,
      "CUS Qty": record.cusQty ? parseFloat(record.cusQty).toFixed(3) : "0.000",
      "Inv sr": record.invoicesrno,
      "Inv No": record.invoiceno,
      "Inv Amt": record.invoiceamt,
      "cqty": record.cqty,
      "cuqc": record.cuqc,
      "sqty": record.sqty,
      "suqc": record.suqc,
      "Allocated Qty": parseFloat(record.allocatedQty).toFixed(3),
      "Balance Before": parseFloat(record.lotBalanceBefore).toFixed(3),
      "Balance After": parseFloat(record.lotBalanceAfter).toFixed(3),
      "Outward BE Number": historyData.da.outwardBeNumber || "",
      "Outward BE Date": historyData.da.outwardBeDate || "",
      "Created Date": new Date(record.createdAt).toLocaleString(),
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DA History");

    // Auto-size columns
    const maxWidth = exportData.reduce((w: any, r: any) => {
      return Object.keys(r).map((k, i) => {
        const val = r[k] ? String(r[k]).length : 10;
        return Math.max(w[i] || 10, val);
      });
    }, []);
    ws["!cols"] = maxWidth.map((w: number) => ({ wch: w + 2 }));

    XLSX.writeFile(wb, `DA_${historyData.da.daNumber}_History.xlsx`);
  };

  // Filter DA list based on search criteria - only show allocated or partial DAs
  const filteredDAList = daList?.filter((da: any) => {
    // Only show allocated or partial DAs in history
    if (da.status !== "allocated" && da.status !== "partial") {
      return false;
    }

    let matches = true;

    // Filter by DA Number
    if (searchDANumber.trim()) {
      matches =
        matches &&
        da.daNumber.toLowerCase().includes(searchDANumber.toLowerCase());
    }

    // Filter by Date Range
    if (searchFromDate && searchToDate) {
      const daDate = new Date(da.daDate);
      const fromDate = new Date(searchFromDate);
      const toDate = new Date(searchToDate);
      matches = matches && daDate >= fromDate && daDate <= toDate;
    } else if (searchFromDate) {
      const daDate = new Date(da.daDate);
      const fromDate = new Date(searchFromDate);
      matches = matches && daDate >= fromDate;
    } else if (searchToDate) {
      const daDate = new Date(da.daDate);
      const toDate = new Date(searchToDate);
      matches = matches && daDate <= toDate;
    }

    return matches;
  });

  const handleClearSearch = () => {
    setSearchDANumber("");
    setSearchFromDate("");
    setSearchToDate("");
  };
  // CHECK IF ALL ITEMS ARE FULLY ALLOCATED – used in preview dialog
  const allItemsFullyAllocated =
    previewData?.items?.every(
      (item: any) =>
        item.isFullyAvailable &&
        item.qtyShortage === 0 &&
        item.allocations.length > 0,
    ) ?? false;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Delivery Advice</h1>
          <p className="text-muted-foreground">
            Create and manage delivery advices
          </p>
        </div>
      </div>

      <Tabs defaultValue="create" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900 dark:to-purple-900">
          <TabsTrigger
            value="create"
            className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-blue-500 data-[state=active]:to-purple-500 data-[state=active]:text-white"
          >
            Create DA
          </TabsTrigger>
          <TabsTrigger
            value="history"
            className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-green-500 data-[state=active]:to-teal-500 data-[state=active]:text-white"
          >
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="create" className="space-y-6">
          <Card className="max-w-7xl">
            <CardHeader>
              <CardTitle>Upload DA Excel File</CardTitle>
              <CardDescription>
                Upload a delivery advice Excel file following the standard
                template
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Input
                  type="file"
                  accept=".xlsx,.xls,.xlsm"
                  onChange={handleFileChange}
                  className="flex-1"
                />
                {file && (
                  <Button
                    onClick={handleUpload}
                    disabled={!parsedDA || uploadMutation.isPending}
                  >
                    {uploadMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <Upload className="mr-2 h-4 w-4" />
                        Upload & Generate Pick List
                      </>
                    )}
                  </Button>
                )}
              </div>

              {parsedDA && (
                <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm font-medium">DA Number</p>
                      <p className="text-lg">{parsedDA.daNumber}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium">Date</p>
                      <p className="text-lg">{parsedDA.daDate}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-sm font-medium mb-2">Shipper Details</p>
                    <pre className="text-xs bg-muted p-2 rounded whitespace-pre-wrap">
                      {parsedDA.shipperDetails}
                    </pre>
                  </div>

                  <div>
                    <p className="text-sm font-medium mb-2">
                      Consignee Details
                    </p>
                    <pre className="text-xs bg-muted p-2 rounded whitespace-pre-wrap">
                      {parsedDA.consigneeDetails}
                    </pre>
                  </div>

                  <div>
                    <p className="text-sm font-medium mb-2">
                      Items ({parsedDA.items.length})
                    </p>
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>SL No</TableHead>
                            <TableHead>Part No</TableHead>
                            <TableHead>Product Description</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                            <TableHead>Unit</TableHead>
                            <TableHead className="text-right">
                              Value (INR)
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {parsedDA.items.map((item, idx) => (
                            <TableRow key={idx}>
                              <TableCell>{item.slNo}</TableCell>
                              <TableCell className="font-mono text-sm">
                                {item.partNo}
                              </TableCell>
                              <TableCell>{item.productDescription}</TableCell>
                              <TableCell className="text-right font-semibold">
                                {item.qty}
                              </TableCell>
                              <TableCell>{item.qtyInUnit}</TableCell>
                              <TableCell className="text-right">
                                {item.valueInr.toFixed(2)}
                              </TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="font-bold bg-muted">
                            <TableCell colSpan={3}>TOTAL</TableCell>
                            <TableCell className="text-right">
                              {parsedDA.totalQty}
                            </TableCell>
                            <TableCell colSpan={2}></TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pending DAs Section */}
          {daList &&
            daList.filter((da: any) => da.status === "pending_approval")
              .length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Pending Approval DAs</CardTitle>
                  <CardDescription>
                    DAs waiting for approval and allocation
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-lg border overflow-hidden">
                    <ScrollArea className="h-[400px] w-full">
                      <Table>
                        <TableHeader className="sticky top-0 z-10">
                          <TableRow>
                            <TableHead className="font-semibold bg-background border-b">
                              DA Number
                            </TableHead>
                            <TableHead className="font-semibold bg-background border-b">
                              Date
                            </TableHead>
                            <TableHead className="font-semibold bg-background border-b">
                              Total Qty
                            </TableHead>
                            <TableHead className="font-semibold bg-background border-b">
                              Status
                            </TableHead>
                            <TableHead className="font-semibold bg-background border-b">
                              Actions
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {daList
                            .filter(
                              (da: any) => da.status === "pending_approval",
                            )
                            .map((da: any) => (
                              <TableRow key={da.id}>
                                <TableCell className="font-mono">
                                  {da.daNumber}
                                </TableCell>
                                <TableCell>{da.daDate}</TableCell>
                                <TableCell className="font-semibold">
                                  {da.totalQty}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="secondary">
                                    {da.status.replace("_", " ")}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handlePreviewClick(da.id)}
                                  >
                                    <Eye className="w-4 h-4 mr-1" />
                                    Preview
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  </div>
                </CardContent>
              </Card>
            )}
        </TabsContent>

        <TabsContent value="history" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Search Delivery Advices</CardTitle>
              <CardDescription>
                Search by DA number or date range
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="search-da">DA Number</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="search-da"
                      placeholder="Search DA number..."
                      value={searchDANumber}
                      onChange={(e) => setSearchDANumber(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="from-date">From Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="from-date"
                      type="date"
                      value={searchFromDate}
                      onChange={(e) => setSearchFromDate(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="to-date">To Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="to-date"
                      type="date"
                      value={searchToDate}
                      onChange={(e) => setSearchToDate(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={handleClearSearch}>
                  Clear Filters
                </Button>
                {(searchDANumber || searchFromDate || searchToDate) && (
                  <Badge variant="secondary">
                    {filteredDAList?.length || 0} result(s) found
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery Advice History</CardTitle>
            </CardHeader>
            <CardContent>
              {filteredDAList && filteredDAList.length > 0 ? (
                <div className="rounded-lg border overflow-hidden">
                  <ScrollArea className="h-[600px] w-full">
                    <Table>
                      <TableHeader className="sticky top-0 z-10">
                        <TableRow>
                          <TableHead className="font-semibold bg-background border-b">
                            DA Number
                          </TableHead>
                          <TableHead className="font-semibold bg-background border-b">
                            Date
                          </TableHead>
                          <TableHead className="font-semibold bg-background border-b">
                            Total Qty
                          </TableHead>
                          <TableHead className="font-semibold bg-background border-b">
                            Status
                          </TableHead>
                          <TableHead className="font-semibold bg-background border-b">
                            Actions
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredDAList.map((da: any) => (
                          <TableRow key={da.id}>
                            <TableCell className="font-mono">
                              {da.daNumber}
                            </TableCell>
                            <TableCell>{da.daDate}</TableCell>
                            <TableCell className="font-semibold">
                              {da.totalQty}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  da.status === "allocated"
                                    ? "default"
                                    : "outline"
                                }
                              >
                                {da.status.replace("_", " ")}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleHistoryClick(da.id)}
                              >
                                {da.outwardBeNumber
                                  ? "View Details"
                                  : "Update BE Number"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  {searchDANumber || searchFromDate || searchToDate
                    ? "No delivery advices found matching your search criteria"
                    : "No delivery advices uploaded yet"}
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={previewDialogOpen} onOpenChange={setPreviewDialogOpen}>
        <DialogContent className="max-w-9xl max-h-[95vh]">
          <DialogHeader>
            <DialogTitle>
              Allocation Preview - DA {previewData?.da?.daNumber}
            </DialogTitle>
            <DialogDescription>
              Review the allocation details before approval
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[80vh]">
            {previewLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-8 h-8 animate-spin" />
              </div>
            ) : previewData ? (
              <div className="space-y-4">
                {previewData.items.map((item: any) => (
                  <Card key={item.itemId}>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg">
                            {item.productDescription}
                          </CardTitle>
                          <CardDescription>
                            Part No: {item.partNo} | Item Code:{" "}
                            {item.itemCode || item.item_code} | Required:{" "}
                            {item.qtyRequired}
                          </CardDescription>
                        </div>
                        {!item.isFullyAvailable ? (
                          <Badge variant="destructive">
                            <AlertCircle className="w-4 h-4 mr-1" />
                            Shortage: {item.qtyShortage.toFixed(3)}
                          </Badge>
                        ) : (
                          <Badge variant="default">
                            <CheckCircle className="w-4 h-4 mr-1" />
                            Fully Available
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      {item.allocations.length > 0 ? (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              
                              <TableHead>Seq</TableHead>
                              <TableHead>Item Code</TableHead>
                              <TableHead>BE Number</TableHead>
                              <TableHead>BE Date</TableHead>
                              <TableHead>Job Number</TableHead>
                          
                               <TableHead >
                              Inv Sr.no
                            </TableHead>
                             <TableHead >
                              Inv No
                            </TableHead>
                             <TableHead >
                              Inv Amt
                            </TableHead>
                             {/* <TableHead>
                              cqty
                            </TableHead> */}
                                <TableHead className="text-right">
                                Cus Qty
                              </TableHead>
                             <TableHead>
                              cuqc
                            </TableHead>
                                <TableHead>
                              sqty
                            </TableHead>    <TableHead>
                              suqc
                            </TableHead>

                              <TableHead className="text-right">
                                Allocated Qty
                              </TableHead>
                              <TableHead className="text-right">
                                Balance Before
                              </TableHead>
                              <TableHead className="text-right">
                                Balance After
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                   <TableBody>
  {item.allocations.length === 0 ? (
    <TableRow>
      <TableCell colSpan={16} className="text-center text-muted-foreground">
        -
      </TableCell>
    </TableRow>
  ) : (
    item.allocations.map((alloc: any) => (
      <TableRow key={alloc.lotId}>
        <TableCell>{displayValue(alloc.itemSrNo)}</TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.itemCode || alloc.item_code)}
        </TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.beNumber)}
        </TableCell>

        <TableCell>{displayValue(alloc.beDate)}</TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.jobNumber)}
        </TableCell>

    
        <TableCell className="font-mono">
          {displayValue(alloc.invoicesrno)}
        </TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.invoiceno)}
        </TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.invoiceamt)}
        </TableCell>
    <TableCell className="font-mono">
          {displayValue(alloc.cusQty, 3)}
        </TableCell>

        {/* <TableCell className="font-mono">
          {displayValue(alloc.cqty)}
        </TableCell> */}

        <TableCell className="font-mono">
          {displayValue(alloc.cuqc)}
        </TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.sqty)}
        </TableCell>

        <TableCell className="font-mono">
          {displayValue(alloc.suqc)}
        </TableCell>

    <TableCell className="text-right font-semibold text-blue-600">
  {displayValue(alloc.allocatedQty, 3)}
</TableCell>


        <TableCell className="text-right">
          {displayValue(alloc.lotBalanceBefore, 3)}
        </TableCell>

        <TableCell className="text-right font-semibold">
          {displayValue(alloc.lotBalanceAfter, 3)}
        </TableCell>
      </TableRow>
    ))
  )}
</TableBody>

                        </Table>
                      ) : (
                        <div className="text-center py-4 text-destructive">
                          <AlertCircle className="w-8 h-8 mx-auto mb-2" />
                          <p className="font-semibold">
                            Part code not available for allocation
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : null}
          </ScrollArea>

          <DialogFooter>
            {!allItemsFullyAllocated && (
              <p className="text-red-600 text-sm font-semibold mr-auto">
                Cannot approve. Some items are partially allocated or
                unavailable.
              </p>
            )}

            <Button
              variant="destructive"
              onClick={() => setPreviewDialogOpen(false)}
            >
              <X className="w-4 h-4 mr-1" />
              Cancel
            </Button>

            <Button
              onClick={() =>
                selectedDAId && approveMutation.mutate(selectedDAId)
              }
              disabled={approveMutation.isPending || !allItemsFullyAllocated}
            >
              {approveMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                  Approving...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 mr-1" />
                  Approve & Allocate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

   <Dialog open={historyDialogOpen} onOpenChange={setHistoryDialogOpen}>
  <DialogContent className="max-w-[95vw] h-[95vh] flex flex-col overflow-hidden">

    {/* HEADER */}
    <DialogHeader>
      <div className="flex justify-between items-start gap-4">
        <div>
          <DialogTitle>
            DA {historyData?.da?.daNumber} - Allocation Details
          </DialogTitle>
          <DialogDescription>
            {historyData?.da?.outwardBeNumber
              ? `Outward BE: ${historyData.da.outwardBeNumber} | Date: ${historyData.da.outwardBeDate}`
              : "Enter outward BE number and date, then view item-wise allocation details"}
          </DialogDescription>
        </div>

        <Button
          onClick={handleDownloadExcel}
          disabled={!historyData}
          className="bg-teal-500 hover:bg-teal-600 text-white font-semibold px-4 py-2 rounded-md flex items-center disabled:opacity-50"
        >
          <Download className="w-4 h-4 mr-2" />
          Download Excel
        </Button>
      </div>
    </DialogHeader>

    {/* BE INPUT */}
    {historyData?.da && !historyData.da.outwardBeNumber && (
      <div className="grid grid-cols-3 gap-4 p-4 border rounded-lg bg-muted/30">
        <div className="space-y-2">
          <Label>Outward BE Number</Label>
          <Input
            value={outwardBeNumber}
            onChange={(e) => setOutwardBeNumber(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Outward BE Date</Label>
          <Input
            type="date"
            value={outwardBeDate}
            onChange={(e) => setOutwardBeDate(e.target.value)}
          />
        </div>

        <div className="flex items-end">
          <Button
            onClick={handleUpdateBE}
            disabled={updateBEMutation.isPending || !outwardBeNumber || !outwardBeDate}
            className="w-full"
          >
            {updateBEMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" /> Save BE Details
              </>
            )}
          </Button>
        </div>
      </div>
    )}

    {/* TABLE AREA */}
<div className="flex-1 overflow-hidden border rounded-lg">
  <ScrollArea className="h-full w-full">
    <div className="min-w-max">
      <Table className="text-xs">
        <TableHeader className="sticky top-0 z-10 bg-background">
          <TableRow>
            <TableHead>Sr</TableHead>
            <TableHead>Code</TableHead>
            <TableHead className="w-[420px] min-w-[420px]">
              Description
            </TableHead>
            <TableHead>In BE</TableHead>
            <TableHead>BE Dt</TableHead>
            <TableHead>Job</TableHead>
            <TableHead>Inv Sr</TableHead>
            <TableHead>Inv No</TableHead>
            <TableHead>Inv Amt</TableHead>
            <TableHead>CQty</TableHead>
            <TableHead>CUQC</TableHead>
            <TableHead>SQty</TableHead>
            <TableHead>SUQC</TableHead>
            <TableHead className="text-right">Alloc</TableHead>
            <TableHead className="text-right">Bal B</TableHead>
            <TableHead className="text-right">Bal A</TableHead>

            {historyData?.da?.outwardBeNumber && (
              <>
                <TableHead>Out BE</TableHead>
                <TableHead>Out BE Dt</TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>

        <TableBody>
          {historyData?.history?.map((record: any) => (
            <TableRow key={record.id}>
              <TableCell>{record.item_sr_no|| "-"}</TableCell>
              <TableCell>{record.itemCode}</TableCell>

              <TableCell className="whitespace-normal break-words">
                {record.productDescription}
              </TableCell>

              <TableCell>{record.beNumber}</TableCell>
              <TableCell>{record.beDate}</TableCell>
              <TableCell>{record.jobNumber}</TableCell>
              <TableCell>{record.invoicesrno || "-"}</TableCell>
              <TableCell>{record.invoiceno || "-"}</TableCell>
              <TableCell>{record.invoiceamt || "-"}</TableCell>
              <TableCell>{record.cqty || "-"}</TableCell>
              <TableCell>{record.cuqc || "-"}</TableCell>
              <TableCell>{record.sqty || "-"}</TableCell>
              <TableCell>{record.suqc || "-"}</TableCell>
              <TableCell className="text-right text-blue-600 font-semibold">
                {parseFloat(record.allocatedQty).toFixed(3)}
              </TableCell>
              <TableCell className="text-right">
                {parseFloat(record.lotBalanceBefore).toFixed(3)}
              </TableCell>
              <TableCell className="text-right text-green-600 font-semibold">
                {parseFloat(record.lotBalanceAfter).toFixed(3)}
              </TableCell>

              {historyData?.da?.outwardBeNumber && (
                <>
                  <TableCell>{historyData.da.outwardBeNumber}</TableCell>
                  <TableCell>{historyData.da.outwardBeDate}</TableCell>
                </>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>

    {/* 🔥 THIS IS THE KEY LINE */}
    <ScrollBar orientation="horizontal" />
  </ScrollArea>
</div>


    {/* FOOTER */}
    <DialogFooter className="pt-4">
      <Button variant="destructive" onClick={() => setHistoryDialogOpen(false)}>
        Close
      </Button>
    </DialogFooter>

  </DialogContent>
</Dialog>

    </div>
  );
}
