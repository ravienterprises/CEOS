import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(base: Date, days: number): string {
  const copy = new Date(base);
  copy.setUTCDate(copy.getUTCDate() + days);
  return fmtDate(copy);
}

async function main() {
  const existingCompany = await prisma.company.findFirst();
  if (existingCompany) {
    console.log("Database already seeded. Skipping duplicate seed.");
    return;
  }

  const today = new Date();
  const todayStr = fmtDate(today);
  const yesterdayStr = addDays(today, -1);
  const monthPrefix = todayStr.slice(0, 7); // YYYY-MM

  // 1. Companies (Multi-Company / Multi-GSTIN)
  const compMH = await prisma.company.create({
    data: {
      code: "CE-MH",
      name: "Chanarma Enterprises",
      tradeName: "Chanarma Enterprises (Maharashtra)",
      gstin: "27AABCC1234D1Z5",
      pan: "AABCC1234D",
      tan: "MUMC12345E",
      stateCode: "27",
      address: "Plot 42, MIDC Industrial Area, Andheri East, Mumbai - 400093",
      phone: "+91 98200 11223",
      email: "operations@chanarma.in",
      bankName: "HDFC Bank",
      accountNo: "50200044881122",
      ifsc: "HDFC0000142",
      branch: "Andheri East, Mumbai",
    },
  });

  const compGJ = await prisma.company.create({
    data: {
      code: "CE-GJ",
      name: "Chanarma Infra Services",
      tradeName: "Chanarma Infra Services (Gujarat)",
      gstin: "24AABCC5678E1Z2",
      pan: "AABCC5678E",
      tan: "AHMC56789F",
      stateCode: "24",
      address: "GIDC Estate, Phase II, Vatva, Ahmedabad - 382445",
      phone: "+91 98250 33445",
      email: "gujarat@chanarma.in",
      bankName: "ICICI Bank",
      accountNo: "002405009911",
      ifsc: "ICIC0000024",
      branch: "Vatva GIDC, Ahmedabad",
      piPrefix: "CIS/PI/26-27/",
      tiPrefix: "CIS/TI/26-27/",
      cnPrefix: "CIS/CN/26-27/",
      dnPrefix: "CIS/DN/26-27/",
      woPrefix: "CIS/WO/26-27/",
      dcPrefix: "CIS/DC/26-27/",
    },
  });

  // 2. Workers (Skilled Operators & Helpers)
  const opAjay = await prisma.worker.create({
    data: {
      companyId: compMH.id,
      empCode: "OP-001",
      fullName: "Ajay Sharma",
      phone: "9821100001",
      emergencyPhone: "9821100099",
      roleType: "OPERATOR",
      skills: "Core Cutting, Hilti, Only Drilling",
      baseShiftWage: 900,
      ot15Multiplier: 1.5,
      ot20Multiplier: 2.0,
      dailyBhatta: 150,
      aadhaarNo: "XXXX-XXXX-4412",
      pan: "ABCPS1122K",
      licenseNo: "MH02-2019-004412",
      licenseExpiry: "2028-06-30",
      bankAccount: "301100229911",
      ifsc: "SBIN0001234",
      upiId: "ajay.op@okaxis",
      onboardingStatus: "ACTIVE",
      joinedAt: "2023-04-01",
    },
  });

  const opVijay = await prisma.worker.create({
    data: {
      companyId: compMH.id,
      empCode: "OP-002",
      fullName: "Vijay Yadav",
      phone: "9821100002",
      roleType: "OPERATOR",
      skills: "Breaker with Operator, Breaking / Pile Breaking, Core Cutting",
      baseShiftWage: 950,
      ot15Multiplier: 1.5,
      ot20Multiplier: 2.0,
      dailyBhatta: 150,
      aadhaarNo: "XXXX-XXXX-7781",
      licenseNo: "MH02-2020-008812",
      licenseExpiry: "2027-01-15",
      upiId: "vijay.ce@ybl",
      onboardingStatus: "ACTIVE",
      joinedAt: "2023-08-10",
    },
  });

  const opSanjay = await prisma.worker.create({
    data: {
      companyId: compMH.id,
      empCode: "OP-003",
      fullName: "Sanjay Verma",
      phone: "9821100003",
      roleType: "OPERATOR",
      skills: "Upfront, Hand Cutter, Only Drilling",
      baseShiftWage: 850,
      ot15Multiplier: 1.5,
      ot20Multiplier: 2.0,
      dailyBhatta: 150,
      aadhaarNo: "XXXX-XXXX-3321",
      onboardingStatus: "ACTIVE",
      joinedAt: "2024-01-15",
    },
  });

  const hpManoj = await prisma.worker.create({
    data: {
      companyId: compMH.id,
      empCode: "HP-001",
      fullName: "Manoj Kumar (Helper)",
      phone: "9821100101",
      roleType: "HELPER",
      skills: "Core Cutting Support, Slurry & Scaffolding",
      baseShiftWage: 550,
      ot15Multiplier: 1.5,
      ot20Multiplier: 2.0,
      dailyBhatta: 100,
      aadhaarNo: "XXXX-XXXX-9910",
      onboardingStatus: "ACTIVE",
      joinedAt: "2024-03-01",
    },
  });

  const hpDeepak = await prisma.worker.create({
    data: {
      companyId: compMH.id,
      empCode: "HP-002",
      fullName: "Deepak Singh (Helper)",
      phone: "9821100102",
      roleType: "HELPER",
      skills: "Hilti Cleaning & Anchor Support, Breaker Support",
      baseShiftWage: 550,
      ot15Multiplier: 1.5,
      ot20Multiplier: 2.0,
      dailyBhatta: 100,
      aadhaarNo: "XXXX-XXXX-6120",
      onboardingStatus: "VERIFIED",
      joinedAt: "2025-01-05",
    },
  });

  // 3. Users
  const adminUser = await prisma.user.create({
    data: {
      name: "Ravi Chanarma",
      email: "admin@chanarma.in",
      phone: "9820011223",
      passwordHash: await bcrypt.hash("admin123", 10),
      role: "ADMIN",
      defaultCompanyId: compMH.id,
    },
  });

  const pmUser = await prisma.user.create({
    data: {
      name: "Suresh Nair",
      email: "pm@chanarma.in",
      phone: "9820011224",
      passwordHash: await bcrypt.hash("pm123", 10),
      role: "PROJECT_MANAGER",
      defaultCompanyId: compMH.id,
    },
  });

  const siteUser = await prisma.user.create({
    data: {
      name: "Vikram Patil",
      email: "site@chanarma.in",
      phone: "9820011225",
      passwordHash: await bcrypt.hash("site123", 10),
      role: "SITE_ENGINEER",
      defaultCompanyId: compMH.id,
    },
  });

  const accountsUser = await prisma.user.create({
    data: {
      name: "Priya Kulkarni",
      email: "accounts@chanarma.in",
      phone: "9820011226",
      passwordHash: await bcrypt.hash("acc123", 10),
      role: "ACCOUNTS",
      defaultCompanyId: compMH.id,
    },
  });

  await prisma.user.create({
    data: {
      name: "Ajay Sharma (Operator)",
      email: "ajay@chanarma.in",
      phone: "9821100001",
      passwordHash: await bcrypt.hash("op123", 10),
      role: "OPERATOR",
      linkedWorkerId: opAjay.id,
      defaultCompanyId: compMH.id,
    },
  });

  // 4. Circulars
  await prisma.circular.createMany({
    data: [
      {
        companyId: compMH.id,
        title: "Mandatory GPS Camera Login Before 9:15 AM",
        message:
          "All operators must upload GPS camera login and logout photos with site location in Entry Logs for attendance & OT approval.",
        priority: "URGENT",
        publishedById: adminUser.id,
        publishedBy: adminUser.name,
      },
      {
        companyId: compMH.id,
        title: "RE500 Cartridge & Diamond Segment Issue Protocol",
        message:
          "Site supervisors must record JMR / Challan numbers when issuing Hilti RE500 cartridges or 110mm core bits from store.",
        priority: "NORMAL",
        publishedById: pmUser.id,
        publishedBy: pmUser.name,
      },
    ],
  });

  // 5. Clients & Sites
  const clientTata = await prisma.client.create({
    data: {
      companyId: compMH.id,
      name: "Tata Projects Limited",
      gstin: "27AAACT4152L1Z9",
      pan: "AAACT4152L",
      stateCode: "27",
      billingAddress: "One Forbes, Dr V B Gandhi Marg, Fort, Mumbai - 400001",
      contactPerson: "Rajesh Deshmukh",
      phone: "9819044112",
      email: "billing.infra@tataprojects.com",
      defaultTdsPercent: 2.0,
      creditDays: 30,
      contactsJson: JSON.stringify([
        { name: "Rajesh Deshmukh", role: "Billing Head", phone: "9819044112" },
        { name: "Ankit Mehta", role: "Site QS", phone: "9819044118" },
      ]),
    },
  });

  const clientGodrej = await prisma.client.create({
    data: {
      companyId: compMH.id,
      name: "Godrej Construction Ltd",
      gstin: "27AAACG1111M1Z4",
      pan: "AAACG1111M",
      stateCode: "27",
      billingAddress: "Pirojshanagar, Eastern Express Hwy, Vikhroli East, Mumbai - 400079",
      contactPerson: "Neha Joshi",
      phone: "9820155223",
      email: "contracts@godrej.com",
      defaultTdsPercent: 2.0,
      creditDays: 45,
      contactsJson: JSON.stringify([
        { name: "Neha Joshi", role: "Procurement Manager", phone: "9820155223" },
      ]),
    },
  });

  const clientLntGJ = await prisma.client.create({
    data: {
      companyId: compGJ.id,
      name: "L&T Heavy Civil Infrastructure",
      gstin: "24AAACL0140P1Z6",
      pan: "AAACL0140P",
      stateCode: "24",
      billingAddress: "L&T Knowledge City, NH-8, Vadodara, Gujarat",
      contactPerson: "Kiran Patel",
      phone: "9825099881",
      email: "kiran.patel@lnt.com",
      defaultTdsPercent: 2.0,
      creditDays: 30,
    },
  });

  const siteTata = await prisma.site.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      code: "SITE-TPL-01",
      name: "Tata Projects Infrastructure",
      location: "BKC Metro Pkg-3, Mumbai",
      contactName: "Ankit Mehta",
      contactPhone: "9819044118",
      retentionPercent: 5.0,
      status: "ACTIVE",
    },
  });

  const siteGodrej = await prisma.site.create({
    data: {
      companyId: compMH.id,
      clientId: clientGodrej.id,
      code: "SITE-GDL-02",
      name: "Godrej Construction Ltd",
      location: "Vikhroli Tower-B, Mumbai",
      contactName: "Sandeep Rao",
      contactPhone: "9820155290",
      retentionPercent: 5.0,
      status: "ACTIVE",
    },
  });

  const siteLnt = await prisma.site.create({
    data: {
      companyId: compGJ.id,
      clientId: clientLntGJ.id,
      code: "SITE-LNT-01",
      name: "L&T Bullet Train Viaduct Pkg-C4",
      location: "Surat - Bilimora, Gujarat",
      contactName: "Kiran Patel",
      contactPhone: "9825099881",
      retentionPercent: 5.0,
      status: "ACTIVE",
    },
  });

  // 6. Vendors
  const vendorHilti = await prisma.vendor.create({
    data: {
      companyId: compMH.id,
      name: "Hilti India Authorized Distributors",
      gstin: "27AABCH2211K1Z8",
      category: "CONSUMABLES",
      address: "TTC Industrial Area, Turbhe, Navi Mumbai",
      contactPerson: "Manish Jain",
      phone: "9820877112",
      email: "sales@hiltidist-west.in",
      paymentTermsDays: 45,
    },
  });

  const vendorSpares = await prisma.vendor.create({
    data: {
      companyId: compMH.id,
      name: "Shree Balaji Diamond Tools & Spares",
      gstin: "27AAJCS9901R1Z1",
      category: "SPARES",
      address: "Lohar Chawl, Mumbai - 400002",
      contactPerson: "Dinesh Agarwal",
      phone: "9820344556",
      paymentTermsDays: 45,
    },
  });

  // 7. Machines & Products
  const mCore1 = await prisma.machine.create({
    data: {
      companyId: compMH.id,
      assetCode: "CE-M-01",
      name: "Hilti DD-200 Core Cutting Rig",
      type: "Core Cutting Machine",
      serialNo: "DD200-88412",
      currentStatus: "AT_SITE",
      currentSiteId: siteTata.id,
      hourlyCost: 350,
    },
  });

  const mBreaker = await prisma.machine.create({
    data: {
      companyId: compMH.id,
      assetCode: "CE-M-02",
      name: "Hilti TE-3000 AVR Breaker",
      type: "Breaker",
      serialNo: "TE3000-44120",
      currentStatus: "AT_SITE",
      currentSiteId: siteGodrej.id,
      hourlyCost: 400,
    },
  });

  const mHandCutter = await prisma.machine.create({
    data: {
      companyId: compMH.id,
      assetCode: "CE-M-03",
      name: "Husqvarna K770 Hand Cutter",
      type: "Hand Cutter",
      serialNo: "HQ-K770-991",
      currentStatus: "REPAIRING",
      hourlyCost: 220,
    },
  });

  const prodSeg = await prisma.product.create({
    data: {
      companyId: compMH.id,
      sku: "SEG-110-DM",
      name: "Diamond Segments (110mm Core Bit)",
      category: "DIAMOND_SEGMENTS",
      unit: "NOS",
      currentStock: 120,
      reorderLevel: 30,
      avgCost: 145,
    },
  });

  const prodRe500 = await prisma.product.create({
    data: {
      companyId: compMH.id,
      sku: "HIL-RE500-500ML",
      name: "Hilti HIT-RE 500 V4 (500ml Foil Pack)",
      category: "RE500_CHEMICAL",
      unit: "TUBE",
      currentStock: 48,
      reorderLevel: 15,
      avgCost: 1650,
    },
  });

  const prodArmature = await prisma.product.create({
    data: {
      companyId: compMH.id,
      sku: "SPR-ARM-DD200",
      name: "DD-200 Armature & Carbon Brush Kit",
      category: "REPAIR_SPARES",
      unit: "SET",
      currentStock: 4,
      reorderLevel: 3,
      avgCost: 4800,
    },
  });

  await prisma.product.create({
    data: {
      companyId: compMH.id,
      sku: "WIR-DIA-11MM",
      name: "Diamond Wire Rope 11mm (40 Beads/m)",
      category: "WIRE",
      unit: "MTR",
      currentStock: 65,
      reorderLevel: 20,
      avgCost: 1250,
    },
  });

  // 8. Quotation & Work Orders with Version Control + Variation Sheet
  const quote1 = await prisma.quotation.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      siteId: siteTata.id,
      quoteNo: "CE/QT/26-27/001",
      quoteDate: addDays(today, -40),
      title: "RCC Core Cutting & Hilti RE500 Anchoring Works - BKC Pkg 3",
      itemsJson: JSON.stringify([
        { description: "110mm RCC Core Cutting", unit: "NOS", qty: 200, rate: 850, amount: 170000 },
        { description: "16mm Rebar Hilti RE500 Anchoring", unit: "NOS", qty: 500, rate: 420, amount: 210000 },
      ]),
      totalAmount: 380000,
      currentVersion: 1,
      status: "APPROVED",
      createdById: pmUser.id,
      updatedById: adminUser.id,
    },
  });

  await prisma.documentVersion.create({
    data: {
      entityType: "QUOTATION",
      entityId: quote1.id,
      versionNo: 1,
      snapshotJson: JSON.stringify(quote1),
      changeNote: "Initial Approved Quotation",
      editedById: pmUser.id,
      editedByName: pmUser.name,
    },
  });

  const wo1 = await prisma.workOrder.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      siteId: siteTata.id,
      quotationId: quote1.id,
      woNo: "CE/WO/26-27/001",
      woDate: addDays(today, -35),
      title: "BKC Metro Pkg-3 Core Cutting & Chemical Anchoring",
      itemsJson: JSON.stringify([
        { typeOfWork: "Core Cutting", description: "110mm RCC Core Cutting (up to 300mm depth)", unit: "NOS", rate: 850, qty: 200, amount: 170000 },
        { typeOfWork: "Hilti", description: "16mm Rebar Hilti RE500 Chemical Anchoring", unit: "NOS", rate: 420, qty: 500, amount: 210000 },
        { typeOfWork: "Core Cutting", description: "150mm RCC Core Cutting (Variation Add-on)", unit: "NOS", rate: 1150, qty: 50, amount: 57500 },
      ]),
      currentVersion: 2,
      contractValue: 437500,
      status: "AMENDED",
      createdById: pmUser.id,
      updatedById: adminUser.id,
    },
  });

  const vs1 = await prisma.variationSheet.create({
    data: {
      companyId: compMH.id,
      workOrderId: wo1.id,
      variationNo: "CE/VS/26-27/001",
      date: addDays(today, -10),
      reason: "Additional 50 Nos 150mm Core Cutting requested by Tata Site QS",
      itemsJson: JSON.stringify([
        { description: "150mm RCC Core Cutting", unit: "NOS", qty: 50, rate: 1150, amount: 57500 },
      ]),
      netDeltaAmount: 57500,
      createdVersionNo: 2,
      approvedById: adminUser.id,
      createdById: pmUser.id,
    },
  });

  await prisma.documentVersion.createMany({
    data: [
      {
        entityType: "WORK_ORDER",
        entityId: wo1.id,
        versionNo: 1,
        snapshotJson: JSON.stringify({ woNo: wo1.woNo, contractValue: 380000 }),
        changeNote: "Original Work Order Approved",
        editedById: pmUser.id,
        editedByName: pmUser.name,
      },
      {
        entityType: "WORK_ORDER",
        entityId: wo1.id,
        versionNo: 2,
        snapshotJson: JSON.stringify({ woNo: wo1.woNo, contractValue: 437500 }),
        changeNote: "Amended via Variation Sheet CE/VS/26-27/001 (+₹57,500)",
        variationSheetId: vs1.id,
        editedById: adminUser.id,
        editedByName: adminUser.name,
      },
    ],
  });

  const wo2 = await prisma.workOrder.create({
    data: {
      companyId: compMH.id,
      clientId: clientGodrej.id,
      siteId: siteGodrej.id,
      woNo: "CE/WO/26-27/002",
      woDate: addDays(today, -20),
      title: "Godrej Tower-B Drilling, Breaker & Pile Breaking",
      itemsJson: JSON.stringify([
        { typeOfWork: "Only Drilling", description: "20mm Tie-Rod Drilling", unit: "NOS", rate: 140, qty: 600, amount: 84000 },
        { typeOfWork: "Breaker with Operator", description: "TE-3000 Breaker Chipping", unit: "HRS", rate: 950, qty: 120, amount: 114000 },
      ]),
      currentVersion: 1,
      contractValue: 198000,
      status: "APPROVED",
      createdById: pmUser.id,
    },
  });

  // 9. Operator GPS Photo Input Submissions
  const subApproved = await prisma.operatorInputSubmission.create({
    data: {
      companyId: compMH.id,
      workerId: opAjay.id,
      siteId: siteTata.id,
      workOrderId: wo1.id,
      date: todayStr,
      loginTime: "09:00",
      logoutTime: "18:00",
      loginGpsLatLng: "19.0652, 72.8685",
      logoutGpsLatLng: "19.0654, 72.8683",
      loginAddress: "BKC Metro Station Site Gate 2, Mumbai",
      workType: "Core Cutting",
      notes: "GPS selfie verified at BKC Metro Pkg-3",
      approvalStatus: "APPROVED",
      approvedById: siteUser.id,
      approvedByName: siteUser.name,
      approvedAt: new Date(),
    },
  });

  await prisma.operatorInputSubmission.create({
    data: {
      companyId: compMH.id,
      workerId: opVijay.id,
      siteId: siteGodrej.id,
      workOrderId: wo2.id,
      date: todayStr,
      loginTime: "09:05",
      logoutTime: "20:30",
      loginGpsLatLng: "19.1075, 72.9278",
      loginAddress: "Godrej Construction Tower-B, Vikhroli East",
      workType: "Breaker with Operator",
      notes: "OT worked till 8:30 PM for podium slab breaking",
      approvalStatus: "PENDING",
    },
  });

  // 10. Today Entry & Yesterday OT / Multi-Site Entries + Monthly Matrix days
  await prisma.dailyScheduleEntry.createMany({
    data: [
      {
        companyId: compMH.id,
        date: todayStr,
        workerId: opAjay.id,
        siteId: siteTata.id,
        workOrderId: wo1.id,
        shiftSlot: "SHIFT_1",
        attendance: "PRESENT",
        startTime: "09:00",
        endTime: "18:00",
        shiftFactor: 1.0,
        typeOfWork: "Core Cutting",
        workFormatJson: JSON.stringify({ "Diameter (mm)": "110", "Depth (mm)": "250", "No. of Cores": "14" }),
        additionalCost: 250,
        workStatus: "ON_PROGRESS",
        logisticsStatus: "SEND_TO_SITE",
        challanJmrRef: "JMR-104",
        remarks: "Working smoothly with helper Manoj",
        sourceSubmissionId: subApproved.id,
        createdById: siteUser.id,
      },
      {
        companyId: compMH.id,
        date: todayStr,
        workerId: opVijay.id,
        siteId: siteGodrej.id,
        workOrderId: wo2.id,
        shiftSlot: "SHIFT_1",
        attendance: "PRESENT",
        startTime: "09:00",
        endTime: "20:30",
        shiftFactor: 1.5,
        typeOfWork: "Breaker with Operator",
        workFormatJson: JSON.stringify({ "Machine Code": "CE-M-02", "Hours Run": "10.5" }),
        additionalCost: 150,
        workStatus: "WORK_STARTED",
        logisticsStatus: "SITE_TO_SITE",
        challanJmrRef: "JMR-105",
        remarks: "Extended till 20:30 (1.5x OT)",
        createdById: siteUser.id,
      },
      {
        companyId: compMH.id,
        date: todayStr,
        workerId: opSanjay.id,
        siteId: siteTata.id,
        workOrderId: wo1.id,
        shiftSlot: "SHIFT_1",
        attendance: "HALF_DAY",
        startTime: "09:00",
        endTime: "13:30",
        shiftFactor: 0.5,
        typeOfWork: "Hilti",
        workFormatJson: JSON.stringify({ "Rebar Dia (mm)": "16", "Hole Dia (mm)": "20", "Anchors (Nos)": "32" }),
        additionalCost: 0,
        workStatus: "HOLD_CLIENT_FAULT",
        logisticsStatus: "RETURN_TO_OFFICE",
        remarks: "Client slab drawing revision hold after lunch",
        createdById: siteUser.id,
      },
      // Yesterday multi-site example: Ajay worked Tata (09:00-18:00) + Godrej Shift 2 (14:30-21:00)
      {
        companyId: compMH.id,
        date: yesterdayStr,
        workerId: opAjay.id,
        siteId: siteTata.id,
        workOrderId: wo1.id,
        shiftSlot: "SHIFT_1",
        attendance: "PRESENT",
        startTime: "09:00",
        endTime: "18:00",
        shiftFactor: 1.0,
        typeOfWork: "Core Cutting",
        additionalCost: 200,
        workStatus: "WORK_DONE",
        logisticsStatus: "SITE_TO_SITE",
        challanJmrRef: "JMR-099",
        remarks: "Completed north shaft cores",
        createdById: siteUser.id,
      },
      {
        companyId: compMH.id,
        date: yesterdayStr,
        workerId: opAjay.id,
        siteId: siteGodrej.id,
        workOrderId: wo2.id,
        shiftSlot: "SHIFT_2",
        attendance: "PRESENT",
        startTime: "14:30",
        endTime: "21:00",
        shiftFactor: 1.5,
        typeOfWork: "Only Drilling",
        additionalCost: 300,
        workStatus: "ON_PROGRESS",
        logisticsStatus: "SEND_TO_SITE",
        challanJmrRef: "JMR-100",
        remarks: "Urgent evening shift at Godrej Tower-B",
        createdById: siteUser.id,
      },
    ],
  });

  // 11. Daily Work Done (2 Pending in Queue + 1 Saved in Work Done Summary)
  await prisma.dailyWorkDone.createMany({
    data: [
      {
        companyId: compMH.id,
        date: todayStr,
        siteId: siteTata.id,
        workOrderId: wo1.id,
        operatorId: opAjay.id,
        pairedHelperIdsJson: JSON.stringify([hpManoj.id]),
        typeOfWork: "Core Cutting",
        workDetailsJson: JSON.stringify({ diameterMm: 110, depthMm: 250, cores: 14, segmentsUsed: 4 }),
        quantityDone: 14,
        unit: "NOS",
        rateApplied: 850,
        computedRevenue: 11900,
        machineId: mCore1.id,
        challanJmrNo: "JMR-104",
        isSavedToSummary: false,
      },
      {
        companyId: compMH.id,
        date: todayStr,
        siteId: siteGodrej.id,
        workOrderId: wo2.id,
        operatorId: opVijay.id,
        pairedHelperIdsJson: JSON.stringify([hpDeepak.id]),
        typeOfWork: "Breaker with Operator",
        workDetailsJson: JSON.stringify({ hours: 10.5, areaSqm: 18 }),
        quantityDone: 10.5,
        unit: "HRS",
        rateApplied: 950,
        computedRevenue: 9975,
        machineId: mBreaker.id,
        challanJmrNo: "JMR-105",
        isSavedToSummary: false,
      },
      {
        companyId: compMH.id,
        date: yesterdayStr,
        siteId: siteTata.id,
        workOrderId: wo1.id,
        operatorId: opAjay.id,
        pairedHelperIdsJson: JSON.stringify([hpManoj.id]),
        typeOfWork: "Core Cutting",
        workDetailsJson: JSON.stringify({ diameterMm: 110, depthMm: 300, cores: 18, segmentsUsed: 5 }),
        quantityDone: 18,
        unit: "NOS",
        rateApplied: 850,
        computedRevenue: 15300,
        machineId: mCore1.id,
        challanJmrNo: "JMR-099",
        isSavedToSummary: true,
        savedAt: new Date(),
        savedById: siteUser.id,
        savedByName: siteUser.name,
      },
    ],
  });

  // 12. Advances Taken By Operator (Monthly Matrix Sample)
  await prisma.workerAdvance.createMany({
    data: [
      {
        companyId: compMH.id,
        workerId: opAjay.id,
        siteId: siteTata.id,
        date: `${monthPrefix}-02`,
        amount: 2000,
        paymentMode: "UPI",
        reason: "Site mess & travel advance",
        approvalStatus: "APPROVED",
        paidStatus: "PAID",
        paymentRef: "UPI-441209",
        approvedById: adminUser.id,
      },
      {
        companyId: compMH.id,
        workerId: opAjay.id,
        siteId: siteTata.id,
        date: `${monthPrefix}-10`,
        amount: 10000,
        paymentMode: "BANK_TRANSFER",
        reason: "Family medical emergency",
        approvalStatus: "APPROVED",
        paidStatus: "PAID",
        paymentRef: "NEFT-881201",
        approvedById: adminUser.id,
      },
      {
        companyId: compMH.id,
        workerId: opVijay.id,
        siteId: siteGodrej.id,
        date: `${monthPrefix}-04`,
        amount: 3500,
        paymentMode: "CASH",
        reason: "Weekly site expense",
        approvalStatus: "PENDING_ADMIN",
        paidStatus: "UNPAID",
        recordedById: siteUser.id,
      },
    ],
  });

  // 13. Purchase Bills (Sales Invoice Received - 45-Day Countdown)
  const billDate1 = addDays(today, -39); // 6 days left in 45-day countdown!
  const billDate2 = addDays(today, -12); // 33 days left
  const pb1 = await prisma.purchaseBill.create({
    data: {
      companyId: compMH.id,
      vendorId: vendorHilti.id,
      billNo: "HIL/26-27/8841",
      billDate: billDate1,
      dueDate: addDays(new Date(billDate1), 45),
      category: "CONSUMABLES",
      itemsJson: JSON.stringify([
        { productId: prodRe500.id, name: prodRe500.name, qty: 20, rate: 1650, amount: 33000 },
      ]),
      taxableAmount: 33000,
      gstAmount: 5940,
      totalAmount: 38940,
      paidAmount: 0,
      approvalStatus: "APPROVED",
      reconcileStatus: "UNPAID",
      approvedById: adminUser.id,
      createdById: accountsUser.id,
    },
  });

  const pb2 = await prisma.purchaseBill.create({
    data: {
      companyId: compMH.id,
      vendorId: vendorSpares.id,
      billNo: "SBD/26-27/119",
      billDate: billDate2,
      dueDate: addDays(new Date(billDate2), 45),
      category: "REPAIR_SPARES",
      itemsJson: JSON.stringify([
        { productId: prodSeg.id, name: prodSeg.name, qty: 60, rate: 145, amount: 8700 },
        { productId: prodArmature.id, name: prodArmature.name, qty: 2, rate: 4800, amount: 9600 },
      ]),
      taxableAmount: 18300,
      gstAmount: 3294,
      totalAmount: 21594,
      paidAmount: 0,
      approvalStatus: "PENDING_ADMIN",
      reconcileStatus: "UNPAID",
      createdById: accountsUser.id,
    },
  });

  // 14. Delivery Challan, Fleet Logs & Repairing Utilization
  const dc1 = await prisma.deliveryChallan.create({
    data: {
      companyId: compMH.id,
      dcNo: "CE/DC/26-27/001",
      date: addDays(today, -3),
      siteId: siteTata.id,
      direction: "OUTWARD_TO_SITE",
      itemsJson: JSON.stringify([
        { productId: prodRe500.id, name: prodRe500.name, qty: 10, unit: "TUBE" },
        { productId: prodSeg.id, name: prodSeg.name, qty: 24, unit: "NOS" },
      ]),
      machineIdsJson: JSON.stringify([mCore1.id]),
      operatorId: opAjay.id,
      remarks: "Dispatched for BKC Metro Pkg-3",
      status: "DELIVERED",
      createdById: pmUser.id,
    },
  });

  await prisma.stockMovement.createMany({
    data: [
      {
        companyId: compMH.id,
        productId: prodRe500.id,
        purchaseBillId: pb1.id,
        date: billDate1,
        direction: "INWARD",
        qty: 20,
        unitCost: 1650,
        remarks: "Purchase Bill HIL/26-27/8841",
        createdById: accountsUser.id,
      },
      {
        companyId: compMH.id,
        productId: prodRe500.id,
        siteId: siteTata.id,
        challanId: dc1.id,
        date: addDays(today, -3),
        direction: "OUTWARD",
        qty: 10,
        unitCost: 1650,
        remarks: "Issued via CE/DC/26-27/001",
        createdById: pmUser.id,
      },
    ],
  });

  await prisma.machineFleetLog.create({
    data: {
      companyId: compMH.id,
      machineId: mCore1.id,
      date: addDays(today, -3),
      logisticsAction: "SEND_TO_SITE",
      fromLocation: "Andheri Office Store",
      toLocation: "Tata Projects Infrastructure",
      operatorId: opAjay.id,
      challanId: dc1.id,
      remarks: "Deployed with 110mm & 150mm core barrels",
      createdById: pmUser.id,
    },
  });

  await prisma.repairingUtilization.create({
    data: {
      companyId: compMH.id,
      machineId: mHandCutter.id,
      date: yesterdayStr,
      issueDescription: "Starter coil and blade guard bearing replacement",
      vendorOrInternal: "INTERNAL",
      sparePartsJson: JSON.stringify([
        { productId: prodArmature.id, name: prodArmature.name, qty: 1, unitCost: 4800, amount: 4800 },
      ]),
      sparesCost: 4800,
      laborCharge: 1200,
      totalRepairCost: 6000,
      loggedById: pmUser.id,
    },
  });

  // 15. Billing Documents (TI, PI, CN, DN, RA Bill) + Version Control + Receipts
  const ti1 = await prisma.billingDocument.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      siteId: siteTata.id,
      workOrderId: wo1.id,
      docCategory: "TI",
      docNo: "CE/TI/26-27/001",
      docDate: addDays(today, -15),
      dueDate: addDays(today, 15),
      currentVersion: 1,
      itemsJson: JSON.stringify([
        { description: "110mm RCC Core Cutting", hsnSac: "9954", unit: "NOS", qty: 120, rate: 850, gstRate: 18, amount: 102000 },
        { description: "16mm Rebar Hilti RE500 Anchoring", hsnSac: "9954", unit: "NOS", qty: 200, rate: 420, gstRate: 18, amount: 84000 },
      ]),
      taxableSubtotal: 186000,
      cgst: 16740,
      sgst: 16740,
      igst: 0,
      grossTotal: 219480,
      cnAppliedDeduction: 11800,
      netEffectiveValue: 207680,
      tdsPercent: 2.0,
      tdsDeducted: 3720,
      retentionPercent: 5.0,
      retentionHeld: 9300,
      amountCollected: 100000,
      balanceOutstanding: 94660,
      status: "PARTIALLY_PAID",
      notes: "RA Bill #01 Certified Tax Invoice",
      createdById: accountsUser.id,
    },
  });

  const cn1 = await prisma.billingDocument.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      siteId: siteTata.id,
      workOrderId: wo1.id,
      docCategory: "CN",
      docNo: "CE/CN/26-27/001",
      docDate: addDays(today, -8),
      dueDate: addDays(today, -8),
      currentVersion: 1,
      linkedInvoiceId: ti1.id,
      itemsJson: JSON.stringify([
        { description: "Rate revision / quantity deduction on 110mm Core Cutting (11.76 Nos adj)", hsnSac: "9954", unit: "NOS", qty: 1, rate: 10000, gstRate: 18, amount: 10000 },
      ]),
      taxableSubtotal: 10000,
      cgst: 900,
      sgst: 900,
      igst: 0,
      grossTotal: 11800,
      netEffectiveValue: 11800,
      balanceOutstanding: 0,
      status: "ISSUED",
      notes: "Applied against CE/TI/26-27/001",
      createdById: accountsUser.id,
    },
  });

  await prisma.billingDocument.create({
    data: {
      companyId: compMH.id,
      clientId: clientGodrej.id,
      siteId: siteGodrej.id,
      workOrderId: wo2.id,
      docCategory: "PI",
      docNo: "CE/PI/26-27/001",
      docDate: addDays(today, -5),
      dueDate: addDays(today, 25),
      currentVersion: 1,
      itemsJson: JSON.stringify([
        { description: "20mm Tie-Rod Drilling", hsnSac: "9954", unit: "NOS", qty: 300, rate: 140, gstRate: 18, amount: 42000 },
        { description: "TE-3000 Breaker Chipping", hsnSac: "9954", unit: "HRS", qty: 50, rate: 950, gstRate: 18, amount: 47500 },
      ]),
      taxableSubtotal: 89500,
      cgst: 8055,
      sgst: 8055,
      igst: 0,
      grossTotal: 105610,
      netEffectiveValue: 105610,
      tdsPercent: 2.0,
      tdsDeducted: 1790,
      retentionPercent: 5.0,
      retentionHeld: 4475,
      balanceOutstanding: 99345,
      status: "ISSUED",
      notes: "Proforma Invoice submitted for QS verification",
      createdById: accountsUser.id,
    },
  });

  await prisma.documentVersion.createMany({
    data: [
      {
        entityType: "BILLING_DOC",
        entityId: ti1.id,
        versionNo: 1,
        snapshotJson: JSON.stringify(ti1),
        changeNote: "Initial Tax Invoice issued",
        editedById: accountsUser.id,
        editedByName: accountsUser.name,
      },
      {
        entityType: "BILLING_DOC",
        entityId: cn1.id,
        versionNo: 1,
        snapshotJson: JSON.stringify(cn1),
        changeNote: "Credit Note issued against CE/TI/26-27/001",
        editedById: accountsUser.id,
        editedByName: accountsUser.name,
      },
    ],
  });

  // Cash & Cheque Receipts (with cheque clearance countdown)
  await prisma.cashReceipt.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      billingDocumentId: ti1.id,
      receiptNo: "CR-2627-001",
      date: addDays(today, -6),
      amount: 40000,
      receivedBy: accountsUser.name,
      reconciled: true,
      remarks: "Part NEFT/Cash settlement against CE/TI/26-27/001",
      createdById: accountsUser.id,
    },
  });

  await prisma.chequeReceipt.create({
    data: {
      companyId: compMH.id,
      clientId: clientTata.id,
      billingDocumentId: ti1.id,
      chequeNo: "CHQ-774120",
      bankName: "HDFC Bank - Fort",
      chequeDate: addDays(today, 4), // 4 days countdown to cheque date!
      amount: 60000,
      claimStatus: "DEPOSITED",
      reconciled: false,
      remarks: "PDC against RA Bill #01",
      createdById: accountsUser.id,
    },
  });

  // 16. Payables (Admin Approval-Gated!) & Petty Cash
  await prisma.payableRequest.createMany({
    data: [
      {
        companyId: compMH.id,
        payableType: "MATERIAL_PURCHASE",
        referenceId: pb1.id,
        referenceNo: pb1.billNo,
        partyName: vendorHilti.name,
        amount: 38940,
        dueDate: pb1.dueDate,
        description: "RE500 Cartridge stock bill (45-day countdown)",
        approvalStatus: "APPROVED",
        approvedById: adminUser.id,
        approvedByName: adminUser.name,
        approvedAt: new Date(),
        paymentStatus: "READY_TO_PAY",
        createdById: accountsUser.id,
      },
      {
        companyId: compMH.id,
        payableType: "MATERIAL_PURCHASE",
        referenceId: pb2.id,
        referenceNo: pb2.billNo,
        partyName: vendorSpares.name,
        amount: 21594,
        dueDate: pb2.dueDate,
        description: "Diamond Segments & DD-200 Armature Spares",
        approvalStatus: "PENDING_ADMIN",
        paymentStatus: "LOCKED_UNTIL_APPROVED",
        createdById: accountsUser.id,
      },
      {
        companyId: compMH.id,
        payableType: "UTILITY_BILL",
        referenceNo: "MSEB-APR-26",
        partyName: "Adani Electricity / Godown Power",
        amount: 6450,
        dueDate: addDays(today, 7),
        description: "Workshop & Testing Bay Electricity Bill",
        approvalStatus: "PENDING_ADMIN",
        paymentStatus: "LOCKED_UNTIL_APPROVED",
        createdById: accountsUser.id,
      },
      {
        companyId: compMH.id,
        payableType: "SALARY_ADVANCE",
        partyName: opVijay.fullName,
        siteId: siteGodrej.id,
        amount: 3500,
        dueDate: todayStr,
        description: "Weekly site advance request for Vijay Yadav",
        approvalStatus: "PENDING_ADMIN",
        paymentStatus: "LOCKED_UNTIL_APPROVED",
        createdById: siteUser.id,
      },
    ],
  });

  await prisma.pettyCashEntry.createMany({
    data: [
      {
        companyId: compMH.id,
        userId: siteUser.id,
        siteId: siteTata.id,
        date: yesterdayStr,
        type: "EXPENSE",
        category: "TRAVEL_AUTO",
        amount: 650,
        description: "Core machine transport auto & diesel generator fuel",
        approvalStatus: "APPROVED",
        paidStatus: "PAID",
        reconciled: true,
        approvedById: adminUser.id,
      },
      {
        companyId: compMH.id,
        userId: siteUser.id,
        siteId: siteGodrej.id,
        date: todayStr,
        type: "SUSPENSE",
        category: "SITE_FOOD_WATER",
        amount: 420,
        description: "Night OT crew tea & snacks",
        approvalStatus: "PENDING_ADMIN",
        paidStatus: "UNPAID",
        reconciled: false,
      },
    ],
  });

  // 17. Escalation & Estimation Samples
  await prisma.escalationRecord.create({
    data: {
      companyId: compMH.id,
      siteId: siteTata.id,
      workOrderId: wo1.id,
      type: "WO_AMENDMENT",
      challanRef: "JMR-104",
      variationSheetId: vs1.id,
      date: addDays(today, -10),
      description: "Extra depth 150mm core cutting escalation approved via VS-001",
      escalatedAmount: 57500,
      status: "APPROVED",
      loggedById: pmUser.id,
    },
  });

  await prisma.estimationSheet.create({
    data: {
      companyId: compMH.id,
      siteId: siteTata.id,
      clientId: clientTata.id,
      type: "RE500_CONSUMPTION",
      title: "BKC Tower Core Wall - 16mm Rebar Anchoring (500 Nos)",
      inputsJson: JSON.stringify({
        rebarDiaMm: 16,
        holeDiaMm: 20,
        embedDepthMm: 160,
        anchorCount: 500,
        wastagePercent: 10,
      }),
      calculatedQty: 21,
      estimatedCost: 34650,
      quotedRevenue: 210000,
      createdById: pmUser.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      entityType: "SYSTEM",
      entityId: compMH.id,
      action: "CREATE",
      summary: "CEOS initial Chanarma Enterprises dataset seeded",
      userId: adminUser.id,
      userName: adminUser.name,
    },
  });

  console.log("CEOS database seeded successfully!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
