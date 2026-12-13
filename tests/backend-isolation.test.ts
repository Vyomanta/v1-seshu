import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import { AuthContext } from '@/lib/server/auth';
import { prisma } from '@/lib/server/db';
import { AppError } from '@/lib/server/errors';
import {
  acquireMarketplaceListing,
  approveRetailListing,
  listApprovedMarketplaceListings,
} from '@/lib/server/services/marketplace.service';
import {
  advanceShopkeeperOrderTracking,
  getShopkeeperOverview,
  submitShopkeeperRetailListing,
} from '@/lib/server/services/shopkeeper.service';
import {
  cancelCustomerOrder,
  delistCollectorPeerResale,
  executeBoutiqueBuyback,
  getCustomerOverview,
  listCustomerConnectedShopkeepers,
  listCustomerOrders,
  submitCollectorPeerResale,
} from '@/lib/server/services/customer.service';
import {
  createTraderInventoryItem,
  getTraderOverview,
  listMemoCreditLines,
  listWholesaleBids,
  listWholesaleExchangeListings,
  listWholesaleOrders,
  placeWholesaleBid,
  respondToWholesaleBid,
  updateWholesaleOrderStatus,
} from '@/lib/server/services/wholesale.service';
import {
  escalateChatThreadDispute,
  getChatThreadMessages,
  openOrGetChatThread,
  listChatThreads,
  sendChatMessage,
} from '@/lib/server/services/chat.service';
import {
  confirmRetailOrderVaultHandover,
  getAdminOverview,
  onboardPartnerOrganization,
} from '@/lib/server/services/admin.service';

async function loadAuthCtx(email: string): Promise<AuthContext> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email },
    include: { organization: true },
  });
  return {
    sessionId: `test-session-${user.id}`,
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    collectorAlias: user.collectorAlias,
    role: user.role,
    kycStatus: user.kycStatus,
    organizationId: user.organizationId,
    organizationName: user.organization?.name ?? null,
    organizationCode: user.organization?.code ?? null,
    organizationType: user.organization?.type ?? null,
  };
}

async function expectForbidden(promise: Promise<unknown>) {
  try {
    await promise;
    expect.fail('Expected 403 FORBIDDEN AppError but resolved');
  } catch (err) {
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).status).toBe(403);
  }
}

describe('LUMIÈRE Multi-Tier Privacy Walls, RBAC & Transactional Integrity', () => {
  let adminCtx: AuthContext;
  let trader1Ctx: AuthContext;
  let trader2Ctx: AuthContext;
  let shop1Ctx: AuthContext; // Salon Vendôme Privé
  let shop2Ctx: AuthContext; // Graff Privé London
  let customer1Ctx: AuthContext; // Lord Sterling
  let customer2Ctx: AuthContext; // Lady Eleonore Dupont

  beforeAll(async () => {
    execSync('npx tsx prisma/seed.ts', { stdio: 'inherit' });
    [adminCtx, trader1Ctx, trader2Ctx, shop1Ctx, shop2Ctx, customer1Ctx, customer2Ctx] =
      await Promise.all([
        loadAuthCtx('admin@lumiere.swiss'),
        loadAuthCtx('trader@lumiere.exchange'),
        loadAuthCtx('trader2@lumiere.exchange'),
        loadAuthCtx('boutique@lumiere.paris'),
        loadAuthCtx('graff@lumiere.uk'),
        loadAuthCtx('collector@lumiere.ch'),
        loadAuthCtx('collector2@lumiere.ch'),
      ]);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Wall 1: Trader <-> Customer Hard Isolation', () => {
    it('blocks Traders from accessing the Retail Marketplace, Customer, Shopkeeper, and Admin APIs', async () => {
      await expectForbidden(listApprovedMarketplaceListings(trader1Ctx, {}));
      await expectForbidden(getCustomerOverview(trader1Ctx));
      await expectForbidden(listCustomerOrders(trader1Ctx));
      await expectForbidden(getShopkeeperOverview(trader1Ctx));
      await expectForbidden(getAdminOverview(trader1Ctx));
    });

    it('ensures Trader overview only exposes B2B Shopkeeper counterparties and zero Customer PII', async () => {
      const overview = await getTraderOverview(trader1Ctx);
      const serialized = JSON.stringify(overview);

      expect(serialized).not.toContain('Lord Sterling');
      expect(serialized).not.toContain('Lady Eleonore Dupont');
      expect(serialized).not.toContain('collector@lumiere.ch');
      expect(overview.orders.length).toBeGreaterThan(0);
      expect(overview.orders.every((o) => o.buyerOrg && o.sellerOrg)).toBe(true);
    });

    it('blocks Traders from reading or writing B2C Concierge chat threads', async () => {
      const b2cThread = await prisma.chatThread.findFirstOrThrow({
        where: { type: 'CONCIERGE_B2C' },
      });

      await expectForbidden(getChatThreadMessages(trader1Ctx, b2cThread.id));
      await expectForbidden(sendChatMessage(trader1Ctx, { threadId: b2cThread.id, body: 'Snooping' }));

      const traderThreads = await listChatThreads(trader1Ctx);
      expect(traderThreads.every((t) => t.type === 'OTC_B2B')).toBe(true);
    });
  });

  describe('Wall 2: Customer <-> Trader & Wholesale Cost Isolation', () => {
    it('blocks Customers from all Tier-1 Wholesale endpoints', async () => {
      await expectForbidden(listWholesaleExchangeListings(customer1Ctx, {}));
      await expectForbidden(getTraderOverview(customer1Ctx));
      await expectForbidden(listWholesaleBids(customer1Ctx));
      await expectForbidden(listWholesaleOrders(customer1Ctx));
      await expectForbidden(listMemoCreditLines(customer1Ctx));
    });

    it('blocks Customers from B2B OTC chat threads', async () => {
      const b2bThread = await prisma.chatThread.findFirstOrThrow({
        where: { type: 'OTC_B2B' },
      });
      await expectForbidden(getChatThreadMessages(customer1Ctx, b2bThread.id));
      await expectForbidden(sendChatMessage(customer1Ctx, { threadId: b2bThread.id, body: 'Hello B2B' }));
    });

    it('strips boutiqueCostCents and margins from Retail Marketplace DTOs', async () => {
      const res = await listApprovedMarketplaceListings(customer1Ctx, {});
      expect(res.items.length).toBeGreaterThan(0);
      const raw = JSON.stringify(res.items);
      expect(raw).not.toContain('boutiqueCostCents');
      expect(raw).not.toContain('costCents');
      expect(raw).not.toContain('Antwerp Diamond Capital Exchange');
    });
  });

  describe('Wall 3: Shopkeeper A <-> Shopkeeper B Multi-Tenancy', () => {
    it('scopes each Shopkeeper dashboard strictly to their own organization', async () => {
      const [vendome, graff] = await Promise.all([
        getShopkeeperOverview(shop1Ctx),
        getShopkeeperOverview(shop2Ctx),
      ]);

      const vendomeRefs = vendome.listings.map((l) => l.referenceCode);
      const graffRefs = graff.listings.map((l) => l.referenceCode);

      expect(vendomeRefs).toContain('MKT-003');
      expect(vendomeRefs).not.toContain('MKT-001'); // Belongs to Graff!
      expect(graffRefs).toContain('MKT-001');
      expect(graffRefs).not.toContain('MKT-003'); // Belongs to Vendôme!

      // Salon Vendôme cannot update tracking on Graff's order
      const graffOrder = await prisma.retailOrder.findUniqueOrThrow({
        where: { orderNumber: 'ORD-LUM-8921' },
      });
      await expectForbidden(
        advanceShopkeeperOrderTracking(shop1Ctx, {
          orderId: graffOrder.id,
          stage: 'OUT_FOR_DELIVERY',
        })
      );
    });

    it('blocks Shopkeepers from acquiring Customer Peer Resale or Retail Marketplace listings (Decision 2)', async () => {
      const listing = await prisma.retailListing.findFirstOrThrow({
        where: { status: 'APPROVED' },
      });
      await expectForbidden(
        acquireMarketplaceListing(shop1Ctx, {
          listingId: listing.id,
          deliveryPreference: 'SWISS_FREEPORT_VAULT',
          idempotencyKey: 'shop-try-buy-1',
        })
      );
    });

    it('isolates Trader 1 and Trader 2 inventories and bids', async () => {
      const [t1, t2] = await Promise.all([
        getTraderOverview(trader1Ctx),
        getTraderOverview(trader2Ctx),
      ]);
      expect(t1.listings.some((l) => l.referenceCode === 'LOT-TLV-09')).toBe(false);
      expect(t2.listings.some((l) => l.referenceCode === 'LOT-2026-X89')).toBe(false);
    });
  });

  describe('Wall 4: Customer A <-> Customer B Anonymity & Asset Ownership', () => {
    it('masks Peer Resale seller PII behind collectorAlias on Retail Marketplace', async () => {
      const res = await listApprovedMarketplaceListings(customer1Ctx, {
        channel: 'COLLECTOR_RESALE',
      });
      const peerListing = res.items.find((i) => i.referenceCode === 'MKT-RESALE-9140');
      expect(peerListing).toBeDefined();
      expect(peerListing?.offeredByLabel).toBe('Private Collector #LUM-914');
      expect(JSON.stringify(peerListing)).not.toContain('Lady Eleonore Dupont');
      expect(JSON.stringify(peerListing)).not.toContain('collector2@lumiere.ch');
    });

    it('prevents Customer 2 from cancelling Customer 1 order or buying own resale', async () => {
      const cust1Order = await prisma.retailOrder.findUniqueOrThrow({
        where: { orderNumber: 'ORD-LUM-8921' },
      });
      await expectForbidden(
        cancelCustomerOrder(customer2Ctx, {
          orderId: cust1Order.id,
          idempotencyKey: 'cust2-cancel-cust1',
        })
      );

      const ownResale = await prisma.retailListing.findUniqueOrThrow({
        where: { referenceCode: 'MKT-RESALE-9140' },
      });
      await expect(
        acquireMarketplaceListing(customer2Ctx, {
          listingId: ownResale.id,
          deliveryPreference: 'SWISS_FREEPORT_VAULT',
          idempotencyKey: 'self-buy-attempt',
        })
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('Wall 5: Admin Private Chat Isolation & Dispute Audit Trail', () => {
    it('blocks Admin from reading non-disputed private chats, then logs read after escalation', async () => {
      const thread = await prisma.chatThread.findFirstOrThrow({
        where: { type: 'CONCIERGE_B2C', isDisputed: false },
      });

      await expectForbidden(getChatThreadMessages(adminCtx, thread.id));

      // Customer escalates dispute
      const escalated = await escalateChatThreadDispute(customer1Ctx, { threadId: thread.id });
      expect(escalated.isDisputed).toBe(true);

      // Now Admin can read (read-only!), and an AuditLog entry is recorded
      const inspected = await getChatThreadMessages(adminCtx, thread.id);
      expect(inspected.messages.length).toBeGreaterThan(0);

      // Admin still cannot write messages into user chats
      await expectForbidden(
        sendChatMessage(adminCtx, { threadId: thread.id, body: 'Admin reply' })
      );

      const auditEntry = await prisma.auditLog.findFirst({
        where: {
          actorUserId: adminCtx.userId,
          action: 'ADMIN_INSPECTED_DISPUTED_CHAT',
          entityId: thread.id,
        },
      });
      expect(auditEntry).not.toBeNull();
    });
  });

  describe('Transactional Workflows: Curation, Checkout, Cancel, 96% Buyback & B2B Trade', () => {
    it('runs Shopkeeper Submit -> Admin Approve -> Customer Acquire -> Cancel with exact escrow refund', async () => {
      const beforeEscrow = await prisma.escrowAccount.findUniqueOrThrow({
        where: { userId: customer1Ctx.userId },
      });

      // 1. Shopkeeper submits new solitaire -> PENDING_APPROVAL
      const submitted = await submitShopkeeperRetailListing(shop1Ctx, {
        name: 'Test Vendôme Pear Solitaire',
        shape: 'PEAR',
        carats: 2.25,
        colorGrade: 'D',
        clarityGrade: 'IF',
        certLab: 'GIA',
        certNumber: 'TEST-CERT-998877',
        askingPriceCents: 150_000_00n,
      });
      expect(submitted.status).toBe('PENDING_APPROVAL');

      // 2. Customer cannot buy before Admin approval
      await expect(
        acquireMarketplaceListing(customer1Ctx, {
          listingId: submitted.id,
          deliveryPreference: 'SWISS_FREEPORT_VAULT',
          idempotencyKey: 'buy-before-approve',
        })
      ).rejects.toMatchObject({ status: 409 });

      // 3. Admin approves -> APPROVED
      const approved = await approveRetailListing(adminCtx, { listingId: submitted.id });
      expect(approved.status).toBe('APPROVED');

      // 4. Customer acquires with idempotency key
      const order = await acquireMarketplaceListing(customer1Ctx, {
        listingId: submitted.id,
        deliveryPreference: 'ARMORED_COURIER',
        idempotencyKey: 'idem-acquire-pear-001',
      });
      expect(order.deliveryPreference).toBe('ARMORED_COURIER');
      expect(order.status).toBe('ORDER_PLACED');

      // Idempotent replay returns identical order without double charging
      const replay = await acquireMarketplaceListing(customer1Ctx, {
        listingId: submitted.id,
        deliveryPreference: 'ARMORED_COURIER',
        idempotencyKey: 'idem-acquire-pear-001',
      });
      expect(replay.id).toBe(order.id);

      const lockedEscrow = await prisma.escrowAccount.findUniqueOrThrow({
        where: { userId: customer1Ctx.userId },
      });
      expect(lockedEscrow.availableCents).toBe(beforeEscrow.availableCents - 150_000_00n);
      expect(lockedEscrow.lockedCents).toBe(beforeEscrow.lockedCents + 150_000_00n);

      // 5. Customer cancels prior to handover -> full refund & listing restored
      const cancelled = await cancelCustomerOrder(customer1Ctx, {
        orderId: order.id,
        idempotencyKey: 'idem-cancel-pear-001',
      });
      expect(cancelled.status).toBe('CANCELLED');

      const restoredEscrow = await prisma.escrowAccount.findUniqueOrThrow({
        where: { userId: customer1Ctx.userId },
      });
      expect(restoredEscrow.availableCents).toBe(beforeEscrow.availableCents);
      expect(restoredEscrow.lockedCents).toBe(beforeEscrow.lockedCents);
    });

    it('computes 96% Boutique Buyback strictly server-side and returns asset only to originating Shopkeeper', async () => {
      // Customer 1 owns SOL-4120 (Atelier Emerald, $75,500, origin: Salon Vendôme)
      const asset = await prisma.diamondAsset.findUniqueOrThrow({ where: { sku: 'SOL-4120' } });
      const [custBefore, shopBefore] = await Promise.all([
        prisma.escrowAccount.findUniqueOrThrow({ where: { userId: customer1Ctx.userId } }),
        prisma.escrowAccount.findUniqueOrThrow({ where: { organizationId: shop1Ctx.organizationId! } }),
      ]);

      const bb = await executeBoutiqueBuyback(customer1Ctx, {
        assetId: asset.id,
        idempotencyKey: 'idem-buyback-4120',
      });

      const expectedPayout = (75_500_00n * 9600n) / 10000n; // $72,480.00
      expect(bb.status).toBe('SETTLED');
      expect(BigInt(bb.payoutCents)).toBe(expectedPayout);

      const [custAfter, shopAfter, assetAfter] = await Promise.all([
        prisma.escrowAccount.findUniqueOrThrow({ where: { userId: customer1Ctx.userId } }),
        prisma.escrowAccount.findUniqueOrThrow({ where: { organizationId: shop1Ctx.organizationId! } }),
        prisma.diamondAsset.findUniqueOrThrow({ where: { id: asset.id } }),
      ]);

      expect(custAfter.availableCents).toBe(custBefore.availableCents + expectedPayout);
      expect(shopAfter.availableCents).toBe(shopBefore.availableCents - expectedPayout);
      expect(assetAfter.ownerOrgId).toBe(shop1Ctx.organizationId);
      expect(assetAfter.ownerUserId).toBeNull();

      // Originating shopkeeper sees it; rival shopkeeper does NOT
      const [vendome, graff] = await Promise.all([
        getShopkeeperOverview(shop1Ctx),
        getShopkeeperOverview(shop2Ctx),
      ]);
      expect(vendome.buybacks.some((b) => b.id === bb.id)).toBe(true);
      expect(graff.buybacks.some((b) => b.id === bb.id)).toBe(false);
    });

    it('supports Customer Peer Resale submit -> delist AND Admin Vault Handover settlement', async () => {
      const asset = await prisma.diamondAsset.findUniqueOrThrow({ where: { sku: 'SOL-6102' } });
      const resale = await submitCollectorPeerResale(customer1Ctx, {
        assetId: asset.id,
        askingPriceCents: 510_000_00n,
        sellerNote: 'Pristine Geneva Freeport asset',
      });
      expect(resale.status).toBe('PENDING_APPROVAL');

      const delisted = await delistCollectorPeerResale(customer1Ctx, { listingId: resale.id });
      expect(delisted.delisted).toBe(true);

      // Admin confirms vault handover on ORD-LUM-7419 -> ownership transfers to Customer 1 + escrow settles
      const transitOrder = await prisma.retailOrder.findUniqueOrThrow({
        where: { orderNumber: 'ORD-LUM-7419' },
      });
      const handedOver = await confirmRetailOrderVaultHandover(adminCtx, {
        orderId: transitOrder.id,
      });
      expect(handedOver.status).toBe('DELIVERED_CUSTODY');
      expect(handedOver.vaultReceipt).toBeTruthy();
    });

    it('executes B2B Wholesale Bid Accept -> Dispatch -> Fulfill transferring asset privately to Shopkeeper', async () => {
      const bid = await prisma.wholesaleBid.findUniqueOrThrow({
        where: { referenceCode: 'BID-8901' },
      });

      const accepted = await respondToWholesaleBid(trader1Ctx, {
        bidId: bid.id,
        action: 'ACCEPT',
        useMemoCredit: false,
        idempotencyKey: 'idem-accept-bid-8901',
      });
      expect(accepted.bid.status).toBe('ACCEPTED');
      expect(accepted.order).not.toBeNull();

      // Trader dispatches
      const dispatched = await updateWholesaleOrderStatus(trader1Ctx, {
        orderId: accepted.order!.id,
        nextStatus: 'DISPATCHED',
      });
      expect(dispatched.status).toBe('DISPATCHED');

      // Shopkeeper confirms receipt -> asset enters Shopkeeper showroom with private boutiqueCostCents
      const fulfilled = await updateWholesaleOrderStatus(shop1Ctx, {
        orderId: accepted.order!.id,
        nextStatus: 'FULFILLED',
      });
      expect(fulfilled.status).toBe('FULFILLED');

      const movedAsset = await prisma.diamondAsset.findUniqueOrThrow({
        where: { sku: 'TRD-INV-01' },
      });
      expect(movedAsset.ownerOrgId).toBe(shop1Ctx.organizationId);
      expect(movedAsset.custodyStatus).toBe('BOUTIQUE_SHOWROOM');
      expect(movedAsset.boutiqueCostCents).toBe(330_000_00n);
    });

    it('traces a single stone end-to-end: Trader -> Shopkeeper (Bid/Counter/Fulfill) -> Admin Approve -> Customer Acquire with zero cross-tier leaks', async () => {
      // 1. Trader 1 publishes a brand-new B2B wholesale lot
      const lot = await createTraderInventoryItem(trader1Ctx, {
        name: 'Lineage Antwerp Asscher',
        category: 'SOLITAIRE',
        shape: 'ASSCHER',
        carats: 3.15,
        colorGrade: 'D',
        clarityGrade: 'VVS1',
        certLab: 'GIA',
        certNumber: 'LINEAGE-994411',
        askingPriceCents: 260_000_00n,
        published: true,
      });

      // 2. Shopkeeper 1 places bid -> Trader counters -> Shopkeeper accepts counter
      const bid = await placeWholesaleBid(shop1Ctx, {
        listingId: lot.id,
        offeredPriceCents: 245_000_00n,
        note: 'Immediate escrow wire',
      });
      const countered = await respondToWholesaleBid(trader1Ctx, {
        bidId: bid.id,
        action: 'COUNTER',
        counterPriceCents: 252_000_00n,
        idempotencyKey: 'lineage-counter-1',
      });
      expect(countered.bid.status).toBe('COUNTERED');

      const settledBid = await respondToWholesaleBid(shop1Ctx, {
        bidId: bid.id,
        action: 'ACCEPT_COUNTER',
        idempotencyKey: 'lineage-accept-counter-1',
      });
      expect(settledBid.order).not.toBeNull();

      // 3. Trader dispatches & Shopkeeper confirms receipt -> moves into Private Showroom
      await updateWholesaleOrderStatus(trader1Ctx, {
        orderId: settledBid.order!.id,
        nextStatus: 'DISPATCHED',
      });
      await updateWholesaleOrderStatus(shop1Ctx, {
        orderId: settledBid.order!.id,
        nextStatus: 'FULFILLED',
      });

      // 4. Shopkeeper promotes THAT exact assetId to Retail Marketplace at retail ask ($340k)
      const retailSubmission = await submitShopkeeperRetailListing(shop1Ctx, {
        assetId: lot.assetId,
        askingPriceCents: 340_000_00n,
        description: 'Curated Paris salon presentation',
      });
      expect(retailSubmission.status).toBe('PENDING_APPROVAL');

      // 5. Admin approves -> appears live in Customer Retail Marketplace WITHOUT wholesale cost or Trader name
      await approveRetailListing(adminCtx, { listingId: retailSubmission.id });
      const market = await listApprovedMarketplaceListings(customer1Ctx, {
        search: 'Lineage Antwerp Asscher',
      });
      expect(market.items.length).toBe(1);
      const liveItem = market.items[0];
      expect(liveItem.price).toBe('$340,000');
      expect(JSON.stringify(liveItem)).not.toContain('25200000');
      expect(JSON.stringify(liveItem)).not.toContain('Antwerp Diamond Capital Exchange');

      // 6. Customer acquires it -> Shopkeeper sees B2C order, Trader STILL sees zero Customer/Retail info
      const customerOrder = await acquireMarketplaceListing(customer1Ctx, {
        listingId: retailSubmission.id,
        deliveryPreference: 'SWISS_FREEPORT_VAULT',
        idempotencyKey: 'lineage-cust-buy-1',
      });
      expect(customerOrder.status).toBe('ORDER_PLACED');

      const [shopOverview, traderOverview] = await Promise.all([
        getShopkeeperOverview(shop1Ctx),
        getTraderOverview(trader1Ctx),
      ]);
      expect(shopOverview.orders.some((o) => o.id === customerOrder.id)).toBe(true);
      expect(JSON.stringify(traderOverview)).not.toContain(customerOrder.orderNumber);
      expect(JSON.stringify(traderOverview)).not.toContain('Lord Sterling');
    });

    it('lets Admin onboard a new Boutique org whose director can immediately submit a listing visible to Customers after approval', async () => {
      const onboarded = await onboardPartnerOrganization(adminCtx, {
        type: 'BOUTIQUE',
        organizationName: 'Maison Geneva Test Salon',
        location: 'Rue du Rhône, Geneva',
        badge: 'Authorized Swiss Salon',
        directorFullName: 'Claire Moreau',
        directorEmail: 'claire.moreau@geneva-salon.test',
        directorPassword: 'SecurePassword2026!',
        initialEscrowCents: 1_500_000_00n,
      });
      expect(onboarded.organization.type).toBe('BOUTIQUE');
      expect(onboarded.user.role).toBe('SHOPKEEPER');

      const newShopCtx = await loadAuthCtx('claire.moreau@geneva-salon.test');
      const submitted = await submitShopkeeperRetailListing(newShopCtx, {
        name: 'Geneva Debut Cushion',
        shape: 'CUSHION',
        carats: 2.8,
        colorGrade: 'D',
        clarityGrade: 'VVS1',
        certLab: 'GIA',
        certNumber: 'GEN-ONBOARD-777',
        askingPriceCents: 215_000_00n,
      });
      await approveRetailListing(adminCtx, { listingId: submitted.id });

      // Customer immediately sees the newly onboarded salon's approved stone in BOTH Retail Marketplace AND Boutique Directory
      const market = await listApprovedMarketplaceListings(customer1Ctx, {
        search: 'Geneva Debut Cushion',
      });
      expect(market.items.length).toBe(1);
      expect(market.items[0].offeredByLabel).toBe('Maison Geneva Test Salon');

      const directory = await listCustomerConnectedShopkeepers(customer1Ctx);
      const discoveredBoutique = directory.find((b) => b.name === 'Maison Geneva Test Salon');
      expect(discoveredBoutique).toBeDefined();
      expect(discoveredBoutique?.isConnected).toBe(false);
      expect(discoveredBoutique?.catalogItems.some((c) => c.name === 'Geneva Debut Cushion')).toBe(true);
      expect(JSON.stringify(discoveredBoutique)).not.toContain('boutiqueCostCents');

      // Rival shopkeeper (Salon Vendôme) does NOT see the new salon's listings
      const vendome = await getShopkeeperOverview(shop1Ctx);
      expect(vendome.listings.some((l) => l.id === submitted.id)).toBe(false);
    });

    it('persists two-way B2C Concierge & B2B OTC chat and returns 6-month dynamic chart series for all 4 portals', async () => {
      // B2C two-way: Customer <-> Shopkeeper
      const b2c = await openOrGetChatThread(customer1Ctx, {
        type: 'CONCIERGE_B2C',
        shopkeeperOrgId: shop1Ctx.organizationId!,
      });
      await sendChatMessage(customer1Ctx, { threadId: b2c.id, body: 'Is private viewing available?' });
      await sendChatMessage(shop1Ctx, { threadId: b2c.id, body: 'Yes, Geneva salon is booked for 3pm.' });
      const b2cMsgs = await getChatThreadMessages(customer1Ctx, b2c.id);
      expect(b2cMsgs.messages.some((m) => m.text.includes('Geneva salon is booked'))).toBe(true);

      // B2B two-way: Shopkeeper <-> Trader
      const b2b = await openOrGetChatThread(shop1Ctx, {
        type: 'OTC_B2B',
        traderOrgId: trader1Ctx.organizationId!,
      });
      await sendChatMessage(shop1Ctx, { threadId: b2b.id, body: 'Requesting parcel memo quote.' });
      await sendChatMessage(trader1Ctx, { threadId: b2b.id, body: 'Memo approved at Rap -12%.' });
      const b2bMsgs = await getChatThreadMessages(shop1Ctx, b2b.id);
      expect(b2bMsgs.messages.some((m) => m.text.includes('Rap -12%'))).toBe(true);

      // All 4 dashboards produce real 6-month series
      const [custOv, shopOv, traderOv, adminOv] = await Promise.all([
        getCustomerOverview(customer1Ctx),
        getShopkeeperOverview(shop1Ctx),
        getTraderOverview(trader1Ctx),
        getAdminOverview(adminCtx),
      ]);
      expect(custOv.monthlyEarnings).toHaveLength(6);
      expect(shopOv.monthlySales).toHaveLength(6);
      expect(traderOv.monthlySales).toHaveLength(6);
      expect(adminOv.monthlyVolume).toHaveLength(6);
    });
  });
});
