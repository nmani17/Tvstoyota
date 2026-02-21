
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Package, ChevronsUpDown, AlertCircle, Plus, Trash2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { InventoryLot } from "@shared/schema";

type PickItem = {
  inventoryLotId: string;
  concatDescription: string;
  beNumber: string;
  beDate: string;
  jobNumber: string;
  availableQty: number;
  qtyToPick: number;
  uom: string;
};

type GroupedInventory = {
  beNumber: string;
  beDate: string;
  totalAvailable: number;
  items: {
    id: string;
    jobNumber: string;
    availableQty: string;
    uom: string;
  }[];
};

export default function PickListPage() {
  const [selectedDescription, setSelectedDescription] = useState<string>("");
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const [pickItems, setPickItems] = useState<PickItem[]>([]);
  const [notes, setNotes] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: allLots = [], isLoading: lotsLoading } = useQuery<InventoryLot[]>({
    queryKey: ["/api/lots"],
    enabled: comboboxOpen || !!selectedDescription,
  });

  const createPickListMutation = useMutation({
    mutationFn: async (data: { items: any[], notes: string }) => {
      const response = await fetch("/api/picklists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to create pick list");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Success",
        description: data.message,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/lots"] });
      setPickItems([]);
      setNotes("");
      setSelectedDescription("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const uniqueDescriptions = Array.from(
    new Set(
      allLots
        .map(lot => lot.concatDescription)
        .filter(Boolean)
    )
  ).sort();

  const groupedInventory: GroupedInventory[] = selectedDescription
    ? (() => {
        const availableLots = allLots.filter(
          lot => lot.concatDescription === selectedDescription && 
                 (parseFloat(lot.remainingQty) - parseFloat(lot.reservedQty)) > 0
        );

        const grouped = availableLots.reduce((acc, lot) => {
          const beNumber = lot.beNumber || "N/A";
          if (!acc[beNumber]) {
            acc[beNumber] = {
              beNumber,
              beDate: lot.firstReceivedAt ? new Date(lot.firstReceivedAt).toISOString().split('T')[0] : "N/A",
              totalAvailable: 0,
              items: [],
            };
          }

          const availableQty = parseFloat(lot.remainingQty) - parseFloat(lot.reservedQty);
          acc[beNumber].totalAvailable += availableQty;
          acc[beNumber].items.push({
            id: lot.id,
            jobNumber: lot.jobNumber || "N/A",
            availableQty: availableQty.toFixed(3),
            uom: lot.uom || "N/A",
          });

          return acc;
        }, {} as Record<string, GroupedInventory>);

        return Object.values(grouped).sort((a, b) => {
          if (a.beDate === "N/A" && b.beDate !== "N/A") return 1;
          if (a.beDate !== "N/A" && b.beDate === "N/A") return -1;
          return new Date(a.beDate).getTime() - new Date(b.beDate).getTime();
        });
      })()
    : [];

  const totalAvailable = groupedInventory.reduce((sum, group) => sum + group.totalAvailable, 0);

  const addToPickList = (lotId: string, beNumber: string, beDate: string, jobNumber: string, availableQty: string, uom: string) => {
    const lot = allLots.find(l => l.id === lotId);
    if (!lot) return;

    const existing = pickItems.find(item => item.inventoryLotId === lotId);
    if (existing) {
      toast({
        title: "Already Added",
        description: "This item is already in the pick list",
        variant: "destructive",
      });
      return;
    }

    setPickItems([...pickItems, {
      inventoryLotId: lotId,
      concatDescription: lot.concatDescription || "",
      beNumber,
      beDate,
      jobNumber,
      availableQty: parseFloat(availableQty),
      qtyToPick: 0,
      uom,
    }]);
  };

  const updatePickQty = (lotId: string, qty: number) => {
    setPickItems(pickItems.map(item => 
      item.inventoryLotId === lotId ? { ...item, qtyToPick: qty } : item
    ));
  };

  const removeFromPickList = (lotId: string) => {
    setPickItems(pickItems.filter(item => item.inventoryLotId !== lotId));
  };

  const handleSavePickList = () => {
    const validItems = pickItems.filter(item => item.qtyToPick > 0);
    
    if (validItems.length === 0) {
      toast({
        title: "No Items to Pick",
        description: "Please add items and enter quantities to pick",
        variant: "destructive",
      });
      return;
    }

    const invalidItems = validItems.filter(item => item.qtyToPick > item.availableQty);
    if (invalidItems.length > 0) {
      toast({
        title: "Invalid Quantity",
        description: "Pick quantity cannot exceed available quantity",
        variant: "destructive",
      });
      return;
    }

    createPickListMutation.mutate({
      items: validItems.map(item => ({
        inventoryLotId: item.inventoryLotId,
        qtyToPick: item.qtyToPick,
      })),
      notes,
    });
  };

  return (
    <ScrollArea className="flex-1">
      <div className="max-w-7xl mx-auto space-y-6 p-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Create Pick List</h1>
            <p className="text-muted-foreground mt-2">
              Select items and quantities to create a new pick list
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Item Selection</CardTitle>
            <CardDescription>
              Search and select the item (Concat Description) you want to pick
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="item-select">Item (Concatenated Description)</Label>
              <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={comboboxOpen}
                    className="w-full justify-between font-normal"
                  >
                    <span className="truncate">
                      {selectedDescription || "Search items..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[700px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search items..." />
                    <CommandList>
                      <CommandEmpty>No item found.</CommandEmpty>
                      <CommandGroup>
                        {uniqueDescriptions.map((desc) => (
                          <CommandItem
                            key={desc}
                            value={desc!}
                            onSelect={(currentValue) => {
                              setSelectedDescription(
                                currentValue === selectedDescription ? "" : currentValue
                              );
                              setComboboxOpen(false);
                            }}
                          >
                            {desc}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          </CardContent>
        </Card>

        {selectedDescription && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="w-5 h-5" />
                Available Inventory - Add to Pick List
              </CardTitle>
              <CardDescription>{selectedDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[400px] w-full border rounded-md">
                <div className="min-w-max">
                  <div className="space-y-6 p-4">
                    {groupedInventory.map((group, index) => (
                      <div key={group.beNumber} className="space-y-3">
                        <div className="flex items-center justify-between bg-muted/50 p-3 rounded-lg">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">BE #{index + 1}</Badge>
                              <span className="font-semibold font-mono">{group.beNumber}</span>
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Date: {group.beDate}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-muted-foreground">Total Available</div>
                            <div className="text-xl font-bold font-mono">
                              {group.totalAvailable.toFixed(3)}
                            </div>
                          </div>
                        </div>

                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Job Number</TableHead>
                              <TableHead className="text-right">Available Qty</TableHead>
                              <TableHead>UOM</TableHead>
                              <TableHead className="text-center">Action</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {group.items.map((item) => (
                              <TableRow key={item.id}>
                                <TableCell className="font-mono">{item.jobNumber}</TableCell>
                                <TableCell className="text-right font-mono font-semibold">
                                  {item.availableQty}
                                </TableCell>
                                <TableCell>{item.uom}</TableCell>
                                <TableCell className="text-center">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => addToPickList(
                                      item.id,
                                      group.beNumber,
                                      group.beDate,
                                      item.jobNumber,
                                      item.availableQty,
                                      item.uom
                                    )}
                                  >
                                    <Plus className="w-4 h-4 mr-1" />
                                    Add
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ))}
                  </div>
                </div>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {pickItems.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Pick List Items ({pickItems.length})</span>
                <Button onClick={handleSavePickList} disabled={createPickListMutation.isPending}>
                  <Save className="w-4 h-4 mr-2" />
                  {createPickListMutation.isPending ? "Saving..." : "Save Pick List"}
                </Button>
              </CardTitle>
              <CardDescription>
                Enter the quantity to pick for each item
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="notes">Notes (Optional)</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add any notes or comments for this pick list..."
                  rows={3}
                />
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item Description</TableHead>
                    <TableHead>BE Number</TableHead>
                    <TableHead>Job Number</TableHead>
                    <TableHead className="text-right">Available Qty</TableHead>
                    <TableHead className="text-right">Qty to Pick</TableHead>
                    <TableHead>UOM</TableHead>
                    <TableHead className="text-center">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pickItems.map((item) => (
                    <TableRow key={item.inventoryLotId}>
                      <TableCell className="max-w-xs truncate">{item.concatDescription}</TableCell>
                      <TableCell className="font-mono">{item.beNumber}</TableCell>
                      <TableCell className="font-mono">{item.jobNumber}</TableCell>
                      <TableCell className="text-right font-mono">
                        {item.availableQty.toFixed(3)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          step="0.001"
                          min="0"
                          max={item.availableQty}
                          value={item.qtyToPick || ""}
                          onChange={(e) => updatePickQty(item.inventoryLotId, parseFloat(e.target.value) || 0)}
                          className="w-32 text-right font-mono"
                        />
                      </TableCell>
                      <TableCell>{item.uom}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeFromPickList(item.inventoryLotId)}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
      <ScrollBar />
    </ScrollArea>
  );
}
