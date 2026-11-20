export interface NavItem {
  to: string;
  label: string;
  icon: string;
  /** shown in the bottom bar on phones (the rest live under "เพิ่มเติม") */
  primary?: boolean;
  end?: boolean;
}

// The 11 menus of the requirement (section 15). Emoji icons are temporary (swapped for SVG at UI review).
export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "ภาพรวม", icon: "🏠", primary: true, end: true },
  { to: "/transactions", label: "รายการ", icon: "🧾", primary: true },
  { to: "/income", label: "รายรับ", icon: "💰" },
  { to: "/expenses", label: "รายจ่ายประจำ", icon: "📅" },
  { to: "/credit-cards", label: "บัตรเครดิต", icon: "💳", primary: true },
  { to: "/installments", label: "ผ่อนชำระ", icon: "🧮" },
  { to: "/forecast", label: "พยากรณ์เงินสด", icon: "📈", primary: true },
  { to: "/what-if", label: "จำลองสถานการณ์", icon: "🔮" },
  { to: "/savings", label: "เป้าหมายออม", icon: "🎯" },
  { to: "/reports", label: "รายงาน", icon: "📊" },
  { to: "/settings", label: "ตั้งค่า", icon: "⚙️" },
];
