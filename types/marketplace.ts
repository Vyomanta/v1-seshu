export type DiamondShape =
  | 'Round Brilliant'
  | 'Cushion'
  | 'Emerald'
  | 'Radiant'
  | 'Oval'
  | 'Pear'
  | 'Marquise'
  | 'Asscher';

export type ProductStatus = 'pending_approval' | 'approved' | 'rejected' | 'sold';

export type SellerType = 'shopkeeper' | 'customer';

export interface MarketplaceProduct {
  id: string;
  name: string;
  shape: DiamondShape;
  carats: string;
  caratsNum: number;
  colorClarity: string;
  cert: string;
  price: string;
  priceNum: number;
  shopkeeperId: string;
  shopkeeperName: string;
  location: string;
  submittedAt: string;
  approvedAt?: string;
  status: ProductStatus;
  rejectionReason?: string;
  description: string;
  laserInscription?: string;
  symmetry?: string;
  fluorescence?: string;
  sellerType?: SellerType;
  sellerName?: string;
  originalOrderId?: string;
  isCollectorResale?: boolean;
}

export interface BoutiqueBuybackRecord {
  id: string;
  orderId: string;
  solitaireName: string;
  shape: string;
  carats: string;
  cert: string;
  shopkeeperId: string;
  shopkeeperName: string;
  originalAcquisitionPrice: string;
  buybackPrice: string;
  timestamp: string;
  status: 'settled';
}

