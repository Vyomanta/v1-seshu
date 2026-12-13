import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { Prisma, PrismaClient } from '@prisma/client';

if (fs.existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}

const prisma = new PrismaClient();

export const DEMO_PASSWORD = 'LumiereVault2026!';

async function main() {
  console.log('Seeding LUMIÈRE PostgreSQL multi-tenant database...');

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Clean existing seed tables in reverse FK dependency order for idempotent re-seeding
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.chatMessage.deleteMany(),
    prisma.chatThread.deleteMany(),
    prisma.customerYieldEntry.deleteMany(),
    prisma.escrowLedgerEntry.deleteMany(),
    prisma.boutiqueBuyback.deleteMany(),
    prisma.orderTrackingEvent.deleteMany(),
    prisma.retailOrder.deleteMany(),
    prisma.retailListing.deleteMany(),
    prisma.wholesaleOrder.deleteMany(),
    prisma.wholesaleBid.deleteMany(),
    prisma.wholesaleTradeRequest.deleteMany(),
    prisma.wholesaleListing.deleteMany(),
    prisma.memoCreditLine.deleteMany(),
    prisma.diamondAsset.deleteMany(),
    prisma.escrowAccount.deleteMany(),
    prisma.session.deleteMany(),
    prisma.user.deleteMany(),
    prisma.vaultAudit.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.vaultDepository.deleteMany(),
  ]);

  // 1. Vault Depositories
  const [gvaVault, zurVault, ldnVault] = await Promise.all([
    prisma.vaultDepository.create({
      data: {
        code: 'GVA-A4',
        name: 'Geneva Freeport Vault #A4',
        city: 'Geneva',
        country: 'Switzerland',
        insuredCapCents: 100_000_000_00n,
      },
    }),
    prisma.vaultDepository.create({
      data: {
        code: 'ZUR-Z1',
        name: 'Zurich Cantonal High-Security Vault #Z1',
        city: 'Zurich',
        country: 'Switzerland',
        insuredCapCents: 80_000_000_00n,
      },
    }),
    prisma.vaultDepository.create({
      data: {
        code: 'LDN-B1',
        name: 'London Bonded Bullion & Gem Depository',
        city: 'London',
        country: 'United Kingdom',
        insuredCapCents: 50_000_000_00n,
      },
    }),
  ]);

  // Big 4 Vault Audits
  await prisma.vaultAudit.createMany({
    data: [
      {
        depositoryId: gvaVault.id,
        auditorFirm: 'Deloitte Switzerland LLP',
        verifiedStones: 420,
        verifiedCarats: new Prisma.Decimal('1280.45'),
        reserveValueCents: 38_400_000_00n,
        certificateRef: 'CH-GVA-2026-11-02',
        auditedAt: new Date('2026-11-02T10:00:00Z'),
      },
      {
        depositoryId: zurVault.id,
        auditorFirm: 'PwC Zurich Advisory',
        verifiedStones: 280,
        verifiedCarats: new Prisma.Decimal('945.10'),
        reserveValueCents: 29_620_000_00n,
        certificateRef: 'CH-ZUR-2026-10-28',
        auditedAt: new Date('2026-10-28T10:00:00Z'),
      },
      {
        depositoryId: ldnVault.id,
        auditorFirm: 'KPMG UK Forensics',
        verifiedStones: 165,
        verifiedCarats: new Prisma.Decimal('512.80'),
        reserveValueCents: 16_600_000_00n,
        certificateRef: 'UK-LDN-2026-10-15',
        auditedAt: new Date('2026-10-15T10:00:00Z'),
      },
    ],
  });

  // 2. Organizations (Custodian, 2 Traders, 3 Shopkeeper Maisons)
  const [custodianOrg, antwerpTraderOrg, telAvivTraderOrg, vendomeBoutique, graffBoutique, vcaBoutique] =
    await Promise.all([
      prisma.organization.create({
        data: {
          code: 'LUM-CUST-CH',
          name: 'Lumière Swiss Master Custodian',
          type: 'CUSTODIAN',
          badge: 'Superadmin Multi-Sig',
          location: 'Zurich & Geneva, Switzerland',
          kycStatus: 'VERIFIED',
          defaultVaultId: zurVault.id,
        },
      }),
      prisma.organization.create({
        data: {
          code: 'TRD-ANT-89',
          name: 'Antwerp Diamond Capital Exchange',
          type: 'TRADING_HOUSE',
          badge: 'Bourse Seat #89 • Tier 1 Primary Trader',
          location: 'Antwerp, Belgium',
          kycStatus: 'VERIFIED',
          rating: new Prisma.Decimal('4.99'),
          defaultVaultId: gvaVault.id,
        },
      }),
      prisma.organization.create({
        data: {
          code: 'TRD-TLV-41',
          name: 'Tel Aviv Solitaire Syndicate',
          type: 'TRADING_HOUSE',
          badge: 'Bourse Seat #41 • Wholesale OTC Desk',
          location: 'Ramat Gan, Israel',
          kycStatus: 'VERIFIED',
          rating: new Prisma.Decimal('4.97'),
          defaultVaultId: zurVault.id,
        },
      }),
      prisma.organization.create({
        data: {
          code: 'SK-VEND-PAR',
          name: 'Salon Vendôme Privé',
          type: 'BOUTIQUE',
          badge: 'Haute Joaillerie Authorized Salon',
          location: 'Place Vendôme • Paris, France',
          kycStatus: 'VERIFIED',
          rating: new Prisma.Decimal('4.99'),
          responseSpeedLabel: '< 3 mins',
          defaultVaultId: gvaVault.id,
        },
      }),
      prisma.organization.create({
        data: {
          code: 'SK-GRAFF-LDN',
          name: 'Graff Privé London',
          type: 'BOUTIQUE',
          badge: 'Master High Jeweler',
          location: 'New Bond Street • London, UK',
          kycStatus: 'VERIFIED',
          rating: new Prisma.Decimal('4.98'),
          responseSpeedLabel: '< 2 mins',
          defaultVaultId: ldnVault.id,
        },
      }),
      prisma.organization.create({
        data: {
          code: 'SK-VCA-PAR',
          name: 'Van Cleef & Arpels Salon',
          type: 'BOUTIQUE',
          badge: 'Haute Joaillerie Maison',
          location: 'Place Vendôme • Paris, France',
          kycStatus: 'VERIFIED',
          rating: new Prisma.Decimal('5.00'),
          responseSpeedLabel: '< 5 mins',
          defaultVaultId: zurVault.id,
        },
      }),
    ]);

  // 3. Users (1 Admin, 2 Traders, 3 Shopkeepers, 2 Customers)
  const [adminUser, trader1, trader2, shop1, shop2, shop3, customer1, customer2] =
    await Promise.all([
      prisma.user.create({
        data: {
          email: 'admin@lumiere.swiss',
          passwordHash,
          fullName: 'Zurich Vault Master Custodian',
          role: 'ADMIN',
          kycStatus: 'VERIFIED',
          organizationId: custodianOrg.id,
          title: 'Chief Vault Governor',
        },
      }),
      prisma.user.create({
        data: {
          email: 'trader@lumiere.exchange',
          passwordHash,
          fullName: 'Marc Van Hout',
          role: 'TRADER',
          kycStatus: 'VERIFIED',
          organizationId: antwerpTraderOrg.id,
          title: 'Principal Bourse Trader',
        },
      }),
      prisma.user.create({
        data: {
          email: 'trader2@lumiere.exchange',
          passwordHash,
          fullName: 'Eli Ben-David',
          role: 'TRADER',
          kycStatus: 'VERIFIED',
          organizationId: telAvivTraderOrg.id,
          title: 'OTC Syndicate Director',
        },
      }),
      prisma.user.create({
        data: {
          email: 'boutique@lumiere.paris',
          passwordHash,
          fullName: 'Henri de Montmirail',
          role: 'SHOPKEEPER',
          kycStatus: 'VERIFIED',
          organizationId: vendomeBoutique.id,
          title: 'Authorized Maison Director',
        },
      }),
      prisma.user.create({
        data: {
          email: 'graff@lumiere.uk',
          passwordHash,
          fullName: 'Christian Davenport',
          role: 'SHOPKEEPER',
          kycStatus: 'VERIFIED',
          organizationId: graffBoutique.id,
          title: 'Master Gemologist & VIP Director',
        },
      }),
      prisma.user.create({
        data: {
          email: 'vca@lumiere.paris',
          passwordHash,
          fullName: 'Elena Morel',
          role: 'SHOPKEEPER',
          kycStatus: 'VERIFIED',
          organizationId: vcaBoutique.id,
          title: 'VIP Client Relations & Archivist',
        },
      }),
      prisma.user.create({
        data: {
          email: 'collector@lumiere.ch',
          passwordHash,
          fullName: 'Lord Sterling',
          collectorAlias: 'Private Collector #LUM-882',
          role: 'CUSTOMER',
          kycStatus: 'VERIFIED',
        },
      }),
      prisma.user.create({
        data: {
          email: 'collector2@lumiere.ch',
          passwordHash,
          fullName: 'Lady Eleonore Dupont',
          collectorAlias: 'Private Collector #LUM-914',
          role: 'CUSTOMER',
          kycStatus: 'VERIFIED',
        },
      }),
    ]);

  // 4. Platform & Participant Escrow Accounts
  await prisma.escrowAccount.createMany({
    data: [
      { code: 'PLATFORM_ESCROW_POOL', accountType: 'PLATFORM_ESCROW_POOL', availableCents: 0n, lockedCents: 605_000_00n },
      { code: 'PLATFORM_REVENUE', accountType: 'PLATFORM_REVENUE', availableCents: 128_400_00n, lockedCents: 0n },
      { accountType: 'TRADER_SETTLEMENT', organizationId: antwerpTraderOrg.id, availableCents: 12_450_000_00n, lockedCents: 0n },
      { accountType: 'TRADER_SETTLEMENT', organizationId: telAvivTraderOrg.id, availableCents: 8_200_000_00n, lockedCents: 0n },
      { accountType: 'BOUTIQUE_LIQUIDITY', organizationId: vendomeBoutique.id, availableCents: 5_000_000_00n, lockedCents: 0n },
      { accountType: 'BOUTIQUE_LIQUIDITY', organizationId: graffBoutique.id, availableCents: 7_500_000_00n, lockedCents: 0n },
      { accountType: 'BOUTIQUE_LIQUIDITY', organizationId: vcaBoutique.id, availableCents: 6_000_000_00n, lockedCents: 0n },
      { accountType: 'CUSTOMER_CASH_VAULT', userId: customer1.id, availableCents: 5_000_000_00n, lockedCents: 605_000_00n },
      { accountType: 'CUSTOMER_CASH_VAULT', userId: customer2.id, availableCents: 4_500_000_00n, lockedCents: 0n },
    ],
  });

  // 5. Tier 1 — B2B Memo Credit Lines (Trader <-> Shopkeeper)
  await prisma.memoCreditLine.createMany({
    data: [
      { traderOrgId: antwerpTraderOrg.id, shopkeeperOrgId: vendomeBoutique.id, creditLimitCents: 2_500_000_00n, utilizedCents: 345_000_00n },
      { traderOrgId: antwerpTraderOrg.id, shopkeeperOrgId: graffBoutique.id, creditLimitCents: 4_000_000_00n, utilizedCents: 0n },
      { traderOrgId: antwerpTraderOrg.id, shopkeeperOrgId: vcaBoutique.id, creditLimitCents: 3_000_000_00n, utilizedCents: 520_000_00n },
      { traderOrgId: telAvivTraderOrg.id, shopkeeperOrgId: vendomeBoutique.id, creditLimitCents: 1_800_000_00n, utilizedCents: 0n },
    ],
  });

  // 6. Tier 1 — Trader Wholesale Assets & Listings
  const [trdAsset1, trdAsset2, trdAsset3, trdAsset4, trd2Asset1] = await Promise.all([
    prisma.diamondAsset.create({
      data: {
        sku: 'TRD-INV-01',
        name: 'Antwerp Brilliant Solitaire Lot',
        category: 'SOLITAIRE',
        shape: 'ROUND_BRILLIANT',
        carats: new Prisma.Decimal('3.50'),
        colorGrade: 'D',
        clarityGrade: 'Flawless (Type IIa)',
        certLab: 'GIA',
        certNumber: '9182371920',
        custodyStatus: 'TRADER_VAULT',
        depositoryId: gvaVault.id,
        ownerOrgId: antwerpTraderOrg.id,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'TRD-INV-02',
        name: 'Canary Horizon Wholesale Parcel',
        category: 'PARCEL',
        shape: 'CUSHION',
        carats: new Prisma.Decimal('25.00'),
        colorGrade: 'Fancy Vivid Yellow',
        clarityGrade: 'VVS1',
        certLab: 'GIA',
        certNumber: '4192841020',
        custodyStatus: 'TRADER_VAULT',
        depositoryId: gvaVault.id,
        ownerOrgId: antwerpTraderOrg.id,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'TRD-INV-03',
        name: 'Royal Asscher Step Cut Solitaire',
        category: 'SOLITAIRE',
        shape: 'ASSCHER',
        carats: new Prisma.Decimal('5.20'),
        colorGrade: 'E',
        clarityGrade: 'Internally Flawless',
        certLab: 'GIA',
        certNumber: '7184910290',
        custodyStatus: 'TRADER_VAULT',
        depositoryId: zurVault.id,
        ownerOrgId: antwerpTraderOrg.id,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'TRD-INV-04',
        name: 'Geneva Emerald Reserve Stone',
        category: 'SOLITAIRE',
        shape: 'EMERALD',
        carats: new Prisma.Decimal('4.15'),
        colorGrade: 'D',
        clarityGrade: 'VVS1',
        certLab: 'GIA',
        certNumber: '5192837410',
        custodyStatus: 'TRADER_VAULT',
        depositoryId: gvaVault.id,
        ownerOrgId: antwerpTraderOrg.id,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'TLV-INV-01',
        name: 'Tel Aviv Matched Pear Parcel',
        category: 'PARCEL',
        shape: 'PEAR',
        carats: new Prisma.Decimal('18.50'),
        colorGrade: 'E',
        clarityGrade: 'VVS2',
        certLab: 'IGI',
        certNumber: '8829104411',
        custodyStatus: 'TRADER_VAULT',
        depositoryId: zurVault.id,
        ownerOrgId: telAvivTraderOrg.id,
      },
    }),
  ]);

  const [wLot1, wLot2, wLot3] = await Promise.all([
    prisma.wholesaleListing.create({
      data: {
        referenceCode: 'LOT-2026-X89',
        assetId: trdAsset1.id,
        traderOrgId: antwerpTraderOrg.id,
        askingPriceCents: 345_000_00n,
        pricePerCaratCents: 98_571_00n,
        rapaportSpreadBps: -1850,
        status: 'PUBLISHED',
        publishedAt: new Date('2026-11-15T10:00:00Z'),
      },
    }),
    prisma.wholesaleListing.create({
      data: {
        referenceCode: 'LOT-2026-Y41',
        assetId: trdAsset2.id,
        traderOrgId: antwerpTraderOrg.id,
        askingPriceCents: 845_000_00n,
        pricePerCaratCents: 33_800_00n,
        rapaportSpreadBps: 1420,
        status: 'PUBLISHED',
        publishedAt: new Date('2026-11-18T10:00:00Z'),
      },
    }),
    prisma.wholesaleListing.create({
      data: {
        referenceCode: 'LOT-2026-B12',
        assetId: trdAsset3.id,
        traderOrgId: antwerpTraderOrg.id,
        askingPriceCents: 480_000_00n,
        pricePerCaratCents: 92_308_00n,
        rapaportSpreadBps: 2800,
        status: 'PUBLISHED',
        publishedAt: new Date('2026-11-20T10:00:00Z'),
      },
    }),
  ]);

  // Draft listing for Trader 1 + Published listing for Trader 2
  await prisma.wholesaleListing.createMany({
    data: [
      {
        referenceCode: 'LOT-2026-D04',
        assetId: trdAsset4.id,
        traderOrgId: antwerpTraderOrg.id,
        askingPriceCents: 395_000_00n,
        pricePerCaratCents: 95_181_00n,
        status: 'DRAFT',
      },
      {
        referenceCode: 'LOT-TLV-09',
        assetId: trd2Asset1.id,
        traderOrgId: telAvivTraderOrg.id,
        askingPriceCents: 410_000_00n,
        pricePerCaratCents: 22_162_00n,
        status: 'PUBLISHED',
        publishedAt: new Date('2026-11-19T10:00:00Z'),
      },
    ],
  });

  // Wholesale Bids from Shopkeepers onto Trader 1's lots
  await prisma.wholesaleBid.createMany({
    data: [
      {
        referenceCode: 'BID-8901',
        listingId: wLot1.id,
        buyerOrgId: vendomeBoutique.id,
        offeredPriceCents: 330_000_00n,
        note: 'Ready for instant settlement via our active Antwerp memo facility.',
        status: 'PENDING',
      },
      {
        referenceCode: 'BID-8902',
        listingId: wLot2.id,
        buyerOrgId: graffBoutique.id,
        offeredPriceCents: 812_500_00n,
        note: 'Requesting matched vivid yellow certificate dossier before dispatch.',
        status: 'PENDING',
      },
      {
        referenceCode: 'BID-8903',
        listingId: wLot3.id,
        buyerOrgId: vcaBoutique.id,
        offeredPriceCents: 465_000_00n,
        status: 'PENDING',
      },
    ],
  });

  // Wholesale OTC Trade Requests
  await prisma.wholesaleTradeRequest.createMany({
    data: [
      {
        referenceCode: 'REQ-901',
        buyerOrgId: graffBoutique.id,
        targetTraderOrgId: antwerpTraderOrg.id,
        specification: 'Requires 40.0 ct D-E VVS1 matched round brilliants for royal tiara commission.',
        budgetCapCents: 1_200_000_00n,
        status: 'OPEN',
      },
      {
        referenceCode: 'REQ-902',
        buyerOrgId: vendomeBoutique.id,
        targetTraderOrgId: null,
        specification: 'Wholesale memo request: 60.0 ct assorted emerald cuts (1.5-3.0 ct) D-F VVS.',
        budgetCapCents: 450_000_00n,
        status: 'OPEN',
      },
    ],
  });

  // 7. Tier 2 — Shopkeeper Showroom & Retail Marketplace Listings (4 Approved + 1 Pending Boutique)
  const [mktAsset1, mktAsset2, mktAsset3, mktAsset4, mktAsset5] = await Promise.all([
    prisma.diamondAsset.create({
      data: {
        sku: 'LUM-BTQ-001',
        name: 'The Royal Antwerp Solitaire',
        category: 'SOLITAIRE',
        shape: 'EMERALD',
        carats: new Prisma.Decimal('4.15'),
        colorGrade: 'D',
        clarityGrade: 'Flawless (Type IIa)',
        certLab: 'GIA',
        certNumber: '918237192',
        symmetry: 'Excellent (Triple Ex)',
        fluorescence: 'None',
        description: 'Step-cut architectural masterpiece boasting optical symmetry with zero nitrogen impurities.',
        custodyStatus: 'BOUTIQUE_SHOWROOM',
        depositoryId: gvaVault.id,
        ownerOrgId: graffBoutique.id,
        originBoutiqueId: graffBoutique.id,
        boutiqueCostCents: 340_000_00n, // Private to Graff ONLY!
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'LUM-BTQ-002',
        name: 'Canary Horizon Cushion',
        category: 'SOLITAIRE',
        shape: 'CUSHION',
        carats: new Prisma.Decimal('3.10'),
        colorGrade: 'Fancy Vivid Yellow',
        clarityGrade: 'VVS1',
        certLab: 'GIA',
        certNumber: '419284102',
        symmetry: 'Very Good',
        fluorescence: 'Faint',
        description: 'Vibrant golden canary cushion cut displaying exceptional fire, certified under Swiss bonded depository.',
        custodyStatus: 'BOUTIQUE_SHOWROOM',
        depositoryId: zurVault.id,
        ownerOrgId: vcaBoutique.id,
        originBoutiqueId: vcaBoutique.id,
        boutiqueCostCents: 215_000_00n,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'LUM-BTQ-003',
        name: 'The Celestial Star Brilliant',
        category: 'SOLITAIRE',
        shape: 'ROUND_BRILLIANT',
        carats: new Prisma.Decimal('2.85'),
        colorGrade: 'E',
        clarityGrade: 'VVS2 (Triple Ex)',
        certLab: 'GIA',
        certNumber: '719284012',
        symmetry: 'Triple Excellent',
        fluorescence: 'None',
        description: 'Mathematically ideal 57-facet round brilliant cut with hearts and arrows reflection pattern.',
        custodyStatus: 'BOUTIQUE_SHOWROOM',
        depositoryId: gvaVault.id,
        ownerOrgId: vendomeBoutique.id,
        originBoutiqueId: vendomeBoutique.id,
        boutiqueCostCents: 128_000_00n, // Purchased previously from Antwerp Trader!
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'LUM-BTQ-004',
        name: 'Vendôme Blue Hope Radiant',
        category: 'SOLITAIRE',
        shape: 'RADIANT',
        carats: new Prisma.Decimal('5.20'),
        colorGrade: 'Royal Hope Blue',
        clarityGrade: 'IF',
        certLab: 'GIA',
        certNumber: '519284910',
        symmetry: 'Excellent',
        fluorescence: 'None',
        description: 'Extraordinarily scarce Type IIb boron-infused radiant diamond with deep sea azure undertones.',
        custodyStatus: 'BOUTIQUE_SHOWROOM',
        depositoryId: zurVault.id,
        ownerOrgId: vendomeBoutique.id,
        originBoutiqueId: vendomeBoutique.id,
        boutiqueCostCents: 380_000_00n,
      },
    }),
    prisma.diamondAsset.create({
      data: {
        sku: 'LUM-BTQ-005',
        name: 'The Geneva Marquise Solitaire',
        category: 'SOLITAIRE',
        shape: 'MARQUISE',
        carats: new Prisma.Decimal('3.45'),
        colorGrade: 'D',
        clarityGrade: 'VVS1 (Ex-Ex)',
        certLab: 'GIA',
        certNumber: '829104819',
        symmetry: 'Excellent',
        fluorescence: 'None',
        description: 'Slender elongated navette cut with brilliant facet pavilion. Submitted for master admin vault audit.',
        custodyStatus: 'BOUTIQUE_SHOWROOM',
        depositoryId: gvaVault.id,
        ownerOrgId: vendomeBoutique.id,
        originBoutiqueId: vendomeBoutique.id,
        boutiqueCostCents: 255_000_00n,
      },
    }),
  ]);

  // Historical fulfilled B2B Wholesale Order showing supply-chain lineage (Antwerp Trader -> Salon Vendôme)
  // Trader sees ONLY this B2B order ($128,000), NEVER the retail listing ($185,000) or any Customer!
  await prisma.wholesaleOrder.createMany({
    data: [
      {
        orderNumber: 'ORD-TRD-401',
        assetId: mktAsset3.id,
        sellerOrgId: antwerpTraderOrg.id,
        buyerOrgId: vendomeBoutique.id,
        amountCents: 128_000_00n,
        platformFeeCents: 1_280_00n,
        usedMemoCredit: true,
        status: 'FULFILLED',
        courierName: 'Ferrari B2B Bonded Courier',
        trackingCode: 'B2B-TRD-401',
        idempotencyKey: 'seed-wo-401',
      },
      {
        orderNumber: 'ORD-TRD-402',
        assetId: mktAsset2.id,
        sellerOrgId: antwerpTraderOrg.id,
        buyerOrgId: vcaBoutique.id,
        amountCents: 215_000_00n,
        platformFeeCents: 2_150_00n,
        usedMemoCredit: false,
        status: 'FULFILLED',
        courierName: 'Brink’s Global B2B Jet',
        trackingCode: 'B2B-TRD-402',
        idempotencyKey: 'seed-wo-402',
      },
    ],
  });

  // Retail Marketplace Listings (4 Approved, 1 Pending Admin Curation)
  await prisma.retailListing.createMany({
    data: [
      {
        referenceCode: 'MKT-001',
        assetId: mktAsset1.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: graffBoutique.id,
        askingPriceCents: 490_000_00n,
        status: 'APPROVED',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-11-02T12:00:00Z'),
      },
      {
        referenceCode: 'MKT-002',
        assetId: mktAsset2.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vcaBoutique.id,
        askingPriceCents: 310_000_00n,
        status: 'APPROVED',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-11-03T12:00:00Z'),
      },
      {
        referenceCode: 'MKT-003',
        assetId: mktAsset3.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 185_000_00n,
        status: 'APPROVED',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-11-04T12:00:00Z'),
      },
      {
        referenceCode: 'MKT-004',
        assetId: mktAsset4.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 540_000_00n,
        status: 'APPROVED',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-11-04T14:00:00Z'),
      },
      {
        referenceCode: 'MKT-005',
        assetId: mktAsset5.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 365_000_00n,
        status: 'PENDING_APPROVAL',
      },
    ],
  });

  // 8. Tier 3 — Customer 1 & Customer 2 Orders (In-Transit + Received in Swiss Vault)
  const [transitAsset1, transitAsset2, vaultAsset1, vaultAsset2, vaultAsset3, cust2Asset] =
    await Promise.all([
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-8921',
          name: 'The Imperial Star Solitaire',
          shape: 'OVAL',
          carats: new Prisma.Decimal('3.88'),
          colorGrade: 'D',
          clarityGrade: 'Flawless (Type IIa)',
          certLab: 'GIA',
          certNumber: '6194028192',
          custodyStatus: 'BONDED_TRANSIT',
          depositoryId: gvaVault.id,
          ownerOrgId: graffBoutique.id, // Transfers to customer upon Admin Vault Handover confirmation
          originBoutiqueId: graffBoutique.id,
        },
      }),
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-7419',
          name: 'Vendôme Cushion Solitaire',
          shape: 'CUSHION',
          carats: new Prisma.Decimal('2.75'),
          colorGrade: 'E',
          clarityGrade: 'VVS1 (Ex-Ex)',
          certLab: 'IGI',
          certNumber: '492810482',
          custodyStatus: 'BONDED_TRANSIT',
          depositoryId: zurVault.id,
          ownerOrgId: vcaBoutique.id,
          originBoutiqueId: vcaBoutique.id,
        },
      }),
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-6102',
          name: 'The Crown Solitaire',
          shape: 'ROUND_BRILLIANT',
          carats: new Prisma.Decimal('4.12'),
          colorGrade: 'D',
          clarityGrade: 'Flawless (Triple Excellent)',
          certLab: 'GIA',
          certNumber: '2184910291',
          custodyStatus: 'CUSTOMER_VAULT',
          depositoryId: gvaVault.id,
          vaultReceiptRef: 'VREC-CH-481920-A4',
          ownerUserId: customer1.id,
          originBoutiqueId: vendomeBoutique.id,
        },
      }),
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-5908',
          name: 'Canary Imperial Solitaire',
          shape: 'CUSHION',
          carats: new Prisma.Decimal('3.50'),
          colorGrade: 'Fancy Vivid Yellow',
          clarityGrade: 'VVS1',
          certLab: 'GIA',
          certNumber: '5192840192',
          custodyStatus: 'CUSTOMER_VAULT',
          depositoryId: zurVault.id,
          vaultReceiptRef: 'VREC-CH-592811-Z2',
          ownerUserId: customer1.id,
          originBoutiqueId: graffBoutique.id,
        },
      }),
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-4120',
          name: 'Atelier Emerald Solitaire',
          shape: 'EMERALD',
          carats: new Prisma.Decimal('1.64'),
          colorGrade: 'E',
          clarityGrade: 'VVS2 (Vivid Glow)',
          certLab: 'IGI',
          certNumber: '491029481',
          custodyStatus: 'CUSTOMER_VAULT',
          depositoryId: gvaVault.id,
          vaultReceiptRef: 'VREC-CH-491029-EM',
          ownerUserId: customer1.id,
          originBoutiqueId: vendomeBoutique.id,
        },
      }),
      prisma.diamondAsset.create({
        data: {
          sku: 'SOL-9140',
          name: 'Duchess Radiant Reserve',
          shape: 'RADIANT',
          carats: new Prisma.Decimal('3.25'),
          colorGrade: 'D',
          clarityGrade: 'IF',
          certLab: 'GIA',
          certNumber: '9910284711',
          custodyStatus: 'CUSTOMER_VAULT',
          depositoryId: zurVault.id,
          vaultReceiptRef: 'VREC-CH-914001-Z1',
          ownerUserId: customer2.id,
          originBoutiqueId: vendomeBoutique.id,
        },
      }),
    ]);

  // Sold RetailListings backing those historical orders
  const [soldL1, soldL2, soldL3, soldL4, soldL5, soldL6] = await Promise.all([
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-8921',
        assetId: transitAsset1.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: graffBoutique.id,
        askingPriceCents: 395_000_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-11-01T09:00:00Z'),
      },
    }),
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-7419',
        assetId: transitAsset2.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vcaBoutique.id,
        askingPriceCents: 210_000_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-10-30T09:00:00Z'),
      },
    }),
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-6102',
        assetId: vaultAsset1.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 485_000_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-10-12T09:00:00Z'),
      },
    }),
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-5908',
        assetId: vaultAsset2.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: graffBoutique.id,
        askingPriceCents: 340_000_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-09-25T09:00:00Z'),
      },
    }),
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-4120',
        assetId: vaultAsset3.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 75_500_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-07-02T09:00:00Z'),
      },
    }),
    prisma.retailListing.create({
      data: {
        referenceCode: 'MKT-SOLD-9140',
        assetId: cust2Asset.id,
        channel: 'BOUTIQUE_PRIMARY',
        sellerOrgId: vendomeBoutique.id,
        askingPriceCents: 295_000_00n,
        status: 'SOLD',
        reviewedByAdminId: adminUser.id,
        reviewedAt: new Date('2026-09-10T09:00:00Z'),
      },
    }),
  ]);

  // Customer 1 & 2 Retail Orders
  await prisma.retailOrder.create({
    data: {
      orderNumber: 'ORD-LUM-8921',
      listingId: soldL1.id,
      assetId: transitAsset1.id,
      buyerUserId: customer1.id,
      sellerOrgId: graffBoutique.id,
      priceCents: 395_000_00n,
      platformFeeCents: 5_925_00n,
      deliveryPreference: 'ARMORED_COURIER',
      status: 'SHIPPED_ARMORED',
      courierName: 'Ferrari Armored Transit (Air Charter)',
      trackingCode: 'FER-CH-918402',
      insuranceValueCents: 450_000_00n,
      estDeliveryAt: new Date('2026-12-06T14:30:00Z'),
      idempotencyKey: 'seed-ro-8921',
      trackingEvents: {
        create: [
          { stage: 'ORDER_PLACED', label: 'Order Placed', description: 'Escrow payment locked in Swiss bonded depository.' },
          { stage: 'VAULT_VERIFICATION', label: 'Vault Verification', description: 'Microscopic GIA laser inscription & optical Raman spectrum verified.' },
          { stage: 'SHIPPED_ARMORED', label: 'Shipped (Armored Transit)', description: 'High-security convoy dispatched via Ferrari Armored Logistics from London Salon to Geneva Freeport.' },
        ],
      },
    },
  });

  await prisma.retailOrder.create({
    data: {
      orderNumber: 'ORD-LUM-7419',
      listingId: soldL2.id,
      assetId: transitAsset2.id,
      buyerUserId: customer1.id,
      sellerOrgId: vcaBoutique.id,
      priceCents: 210_000_00n,
      platformFeeCents: 3_150_00n,
      deliveryPreference: 'SWISS_FREEPORT_VAULT',
      status: 'OUT_FOR_DELIVERY',
      courierName: 'Brink’s Global Services (Armored Jet)',
      trackingCode: 'BRK-FR-77192',
      insuranceValueCents: 250_000_00n,
      estDeliveryAt: new Date('2026-12-05T18:00:00Z'),
      idempotencyKey: 'seed-ro-7419',
      trackingEvents: {
        create: [
          { stage: 'ORDER_PLACED', label: 'Order Placed', description: 'Direct boutique acquisition confirmed.' },
          { stage: 'VAULT_VERIFICATION', label: 'Vault Verification', description: 'Dual-assayer Raman laser scan verified in Paris Place Vendôme.' },
          { stage: 'SHIPPED_ARMORED', label: 'Shipped (Armored Transit)', description: 'Diplomatic customs pass cleared for Geneva Freeport.' },
          { stage: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', description: 'Transfer in progress to Swiss Cantonal Depository.' },
        ],
      },
    },
  });

  const [, , , cust2Order] = await Promise.all([
    prisma.retailOrder.create({
      data: {
        orderNumber: 'ORD-LUM-6102',
        listingId: soldL3.id,
        assetId: vaultAsset1.id,
        buyerUserId: customer1.id,
        sellerOrgId: vendomeBoutique.id,
        priceCents: 485_000_00n,
        platformFeeCents: 7_275_00n,
        deliveryPreference: 'SWISS_FREEPORT_VAULT',
        status: 'DELIVERED_CUSTODY',
        vaultReceiptRef: 'VREC-CH-481920-A4',
        deliveredAt: new Date('2026-10-18T12:00:00Z'),
        idempotencyKey: 'seed-ro-6102',
      },
    }),
    prisma.retailOrder.create({
      data: {
        orderNumber: 'ORD-LUM-5908',
        listingId: soldL4.id,
        assetId: vaultAsset2.id,
        buyerUserId: customer1.id,
        sellerOrgId: graffBoutique.id,
        priceCents: 340_000_00n,
        platformFeeCents: 5_100_00n,
        deliveryPreference: 'SWISS_FREEPORT_VAULT',
        status: 'DELIVERED_CUSTODY',
        vaultReceiptRef: 'VREC-CH-592811-Z2',
        deliveredAt: new Date('2026-10-02T12:00:00Z'),
        idempotencyKey: 'seed-ro-5908',
      },
    }),
    prisma.retailOrder.create({
      data: {
        orderNumber: 'ORD-LUM-4120',
        listingId: soldL5.id,
        assetId: vaultAsset3.id,
        buyerUserId: customer1.id,
        sellerOrgId: vendomeBoutique.id,
        priceCents: 75_500_00n,
        platformFeeCents: 1_132_50n,
        deliveryPreference: 'SWISS_FREEPORT_VAULT',
        status: 'DELIVERED_CUSTODY',
        vaultReceiptRef: 'VREC-CH-491029-EM',
        deliveredAt: new Date('2026-07-09T12:00:00Z'),
        idempotencyKey: 'seed-ro-4120',
      },
    }),
    prisma.retailOrder.create({
      data: {
        orderNumber: 'ORD-LUM-9140',
        listingId: soldL6.id,
        assetId: cust2Asset.id,
        buyerUserId: customer2.id,
        sellerOrgId: vendomeBoutique.id,
        priceCents: 295_000_00n,
        platformFeeCents: 4_425_00n,
        deliveryPreference: 'SWISS_FREEPORT_VAULT',
        status: 'DELIVERED_CUSTODY',
        vaultReceiptRef: 'VREC-CH-914001-Z1',
        deliveredAt: new Date('2026-09-15T12:00:00Z'),
        idempotencyKey: 'seed-ro-9140',
      },
    }),
  ]);

  // Customer 2 has 1 approved Peer Collector Resale listing on the Retail Marketplace
  // (tests Wall 4: Customer 1 sees "Private Collector #LUM-914", NEVER "Lady Eleonore Dupont")
  await prisma.retailListing.create({
    data: {
      referenceCode: 'MKT-RESALE-9140',
      assetId: cust2Asset.id,
      channel: 'COLLECTOR_RESALE',
      sellerUserId: customer2.id,
      sourceOrderId: cust2Order.id,
      askingPriceCents: 315_000_00n,
      sellerNote: 'Continuously vaulted in Zurich #Z1 with verified Salon Vendôme provenance.',
      status: 'APPROVED',
      reviewedByAdminId: adminUser.id,
      reviewedAt: new Date('2026-11-25T10:00:00Z'),
    },
  });

  // 9. Customer 1 Yield / Earnings Entries
  const now = Date.now();
  await prisma.customerYieldEntry.createMany({
    data: [
      {
        userId: customer1.id,
        assetId: vaultAsset1.id,
        category: 'VAULT_STAKING',
        rateLabel: '0.041% / day',
        amountCents: 410_00n,
        status: 'CLEARED',
        recordedAt: new Date(now - 3 * 60 * 60 * 1000),
      },
      {
        userId: customer1.id,
        assetId: vaultAsset2.id,
        category: 'APPRECIATION',
        rateLabel: 'London Fix Index',
        amountCents: 3_360_00n,
        status: 'CLEARED',
        recordedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        userId: customer1.id,
        assetId: vaultAsset1.id,
        category: 'CONSIGNMENT',
        rateLabel: 'Geneva VIP Salon',
        amountCents: 6_650_00n,
        status: 'CLEARED',
        recordedAt: new Date(now - 10 * 24 * 60 * 60 * 1000),
      },
      {
        userId: customer1.id,
        assetId: vaultAsset3.id,
        category: 'SPREAD_REBATE',
        rateLabel: 'Swiss Settlement',
        amountCents: 1_913_50n,
        status: 'CLEARED',
        recordedAt: new Date(now - 18 * 24 * 60 * 60 * 1000),
      },
    ],
  });

  // 10. Strictly Separated Chat Threads (B2C Concierge vs B2B OTC)
  const b2cThread1 = await prisma.chatThread.create({
    data: {
      type: 'CONCIERGE_B2C',
      customerUserId: customer1.id,
      shopkeeperOrgId: graffBoutique.id,
    },
  });
  await prisma.chatMessage.createMany({
    data: [
      {
        threadId: b2cThread1.id,
        senderUserId: shop2.id,
        body: 'Good afternoon Lord Sterling. Christian Davenport here from New Bond Street. We have completed the physical Raman spectrometer audit of your 3.88ct Imperial Star Solitaire.',
      },
      {
        threadId: b2cThread1.id,
        senderUserId: customer1.id,
        body: 'Thank you Christian. Is the Ferrari Armored Logistics convoy on schedule for Geneva Freeport?',
      },
    ],
  });

  const b2cThread2 = await prisma.chatThread.create({
    data: {
      type: 'CONCIERGE_B2C',
      customerUserId: customer1.id,
      shopkeeperOrgId: vendomeBoutique.id,
    },
  });
  await prisma.chatMessage.create({
    data: {
      threadId: b2cThread2.id,
      senderUserId: shop1.id,
      body: 'Greetings. Your Crown Solitaire (4.12ct) in Geneva Freeport Vault #A4 is under 100% Lloyds & Zurich Re custody.',
    },
  });

  const b2bThread = await prisma.chatThread.create({
    data: {
      type: 'OTC_B2B',
      traderOrgId: antwerpTraderOrg.id,
      shopkeeperOrgId: vendomeBoutique.id,
    },
  });
  await prisma.chatMessage.create({
    data: {
      threadId: b2bThread.id,
      senderUserId: trader1.id,
      body: 'Henri, we reserved the 3.50ct D-FL Type IIa Antwerp parcel at -18.5% Rapaport for your Place Vendôme memo account.',
    },
  });

  // 11. Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: customer1.id,
        category: 'MESSAGE',
        title: 'New Message from Graff Privé London',
        description: 'Christian Davenport uploaded the Raman spectroscopy audit for your 3.88ct Oval Solitaire.',
        actionPath: '/dashboard/customer',
        isRead: false,
      },
      {
        userId: customer1.id,
        category: 'ORDER',
        title: 'Convoy Dispatched: Ferrari Armored Transit',
        description: 'Order ORD-LUM-8921 (Imperial Star Solitaire) is en route to Geneva Freeport depository.',
        actionPath: '/dashboard/customer',
        isRead: false,
      },
      {
        userId: shop1.id,
        category: 'CURATION',
        title: 'Marketplace Submission In Review',
        description: 'The Geneva Marquise Solitaire (MKT-005) is queued for Master Admin verification.',
        actionPath: '/dashboard/shopkeeper',
        isRead: false,
      },
      {
        userId: trader1.id,
        category: 'BID',
        title: 'Wholesale Bid Received on LOT-2026-X89',
        description: 'Salon Vendôme Privé placed a bid of $330,000 on Antwerp Brilliant Solitaire Lot.',
        actionPath: '/dashboard/trader',
        isRead: false,
      },
      {
        userId: adminUser.id,
        category: 'CURATION',
        title: '1 Boutique Submission Awaiting GIA Audit',
        description: 'Salon Vendôme Privé submitted MKT-005 (The Geneva Marquise Solitaire) for approval.',
        actionPath: '/dashboard/admin',
        isRead: false,
      },
    ],
  });

  console.log('✅ Seeded successfully! Demo accounts (Password: LumiereVault2026!):');
  console.log('   Admin:       admin@lumiere.swiss');
  console.log('   Trader 1:    trader@lumiere.exchange     (Antwerp Diamond Capital Exchange)');
  console.log('   Trader 2:    trader2@lumiere.exchange    (Tel Aviv Solitaire Syndicate)');
  console.log('   Shopkeeper1: boutique@lumiere.paris      (Salon Vendôme Privé)');
  console.log('   Shopkeeper2: graff@lumiere.uk            (Graff Privé London)');
  console.log('   Shopkeeper3: vca@lumiere.paris           (Van Cleef & Arpels Salon)');
  console.log('   Customer 1:  collector@lumiere.ch        (Lord Sterling)');
  console.log('   Customer 2:  collector2@lumiere.ch       (Lady Eleonore Dupont)');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
