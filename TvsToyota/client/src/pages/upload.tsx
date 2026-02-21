import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import type { UploadRecord } from "@shared/schema";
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

export default function UploadPage() {
  const [fileType, setFileType] = useState<"Z" | "T" | "">("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const { toast } = useToast();

  const { data: records = [], isLoading } = useQuery<UploadRecord[]>({
    queryKey: ["/api/records"],
  });

  const uploadMutation = useMutation({
    mutationFn: async (data: { file: File; fileType: string }) => {
      const formData = new FormData();
      formData.append("file", data.file);
      formData.append("fileType", data.fileType);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Upload failed");
      }

      return response.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: "Upload Successful",
        description: `Successfully uploaded ${data.recordsCreated} records to the database.`,
      });
      setSelectedFile(null);
      setFileType("");
      const fileInput = document.getElementById(
        "file-input",
      ) as HTMLInputElement;
      if (fileInput) fileInput.value = "";
      queryClient.invalidateQueries({ queryKey: ["/api/records"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload Failed",
        description:
          error.message || "Failed to upload file. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (
        file.type ===
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        file.type === "application/vnd.ms-excel" ||
        file.name.endsWith(".xlsx") ||
        file.name.endsWith(".xls")
      ) {
        setSelectedFile(file);
      } else {
        toast({
          title: "Invalid File Type",
          description: "Please select a valid Excel file (.xlsx or .xls)",
          variant: "destructive",
        });
      }
    }
  };

  const handleUpload = () => {
    if (!selectedFile) {
      toast({
        title: "No File Selected",
        description: "Please select an Excel file to upload.",
        variant: "destructive",
      });
      return;
    }

    if (!fileType) {
      toast({
        title: "File Type Required",
        description: "Please select either Z or T file type.",
        variant: "destructive",
      });
      return;
    }

    uploadMutation.mutate({ file: selectedFile, fileType });
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-background to-muted/20">
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Header Section */}
        <div className="space-y-2">
          <h1 className="text-4xl font-bold tracking-tight text-foreground">
            Upload Inventory Data
          </h1>
          <p className="text-lg text-muted-foreground">
            Import Excel files to manage your inventory records
          </p>
        </div>

        {/* Upload Card */}
        <Card className="border-2 shadow-lg max-w-7xl h-[520px] overflow-hidden">
          <CardHeader className="border-b bg-card/50 backdrop-blur-sm pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Upload className="h-5 w-5 text-primary" />
              File Upload
            </CardTitle>
            <CardDescription className="text-sm">
              Select the file type and upload your Excel file
            </CardDescription>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {/* File Type Selection */}
            <div className="space-y-4">
              <Label className="text-base font-semibold flex items-center gap-2">
                File Type <span className="text-destructive">*</span>
              </Label>

              <RadioGroup
                value={fileType}
                onValueChange={(v) => setFileType(v as "Z" | "T")}
                className="grid grid-cols-2 gap-4"
              >
                <div className="flex items-center space-x-3 p-4 rounded-lg border-2 border-border hover:border-primary transition-colors cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <RadioGroupItem value="Z" id="type-z" />
                  <Label htmlFor="type-z" className="cursor-pointer flex-1">
                    <div className="font-semibold">Type Z</div>
                    <div className="text-xs text-muted-foreground">
                      Inward Records
                    </div>
                  </Label>
                </div>

                <div className="flex items-center space-x-3 p-4 rounded-lg border-2 border-border hover:border-primary transition-colors cursor-pointer has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <RadioGroupItem value="T" id="type-t" />
                  <Label htmlFor="type-t" className="cursor-pointer flex-1">
                    <div className="font-semibold">Type T</div>
                    <div className="text-xs text-muted-foreground">
                      Outward Records
                    </div>
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {/* File Drop Zone */}
            <div className="space-y-3">
              <div
                className={`relative border-2 border-dashed rounded-xl p-6 transition-all ${
                  selectedFile
                    ? "border-primary bg-primary/5 shadow-inner"
                    : "border-muted-foreground/30 hover:border-primary/40 hover:bg-muted/30"
                }`}
              >
                {selectedFile ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="p-2.5 bg-primary/10 rounded-full">
                      <CheckCircle2 className="h-10 w-10 text-primary" />
                    </div>

                    <div className="text-center space-y-1">
                      <p className="font-semibold text-base">
                        {selectedFile.name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {(selectedFile.size / 1024).toFixed(2)} KB
                      </p>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedFile(null);
                        const i = document.getElementById(
                          "file-input",
                        ) as HTMLInputElement;
                        if (i) i.value = "";
                      }}
                    >
                      Remove File
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col items-center gap-2.5">
                      <FileSpreadsheet className="h-12 w-12 text-muted-foreground" />
                      <div className="text-center space-y-1">
                        <p className="text-base font-semibold">
                          Click to upload or drag & drop
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Excel files (.xlsx, .xls)
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <input
                id="file-input"
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
              />

              {!selectedFile && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => document.getElementById("file-input")?.click()}
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Select File
                </Button>
              )}
            </div>

            {/* Upload Button */}
            <Button
              className="w-full"
              onClick={handleUpload}
              disabled={!selectedFile || !fileType || uploadMutation.isPending}
            >
              {uploadMutation.isPending ? (
                <>
                  <div className="h-4 w-4 mr-2 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Upload and Store Data
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Records Table */}
        <Card className="border-2 shadow-lg">
          <CardHeader className="border-b bg-card/50 backdrop-blur-sm">
            <CardTitle className="text-xl flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              Uploaded Records
            </CardTitle>
            <CardDescription className="text-base">
              All uploaded data stored in your database
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading ? (
              <div className="text-center py-16 text-muted-foreground">
                <div className="inline-block h-8 w-8 border-4 border-current border-t-transparent rounded-full animate-spin mb-4" />
                <p>Loading records...</p>
              </div>
            ) : records.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <AlertCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg">No records found</p>
                <p className="text-sm mt-2">
                  Upload an Excel file to get started
                </p>
              </div>
            ) : (
              <div className="m-6">
                <div className="rounded-lg border overflow-hidden">
                  <div className="h-[600px] w-full overflow-y-auto overflow-x-auto">
                    <div className="min-w-max">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              Type
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              Job Number
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              Item Sr.No
                            </TableHead>
                            <TableHead className="sticky top-0 z-0 bg-background border-b font-semibold min-w-[300px]">
                              Description
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              HSN
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold text-right">
                              Qty
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              UOM
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold text-right">
                              Amount
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              Country
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold min-w-[200px]">
                              Importer
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold min-w-[200px]">
                              Supplier
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              BE Number
                            </TableHead>
                            <TableHead className="sticky top-0 z-20 bg-background border-b font-semibold">
                              BE Date
                            </TableHead>
                          </TableRow>
                        </TableHeader>

                        <TableBody>
                          {records.map((r) => (
                            <TableRow key={r.id} className="hover:bg-muted/50">
                              <TableCell>
                                <Badge
                                  variant={
                                    r.fileType === "Z" ? "default" : "secondary"
                                  }
                                >
                                  {r.fileType}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-mono text-sm">
                                {r.jobNumber || "-"}
                              </TableCell>
                              <TableCell className="font-mono text-sm">
                                {r.itemSrNo || "-"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {r.concatDescription || "-"}
                              </TableCell>
                              <TableCell className="font-mono text-sm">
                                {r.hsn || "-"}
                              </TableCell>
                              <TableCell className="text-right font-mono text-sm">
                                {r.qty || "-"}
                              </TableCell>
                              <TableCell>{r.uom || "-"}</TableCell>
                              <TableCell className="text-right font-mono text-sm">
                                {r.amount || "-"}
                              </TableCell>
                              <TableCell>{r.countryOfOrigin || "-"}</TableCell>
                              <TableCell className="text-sm">
                                {r.importerName || "-"}
                              </TableCell>
                              <TableCell className="text-sm">
                                {r.invSupplierName || "-"}
                              </TableCell>
                              <TableCell className="font-mono text-sm">
                                {r.beNumber || "-"}
                              </TableCell>
                              <TableCell>{r.beDate || "-"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
