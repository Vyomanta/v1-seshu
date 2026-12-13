export type CustomerTabType =
  | 'overview'
  | 'bespoke'
  | 'marketplace'
  | 'earnings'
  | 'orders'
  | 'notifications'
  | 'shopkeepers'
  | 'portfolio'
  | 'reports'
  | 'settings';

export type EarningsTimeframe = 'day' | 'week' | 'month' | 'custom';

export interface EarningsData {
  total: string;
  change: string;
  apy: string;
  payoutsCleared: string;
  breakdown: {
    appreciation: number;
    vaultYield: number;
    consignment: number;
    spreadRebates: number;
  };
  transactions: {
    id: string;
    date: string;
    asset: string;
    category: string;
    rate: string;
    amount: string;
    status: 'Cleared' | 'Processing';
  }[];
}

export type OrderFilter = 'placed' | 'received' | 'resales';
export type NotificationCategory = 'all' | 'messages' | 'orders';
