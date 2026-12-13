import {
  BoutiqueBuyback,
  DiamondAsset,
  Organization,
  RetailListing,
  RetailOrder,
  OrderTrackingEvent,
  User,
  VaultDepository,
  WholesaleBid,
  WholesaleListing,
  WholesaleOrder,
} from '@prisma/client';
import {
  centsToDollarsNumber,
  decimalToNumber,
  formatCarats,
  formatDateShort,
  formatUsdFromCents,
  shapeToLabel,
} from './format';

/**
 * STRICT SERIALIZATION BOUNDARY
 *
 * Every role receives explicitly whitelisted fields so sensitive cross-tier data
 * (boutiqueCostCents, margin, Customer PII, Trader identities) can NEVER leak.
 */

export type RetailListingWithRelations = RetailListing & {
  asset: DiamondAsset & {
    depository: VaultDepository | null;
    originBoutique: Pick<Organization, 'id' | 'code' | 'name'> | null;
  };
  sellerOrg: Pick<Organization, 'id' | 'code' | 'name'> | null;
  sellerUser: Pick<User, 'id' | 'collectorAlias'> | null; // NEVER select fullName/email here!
};

/**
 * Public / Customer-facing Retail Marketplace Listing DTO.
 * - Strips boutiqueCostCents and wholesale origin completely.
 * - Masks collector resale seller to collectorAlias + origin boutique name.
 */
export function serializeRetailListingPublic(listing: RetailListingWithRelations) {
  const isCollectorResale = listing.channel === 'COLLECTOR_RESALE';
  const originMaison =
    listing.asset.originBoutique?.name ??
    listing.sellerOrg?.name ??
    'Lumière Certified Maison';

  return {
    id: listing.id,
    referenceCode: listing.referenceCode,
    assetId: listing.assetId,
    name: listing.asset.name,
    shape: shapeToLabel(listing.asset.shape),
    shapeEnum: listing.asset.shape,
    carats: formatCarats(listing.asset.carats),
    caratsNum: decimalToNumber(listing.asset.carats),
    colorClarity: `${listing.asset.colorGrade} / ${listing.asset.clarityGrade}`,
    colorGrade: listing.asset.colorGrade,
    clarityGrade: listing.asset.clarityGrade,
    cert: `${listing.asset.certLab} #${listing.asset.certNumber}`,
    price: formatUsdFromCents(listing.askingPriceCents),
    priceCents: listing.askingPriceCents.toString(),
    priceNum: centsToDollarsNumber(listing.askingPriceCents),
    channel: listing.channel,
    isCollectorResale,
    // For boutique listings: show salon name. For peer resale: show anonymized handle + provenance cleanly (no double-prefix!)
    offeredByLabel: isCollectorResale
      ? listing.sellerUser?.collectorAlias ?? 'Verified Private Collector'
      : originMaison,
    provenanceSalon: originMaison,
    location: listing.asset.depository?.name ?? 'Geneva Freeport Vault #A4',
    symmetry: listing.asset.symmetry ?? 'Excellent',
    fluorescence: listing.asset.fluorescence ?? 'None',
    laserInscription: listing.asset.laserInscription,
    description: listing.sellerNote || listing.asset.description || '',
    status: listing.status,
    submittedAt: formatDateShort(listing.submittedAt),
    approvedAt: listing.reviewedAt ? formatDateShort(listing.reviewedAt) : undefined,
    rejectionReason: listing.rejectionReason ?? undefined,
  };
}

/**
 * Shopkeeper-private Showroom Inventory DTO.
 * Includes boutiqueCostCents and computed retail margin — strictly for the owning Shopkeeper org!
 */
export function serializeShopkeeperInventoryItem(
  asset: DiamondAsset & {
    depository: VaultDepository | null;
    retailListings: Pick<RetailListing, 'id' | 'askingPriceCents' | 'status'>[];
    _count?: { wholesaleOrders: number; buybacks: number };
  }
) {
  const activeListing = asset.retailListings[0] ?? null;
  const costCents = asset.boutiqueCostCents ?? 0n;
  const retailCents = activeListing?.askingPriceCents ?? (costCents > 0n ? (costCents * 140n) / 100n : 0n);
  const marginPct =
    costCents > 0n && retailCents > 0n
      ? (((Number(retailCents - costCents)) / Number(costCents)) * 100).toFixed(1)
      : '0.0';

  const sourceChannel: 'TRADER_WHOLESALE' | 'CLIENT_BUYBACK' | 'SALON_DIRECT' =
    (asset._count?.wholesaleOrders ?? 0) > 0 || asset.sku.startsWith('TRD-')
      ? 'TRADER_WHOLESALE'
      : (asset._count?.buybacks ?? 0) > 0
      ? 'CLIENT_BUYBACK'
      : 'SALON_DIRECT';

  return {
    id: asset.id,
    sku: asset.sku,
    name: asset.name,
    category: asset.category,
    shape: shapeToLabel(asset.shape),
    carats: formatCarats(asset.carats),
    caratsNum: decimalToNumber(asset.carats),
    cut: `${shapeToLabel(asset.shape)} ${asset.colorGrade}-${asset.clarityGrade}`,
    colorGrade: asset.colorGrade,
    clarityGrade: asset.clarityGrade,
    cert: `${asset.certLab} #${asset.certNumber}`,
    location: asset.depository?.name ?? 'Geneva Freeport Vault #A4',
    custodyStatus: asset.custodyStatus,
    sourceChannel,
    cost: costCents > 0n ? formatUsdFromCents(costCents) : '—',
    costCents: costCents.toString(),
    retail: retailCents > 0n ? formatUsdFromCents(retailCents) : '—',
    retailCents: retailCents.toString(),
    margin: `${marginPct}%`,
    activeListingId: activeListing?.id ?? null,
    activeListingStatus: activeListing?.status ?? null,
  };
}

/**
 * Tier-1 Wholesale Listing DTO (Trader & Shopkeeper only; zero customer fields exist).
 */
export function serializeWholesaleListing(
  listing: WholesaleListing & {
    asset: DiamondAsset & { depository: VaultDepository | null };
    traderOrg: Pick<Organization, 'id' | 'code' | 'name' | 'location' | 'badge'>;
    _count?: { bids: number };
  }
) {
  return {
    id: listing.id,
    referenceCode: listing.referenceCode,
    assetId: listing.assetId,
    sku: listing.asset.sku,
    name: listing.asset.name,
    category: listing.asset.category,
    shape: shapeToLabel(listing.asset.shape),
    shapeEnum: listing.asset.shape,
    carats: formatCarats(listing.asset.carats),
    caratsNum: decimalToNumber(listing.asset.carats),
    color: listing.asset.colorGrade,
    clarity: listing.asset.clarityGrade,
    cert: `${listing.asset.certLab} #${listing.asset.certNumber}`,
    location: listing.asset.depository?.name ?? 'Geneva Freeport Vault #A4',
    askingPrice: formatUsdFromCents(listing.askingPriceCents),
    askingPriceCents: listing.askingPriceCents.toString(),
    pricePerCarat: formatUsdFromCents(listing.pricePerCaratCents),
    rapaportSpreadBps: listing.rapaportSpreadBps,
    status: listing.status,
    published: listing.status === 'PUBLISHED',
    traderOrg: listing.traderOrg,
    pendingBidsCount: listing._count?.bids ?? 0,
    publishedAt: listing.publishedAt ? formatDateShort(listing.publishedAt) : null,
  };
}

/**
 * Tier-1 Wholesale Bid DTO (Trader & Shopkeeper only).
 */
export function serializeWholesaleBid(
  bid: WholesaleBid & {
    listing: WholesaleListing & {
      asset: Pick<DiamondAsset, 'name' | 'carats' | 'certLab' | 'certNumber'>;
      traderOrg: Pick<Organization, 'id' | 'name' | 'location'>;
    };
    buyerOrg: Pick<Organization, 'id' | 'name' | 'location' | 'badge'>;
  }
) {
  const carats = decimalToNumber(bid.listing.asset.carats) || 1;
  const offerPerCt = BigInt(Math.round(Number(bid.offeredPriceCents) / carats));
  const askPerCt = BigInt(Math.round(Number(bid.listing.askingPriceCents) / carats));

  return {
    id: bid.id,
    referenceCode: bid.referenceCode,
    listingId: bid.listingId,
    lotReference: bid.listing.referenceCode,
    lotName: bid.listing.asset.name,
    carats: formatCarats(bid.listing.asset.carats),
    buyerOrgId: bid.buyerOrg.id,
    buyerName: bid.buyerOrg.name,
    buyerType: bid.buyerOrg.badge ?? bid.buyerOrg.location,
    traderOrgId: bid.listing.traderOrg.id,
    traderName: bid.listing.traderOrg.name,
    offeredPrice: `${formatUsdFromCents(offerPerCt)} / ct (${formatUsdFromCents(bid.offeredPriceCents)})`,
    offeredPriceCents: bid.offeredPriceCents.toString(),
    askingPrice: `${formatUsdFromCents(askPerCt)} / ct (${formatUsdFromCents(bid.listing.askingPriceCents)})`,
    askingPriceCents: bid.listing.askingPriceCents.toString(),
    counterPrice: bid.counterPriceCents ? formatUsdFromCents(bid.counterPriceCents) : null,
    counterPriceCents: bid.counterPriceCents?.toString() ?? null,
    note: bid.note,
    status: bid.status,
    createdAt: formatDateShort(bid.createdAt),
  };
}

/**
 * Tier-1 Wholesale Order DTO (Trader & Shopkeeper only — strictly B2B org counterparties).
 */
export function serializeWholesaleOrder(
  order: WholesaleOrder & {
    asset: Pick<DiamondAsset, 'name' | 'carats' | 'shape' | 'certLab' | 'certNumber'>;
    sellerOrg: Pick<Organization, 'id' | 'name' | 'location'>;
    buyerOrg: Pick<Organization, 'id' | 'name' | 'location'>;
  },
  viewerOrgId: string | null
) {
  const isIncomingForViewer = viewerOrgId ? order.sellerOrgId === viewerOrgId : false;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    direction: isIncomingForViewer ? 'incoming' : 'outgoing',
    sellerOrg: order.sellerOrg,
    buyerOrg: order.buyerOrg,
    counterpartyName: isIncomingForViewer ? order.buyerOrg.name : order.sellerOrg.name,
    details: `${formatCarats(order.asset.carats)} ${order.asset.name} (${order.asset.certLab} #${order.asset.certNumber})`,
    amount: formatUsdFromCents(order.amountCents),
    amountCents: order.amountCents.toString(),
    usedMemoCredit: order.usedMemoCredit,
    status: order.status,
    courierName: order.courierName,
    trackingCode: order.trackingCode,
    date: formatDateShort(order.createdAt),
  };
}

/**
 * Customer / Shopkeeper B2C Retail Order DTO.
 * Never exposed to Traders.
 */
export function serializeRetailOrder(
  order: RetailOrder & {
    asset: DiamondAsset & {
      depository: VaultDepository | null;
      originBoutique: Pick<Organization, 'id' | 'name'> | null;
    };
    buyerUser: Pick<User, 'id' | 'fullName' | 'collectorAlias'>;
    sellerOrg: Pick<Organization, 'id' | 'name'> | null;
    sellerUser: Pick<User, 'id' | 'collectorAlias'> | null;
    trackingEvents: OrderTrackingEvent[];
    buyback: BoutiqueBuyback | null;
  },
  options: { includeBuyerName: boolean; activeResaleListing?: Pick<RetailListing, 'id' | 'status' | 'askingPriceCents'> | null }
) {
  const stepOrder = [
    'ORDER_PLACED',
    'VAULT_VERIFICATION',
    'SHIPPED_ARMORED',
    'OUT_FOR_DELIVERY',
    'DELIVERED_CUSTODY',
  ] as const;

  const currentIdx = Math.max(
    0,
    stepOrder.indexOf(order.status as (typeof stepOrder)[number])
  );

  const eventMap = new Map(order.trackingEvents.map((e) => [e.stage, e]));

  const defaultSteps: Array<{ stage: (typeof stepOrder)[number]; label: string; desc: string }> = [
    { stage: 'ORDER_PLACED', label: 'Order Placed', desc: 'Escrow payment locked in Swiss bonded depository.' },
    { stage: 'VAULT_VERIFICATION', label: 'Vault Verification', desc: 'Microscopic GIA laser inscription & optical Raman spectrum verified.' },
    { stage: 'SHIPPED_ARMORED', label: 'Shipped (Armored Transit)', desc: 'High-security armored convoy dispatched under diplomatic seal.' },
    { stage: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', desc: 'Final armored escort to Swiss Cantonal Depository.' },
    { stage: 'DELIVERED_CUSTODY', label: 'Vault Custody Handover', desc: 'Biometric custody pass issued to your vault portfolio.' },
  ];

  const steps = defaultSteps.map((s, idx) => {
    const recorded = eventMap.get(s.stage);
    const status =
      order.status === 'CANCELLED'
        ? idx === 0
          ? 'completed'
          : 'upcoming'
        : order.status === 'DELIVERED_CUSTODY' || idx < currentIdx
        ? 'completed'
        : idx === currentIdx
        ? 'active'
        : 'upcoming';
    return {
      stage: s.stage,
      label: recorded?.label ?? s.label,
      description: recorded?.description ?? s.desc,
      timestamp: recorded ? formatDateShort(recorded.recordedAt) : undefined,
      status,
    };
  });

  // Derive resale status cleanly from authoritative DB state
  let resaleStatus: 'in_vault' | 'listed_on_marketplace' | 'pending_approval' | 'resold_to_shopkeeper' | 'sold_on_marketplace' =
    'in_vault';
  if (order.buyback) {
    resaleStatus = 'resold_to_shopkeeper';
  } else if (options.activeResaleListing) {
    if (options.activeResaleListing.status === 'APPROVED') resaleStatus = 'listed_on_marketplace';
    else if (options.activeResaleListing.status === 'PENDING_APPROVAL') resaleStatus = 'pending_approval';
    else if (options.activeResaleListing.status === 'SOLD') resaleStatus = 'sold_on_marketplace';
  }

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    assetId: order.assetId,
    date: formatDateShort(order.createdAt),
    deliveredDate: order.deliveredAt ? formatDateShort(order.deliveredAt) : null,
    itemName: order.asset.name,
    cert: `${order.asset.certLab} #${order.asset.certNumber}`,
    shape: shapeToLabel(order.asset.shape),
    carats: formatCarats(order.asset.carats),
    colorClarity: `${order.asset.colorGrade} / ${order.asset.clarityGrade}`,
    price: formatUsdFromCents(order.priceCents),
    priceCents: order.priceCents.toString(),
    shopkeeperId: order.sellerOrg?.id ?? order.asset.originBoutique?.id ?? null,
    shopkeeperName:
      order.sellerOrg?.name ??
      order.asset.originBoutique?.name ??
      order.sellerUser?.collectorAlias ??
      'Verified Private Collector',
    buyerName: options.includeBuyerName
      ? order.buyerUser.fullName
      : order.buyerUser.collectorAlias ?? 'Verified Collector',
    location: order.asset.depository?.name ?? 'Geneva Freeport Vault #A4',
    vaultReceipt: order.vaultReceiptRef ?? order.asset.vaultReceiptRef ?? null,
    deliveryPreference: order.deliveryPreference,
    courier: order.courierName ?? 'Ferrari Armored Transit',
    trackingCode: order.trackingCode ?? `FER-${order.orderNumber}`,
    estDelivery: order.estDeliveryAt ? formatDateShort(order.estDeliveryAt) : 'Within 48h • Swiss Freeport Vault',
    insuranceVal: order.insuranceValueCents
      ? `${formatUsdFromCents(order.insuranceValueCents)} (Lloyds Insured)`
      : `${formatUsdFromCents(order.priceCents)} (Lloyds Insured)`,
    status: order.status,
    isCancelled: order.status === 'CANCELLED',
    deliveryStatus: order.status === 'DELIVERED_CUSTODY' ? 'received' : 'yet_to_receive',
    currentStepIndex: currentIdx,
    steps,
    resaleStatus,
    marketplaceListingId: options.activeResaleListing?.id ?? null,
    resalePrice: order.buyback
      ? formatUsdFromCents(order.buyback.payoutCents)
      : options.activeResaleListing
      ? formatUsdFromCents(options.activeResaleListing.askingPriceCents)
      : null,
    buybackEligible:
      order.status === 'DELIVERED_CUSTODY' &&
      !order.buyback &&
      !options.activeResaleListing &&
      Boolean(order.asset.originBoutiqueId) &&
      order.asset.custodyStatus === 'CUSTOMER_VAULT',
    buybackPayoutPreview: formatUsdFromCents((order.priceCents * 9600n) / 10000n),
    buybackDate: order.buyback ? formatDateShort(order.buyback.settledAt) : null,
  };
}

export function serializeBuybackRecord(
  bb: BoutiqueBuyback & {
    originalOrder: Pick<RetailOrder, 'orderNumber'>;
    asset: Pick<DiamondAsset, 'name' | 'shape' | 'carats' | 'certLab' | 'certNumber'>;
    shopkeeperOrg: Pick<Organization, 'id' | 'code' | 'name'>;
  }
) {
  return {
    id: bb.id,
    referenceCode: bb.referenceCode,
    orderId: bb.originalOrder.orderNumber,
    solitaireName: bb.asset.name,
    shape: shapeToLabel(bb.asset.shape),
    carats: formatCarats(bb.asset.carats),
    cert: `${bb.asset.certLab} #${bb.asset.certNumber}`,
    shopkeeperId: bb.shopkeeperOrg.code,
    shopkeeperName: bb.shopkeeperOrg.name,
    originalAcquisitionPrice: formatUsdFromCents(bb.originalPriceCents),
    buybackPrice: formatUsdFromCents(bb.payoutCents),
    payoutCents: bb.payoutCents.toString(),
    ratePct: `${(bb.buybackRateBps / 100).toFixed(0)}%`,
    timestamp: formatDateShort(bb.settledAt),
    status: bb.status,
  };
}
