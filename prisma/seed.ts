/** Demo data: invented people only. Safe to run twice (it does nothing the second time). */
import { PrismaClient, type PaymentMode, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { financialYear, formatBillNo } from "../src/lib/billing";
import { formatPaise } from "../src/lib/money";

const db = new PrismaClient();

const DEMO_PASSWORD = process.env.SEED_PASSWORD || "ClinicBill@123";
const PATIENT_COUNT = 30;
const BILL_COUNT = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

const USERS = [
  { name: "Asha Admin", phone: "9000000001", role: "ADMIN" },
  { name: "Charu Clerk", phone: "9000000002", role: "CLERK" },
  { name: "Manoj Clerk", phone: "9000000003", role: "CLERK" },
  { name: "Anil Accounts", phone: "9000000004", role: "ACCOUNTS" },
] as const;

/** [English name, Hindi name, rate in whole rupees] */
const SERVICES: Record<string, [string, string, number][]> = {
  Consultation: [
    ["General physician consultation", "सामान्य चिकित्सक परामर्श", 300],
    ["Specialist consultation", "विशेषज्ञ परामर्श", 600],
    ["Follow-up consultation", "अनुवर्ती परामर्श", 150],
    ["Emergency consultation", "आपातकालीन परामर्श", 800],
    ["Paediatric consultation", "बाल रोग परामर्श", 400],
    ["Gynaecology consultation", "स्त्री रोग परामर्श", 500],
  ],
  Laboratory: [
    ["Complete blood count", "संपूर्ण रक्त गणना", 250],
    ["Blood sugar fasting", "खाली पेट रक्त शर्करा", 80],
    ["Blood sugar post-meal", "भोजन के बाद रक्त शर्करा", 80],
    ["Lipid profile", "लिपिड प्रोफ़ाइल", 500],
    ["Liver function test", "यकृत कार्य परीक्षण", 550],
    ["Kidney function test", "गुर्दा कार्य परीक्षण", 550],
    ["Thyroid profile", "थायरॉइड प्रोफ़ाइल", 450],
    ["Urine routine", "मूत्र सामान्य जाँच", 100],
  ],
  Radiology: [
    ["X-ray chest", "छाती का एक्स-रे", 350],
    ["X-ray limb", "हाथ-पैर का एक्स-रे", 400],
    ["Ultrasound abdomen", "पेट का अल्ट्रासाउंड", 900],
    ["Ultrasound pelvis", "श्रोणि का अल्ट्रासाउंड", 800],
    ["ECG", "ईसीजी", 200],
    ["Echocardiography", "इकोकार्डियोग्राफी", 1500],
  ],
  Procedure: [
    ["Dressing small", "छोटी ड्रेसिंग", 150],
    ["Dressing large", "बड़ी ड्रेसिंग", 350],
    ["Injection intramuscular", "मांसपेशी में इंजेक्शन", 50],
    ["IV drip administration", "आईवी ड्रिप लगाना", 200],
    ["Nebulisation", "नेबुलाइज़ेशन", 120],
    ["Suturing", "टाँके लगाना", 700],
    ["Suture removal", "टाँके हटाना", 200],
    ["Plaster application", "प्लास्टर लगाना", 900],
  ],
  "Room and nursing": [
    ["General ward bed per day", "सामान्य वार्ड बिस्तर प्रतिदिन", 800],
    ["Semi-private room per day", "अर्ध-निजी कमरा प्रतिदिन", 1500],
    ["Private room per day", "निजी कमरा प्रतिदिन", 2500],
    ["ICU bed per day", "आईसीयू बिस्तर प्रतिदिन", 5000],
    ["Nursing charge per day", "नर्सिंग शुल्क प्रतिदिन", 400],
    ["Oxygen per day", "ऑक्सीजन प्रतिदिन", 700],
  ],
  Other: [
    ["Registration fee", "पंजीकरण शुल्क", 50],
    ["Medical certificate", "चिकित्सा प्रमाणपत्र", 200],
    ["Ambulance local", "स्थानीय एम्बुलेंस", 1000],
    ["Physiotherapy session", "फ़िज़ियोथेरेपी सत्र", 350],
    ["Dental scaling", "दाँतों की सफ़ाई", 800],
    ["Vision test", "दृष्टि जाँच", 150],
  ],
};

const FIRST_NAMES = ["Aarav", "Bhavna", "Chetan", "Divya", "Eshan", "Falguni", "Gaurav", "Hema", "Ishaan", "Jyoti"];
const LAST_NAMES = ["Testwala", "Demokar", "Namuna"]; // deliberately not real surnames

/** Small fixed-seed generator so every demo install looks the same. */
function randomSource(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

async function seed(tx: Prisma.TransactionClient, passwordHash: string): Promise<void> {
  const random = randomSource(20261214);
  const pick = <T>(items: readonly T[]): T => items[random(items.length)] as T;
  const now = Date.now();

  await tx.hospital.create({
    data: {
      name: "Sanjeevani Demo Hospital",
      address: "1 Sample Road, Demo Nagar, Jaipur 302000",
      phone: "0140-0000000",
      registrationNo: "DEMO/0000",
      billFooter: "This is sample data. Get well soon.",
      settings: { discountLimitPercent: { CLERK: 10, ADMIN: 100 } },
    },
  });

  const users = [];
  for (const user of USERS) {
    users.push(await tx.user.create({ data: { ...user, passwordHash } }));
  }
  const clerks = users.filter((user) => user.role === "CLERK");
  const admin = users.find((user) => user.role === "ADMIN")!;

  const services = [];
  for (const [category, rows] of Object.entries(SERVICES)) {
    for (const [nameEn, nameHi, rupees] of rows) {
      services.push(await tx.service.create({ data: { category, nameEn, nameHi, ratePaise: rupees * 100 } }));
    }
  }
  const opdServices = services.filter((service) => service.category !== "Room and nursing");

  const patients = [];
  for (let i = 0; i < PATIENT_COUNT; i += 1) {
    patients.push(
      await tx.patient.create({
        data: {
          uhid: `UH${String(i + 1).padStart(6, "0")}`,
          name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[Math.floor(i / FIRST_NAMES.length)]}`,
          phone: `90000001${String(i).padStart(2, "0")}`,
          age: 1 + random(85),
          sex: i % 2 === 0 ? "MALE" : "FEMALE",
          createdAt: new Date(now - 31 * DAY_MS),
        },
      }),
    );
  }
  await tx.counter.create({ data: { key: "UHID", value: PATIENT_COUNT } });

  const sequenceByYear = new Map<string, number>();
  let billedPaise = 0;

  // Oldest first, so bill numbers follow time.
  for (let i = 0; i < BILL_COUNT; i += 1) {
    const createdAt = new Date(now - Math.floor(((BILL_COUNT - 1 - i) * 30 * DAY_MS) / BILL_COUNT));
    const fy = financialYear(createdAt);
    const sequence = (sequenceByYear.get(fy) ?? 0) + 1;
    sequenceByYear.set(fy, sequence);

    const chosen = new Map(Array.from({ length: 1 + random(4) }, () => pick(opdServices)).map((s) => [s.id, s]));
    const items = [...chosen.values()].map((service) => ({
      serviceId: service.id,
      name: service.nameEn,
      nameHi: service.nameHi,
      category: service.category,
      ratePaise: service.ratePaise,
      qty: 1,
      amountPaise: service.ratePaise,
    }));
    const subtotalPaise = items.reduce((sum, item) => sum + item.amountPaise, 0);
    const discountPaise = i % 7 === 0 ? Math.floor(subtotalPaise / 20) : 0; // 5 percent
    const totalPaise = subtotalPaise - discountPaise;

    const cancelled = i % 20 === 13;
    const clerk = pick(clerks);
    // Every 10th bill is on credit, every 9th is part paid, the rest are paid in full.
    const paidPaise = cancelled || i % 10 === 4 ? 0 : i % 9 === 5 ? Math.floor(totalPaise / 2) : totalPaise;
    const mode = pick<PaymentMode>(["CASH", "CASH", "CASH", "UPI", "UPI", "CARD"]);

    const bill = await tx.bill.create({
      data: {
        billNo: formatBillNo(fy, sequence),
        fy,
        kind: "OPD",
        patientId: pick(patients).id,
        subtotalPaise,
        discountPaise,
        totalPaise,
        status: cancelled ? "CANCELLED" : "ACTIVE",
        cancelReason: cancelled ? "Entered for the wrong patient (sample)" : null,
        cancelledAt: cancelled ? createdAt : null,
        createdById: clerk.id,
        createdAt,
        items: { create: items },
        payments:
          paidPaise > 0
            ? { create: { kind: "PAYMENT", mode, amountPaise: paidPaise, receivedById: clerk.id, at: createdAt } }
            : undefined,
      },
    });

    if (cancelled) {
      await tx.auditLog.create({
        data: { actorUserId: admin.id, action: "BILL_CANCEL", entity: "Bill", entityId: bill.id, at: createdAt },
      });
    } else {
      billedPaise += totalPaise;
    }
  }

  await tx.counter.createMany({
    data: [...sequenceByYear].map(([fy, value]) => ({ key: `BILL:${fy}`, value })),
  });

  console.log(`Seeded ${services.length} services, ${PATIENT_COUNT} patients, ${BILL_COUNT} bills.`);
  console.log(`Total of active bills: ${formatPaise(billedPaise)}`);
}

async function main(): Promise<void> {
  if ((await db.user.count()) > 0) {
    console.log("Database already has users. Nothing to seed.");
    return;
  }
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  await db.$transaction((tx) => seed(tx, passwordHash), { timeout: 60_000 });
  console.log(`Demo logins: ${USERS.map((u) => `${u.role} ${u.phone}`).join(", ")}`);
  console.log("Password: the SEED_PASSWORD value, or the default in README.md. Change it before real use.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
