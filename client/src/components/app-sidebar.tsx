import { Upload, FileText, ClipboardList, Package2, History, LogOut } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";

const menuItems = [
  {
    title: "Upload Excel",
    url: "/upload",
    icon: Upload,
    description: "Import inventory data",
  },
  {
    title: "Inventory Status",
    url: "/records",
    icon: FileText,
    description: "View stock levels",
  },
  // {
  //   title: "Pick List",
  //   url: "/picklist",
  //   icon: ClipboardList,
  //   description: "Create pick orders",
  // },
  {
    title: "Delivery Advice",
    url: "/upload-da",
    icon: Package2,
    description: "Upload DA files",
  },
  {
    title: "Item-level History",
    url: "/item-history",
    icon: History,
    description: "Track item movements",
  },
];

interface AppSidebarProps {
  onLogout?: () => void;
}

export function AppSidebar({ onLogout }: AppSidebarProps) {
  const [location] = useLocation();

  return (
    <Sidebar
      className="
         border-r border-sidebar-border
    bg-sidebar"
    >
      <SidebarHeader
        className="
          border-b border-sidebar-border/50
    px-6 py-5
    bg-sidebar
    backdrop-blur-sm
        "
      >
        <div className="flex items-center gap-3">
          <div
            className="
              flex h-10 w-10 items-center justify-center 
              rounded-md 
              bg-gradient-to-br from-primary to-primary/80 
              shadow-md
            "
          >
            <Package2 className="h-5 w-5 text-primary-foreground" />
          </div>

          <div>
            <h2 className="text-base font-bold tracking-tight">
              TVS Toyota Tsusho Supply Chain Solutions
            </h2>
            <p className="text-[14px] block text-primary">Logiflow</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-3 py-4">
        <SidebarGroup>
          <SidebarGroupLabel
            className="
             px-3 py-4 bg-sidebar text-sidebar-foreground
            "
          >
            Dashboard
          </SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu className="flex flex-col gap-1.5">
              {menuItems.map((item) => {
                const active = location === item.url;

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      className={`
                     group flex items-center gap-3
    px-3 py-5
    rounded-[6px]
    border border-transparent
    transition-all duration-150

    hover-elevate
    active-elevate

    data-[active=true]:bg-primary
    data-[active=true]:text-primary-foreground
    data-[active=true]:border-primary/60
    data-[active=true]:shadow-sm
                      `}
                    >
                      <Link
                        href={item.url}
                        className="flex items-center gap-3 w-full"
                      >
                        <item.icon className="h-[18px] w-[18px]" />

                        <div className="flex flex-col min-w-0">
                          <span className="text-[13px] font-semibold truncate">
                            {item.title}
                          </span>
                          <span className="text-[11px] opacity-70 truncate group-data-[active=true]:opacity-85">
                            {item.description}
                          </span>
                        </div>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

     <SidebarFooter className="px-3 py-4 border-t border-sidebar-border/50 bg-sidebar space-y-3">
  {/* Powered By */}
  <p className="text-[10px] uppercase tracking-widest text-muted-foreground pl-[25px]">
    Powered by{" "}
    <span className="font-semibold text-[#7ED957]">
      Version Tech
    </span>
  </p>

  {/* Logout Button */}
  <Button
    variant="ghost"
    className="
      w-full justify-start gap-3
      text-destructive
      hover:text-destructive-foreground
      hover:bg-destructive
    "
    onClick={onLogout}
    data-testid="button-logout"
  >
    <LogOut className="h-4 w-4" />
    <span>Logout</span>
  </Button>
</SidebarFooter>

    </Sidebar>
  );
}
