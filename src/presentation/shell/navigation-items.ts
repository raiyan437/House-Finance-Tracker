import {
  CreditCard,
  HandCoins,
  House,
  LayoutDashboard,
  ReceiptText,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavigationItem {
  readonly label: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly isActive: (pathname: string) => boolean;
}

const personalNavigationItem: NavigationItem = {
  label: "Personal",
  href: "/personal",
  icon: Wallet,
  isActive: (pathname) => pathname === "/personal",
};

const cardsNavigationItem: NavigationItem = {
  label: "Cards",
  href: "/cards",
  icon: CreditCard,
  isActive: (pathname) => pathname.startsWith("/cards"),
};

const householdNavigationItem: NavigationItem = {
  label: "Household",
  href: "/household",
  icon: House,
  isActive: (pathname) => pathname.startsWith("/household"),
};

export const desktopNavigationItems: readonly NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    isActive: (pathname) => pathname === "/dashboard",
  },
  {
    label: "Expenses",
    href: "/expenses",
    icon: ReceiptText,
    isActive: (pathname) => pathname.startsWith("/expenses"),
  },
  {
    label: "Settlements",
    href: "/settlements",
    icon: HandCoins,
    isActive: (pathname) => pathname.startsWith("/settlements"),
  },
  personalNavigationItem,
  cardsNavigationItem,
  householdNavigationItem,
] as const;

export const moreNavigationItems: readonly NavigationItem[] = [
  personalNavigationItem,
  cardsNavigationItem,
  householdNavigationItem,
  {
    label: "Profile",
    href: "/profile",
    icon: UserRound,
    isActive: (pathname) => pathname.startsWith("/profile"),
  },
] as const;

export function visibleNavigationItems(items: readonly NavigationItem[], personalAvailable: boolean) {
  return personalAvailable ? items : items.filter((item) => item !== personalNavigationItem);
}
