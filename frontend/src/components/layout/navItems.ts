import {
  Calculator,
  CalendarClock,
  CreditCard,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Receipt,
  Settings,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** shown in the bottom bar on phones (the rest live under "เพิ่มเติม") */
  primary?: boolean;
  end?: boolean;
}

// The 11 menus of the requirement (section 15).
export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "ภาพรวม", icon: LayoutDashboard, primary: true, end: true },
  { to: "/transactions", label: "รายการ", icon: Receipt, primary: true },
  { to: "/income", label: "รายรับ", icon: Wallet },
  { to: "/expenses", label: "รายจ่ายประจำ", icon: CalendarClock },
  { to: "/credit-cards", label: "บัตรเครดิต", icon: CreditCard, primary: true },
  { to: "/installments", label: "ผ่อนชำระ", icon: Calculator },
  { to: "/forecast", label: "พยากรณ์เงินสด", icon: TrendingUp, primary: true },
  { to: "/what-if", label: "จำลองสถานการณ์", icon: FlaskConical },
  { to: "/savings", label: "เป้าหมายออม", icon: Target },
  { to: "/reports", label: "รายงาน", icon: FileText },
  { to: "/settings", label: "ตั้งค่า", icon: Settings },
];
