import path from "node:path";
import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { hashPassword, hashVerificationAnswer } from "./security";
import { createNotification, recordStatusEvent } from "./notifications";
import { runGlobalMatcher } from "./matcher";

function relativeDate(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function seedDatabaseIfEmpty(db: DatabaseSync) {
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM users").get() as {
    cnt: number;
  };
  if (countRow.cnt > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (id, email, password_hash, name, role, phone, department, avatar_color, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?))`
  );

  insertUser.run(
    "usr_admin",
    "admin@traceback.local",
    hashPassword("AdminPass123!"),
    "Elena Rostova",
    "ADMIN",
    "+1 (555) 010-1001",
    "Campus Security & Admin",
    "#0F766E",
    "-30 days"
  );
  insertUser.run(
    "usr_mod",
    "mod@traceback.local",
    hashPassword("ModPass123!"),
    "Marcus Chen",
    "MODERATOR",
    "+1 (555) 010-2002",
    "Student Services Desk",
    "#2563EB",
    "-28 days"
  );
  insertUser.run(
    "usr_maya",
    "maya@traceback.local",
    hashPassword("UserPass123!"),
    "Maya Lin",
    "USER",
    "+1 (555) 010-3003",
    "Computer Science",
    "#D97706",
    "-20 days"
  );
  insertUser.run(
    "usr_liam",
    "liam@traceback.local",
    hashPassword("UserPass123!"),
    "Liam Patel",
    "USER",
    "+1 (555) 010-4004",
    "Mechanical Engineering",
    "#7C3AED",
    "-18 days"
  );

  const insertReport = db.prepare(
    `INSERT INTO item_reports (
      id, reporter_id, type, title, description, category, brand, color, secondary_color,
      serial_or_id_hint, distinguishing_marks, location_zone, location_detail,
      incident_date, incident_time, reward_amount, status,
      verification_question_1, verification_answer_hash_1,
      verification_question_2, verification_answer_hash_2,
      contact_preference, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`
  );

  const reports = [
    {
      id: "rpt_lost_headphones",
      reporterId: "usr_maya",
      type: "LOST",
      title: "Sony WH-1000XM5 Wireless Headphones",
      description:
        "Matte black Sony noise-canceling over-ear headphones inside a dark gray fabric hard case with a braided USB-C cable.",
      category: "Electronics",
      brand: "Sony",
      color: "Black",
      secondaryColor: "Gray",
      serialHint: "XM5-S/N ending 4921",
      marks: "Tiny silver scratch on the left earcup hinge and a blue cable tie inside the case.",
      zone: "Main Library",
      detail: "3rd floor quiet study cubicles near window",
      date: relativeDate(4),
      time: "16:30",
      reward: 40,
      status: "OPEN",
      q1: null,
      a1: null,
      q2: null,
      a2: null,
      contact: "EMAIL_AFTER_APPROVAL",
      age: "-4 days",
    },
    {
      id: "rpt_found_headphones",
      reporterId: "usr_liam",
      type: "FOUND",
      title: "Black Sony Over-Ear Noise-Canceling Headphones",
      description:
        "Found a pair of black Sony wireless headphones in a gray zippered case left on a study desk near the west windows.",
      category: "Electronics",
      brand: "Sony",
      color: "Black",
      secondaryColor: "Gray",
      serialHint: "Verified tag stored privately",
      marks: "Minor scuff on one earcup hinge; small accessory tucked inside pouch.",
      zone: "Main Library",
      detail: "3rd floor quiet study area, desk 14",
      date: relativeDate(3),
      time: "09:15",
      reward: null,
      status: "OPEN",
      q1: "What color is the cable tie or strap inside the headphone case?",
      a1: "blue",
      q2: "Which earcup hinge has a small scratch?",
      a2: "left",
      contact: "IN_APP_ONLY",
      age: "-3 days",
    },
    {
      id: "rpt_lost_wallet",
      reporterId: "usr_liam",
      type: "LOST",
      title: "Fossil Brown Leather Bifold Wallet",
      description:
        "Dark brown Fossil leather bifold wallet with campus transit card, student gym pass, and a folded coffee punch card.",
      category: "Wallets & Cards",
      brand: "Fossil",
      color: "Brown",
      secondaryColor: "Tan / Beige",
      serialHint: "Initials LP stamped inside coin pocket",
      marks: "Worn stitching on the lower-right corner and a brass snap clasp.",
      zone: "Engineering Block",
      detail: "Room 204 lecture hall, back row seats",
      date: relativeDate(5),
      time: "14:10",
      reward: 25,
      status: "OPEN",
      q1: null,
      a1: null,
      q2: null,
      a2: null,
      contact: "PHONE_AFTER_APPROVAL",
      age: "-5 days",
    },
    {
      id: "rpt_found_wallet",
      reporterId: "usr_mod",
      type: "FOUND",
      title: "Brown Leather Wallet with Transit Card",
      description:
        "Turned in to the Student Services desk. Dark brown Fossil bifold wallet containing cards and a stamp card.",
      category: "Wallets & Cards",
      brand: "Fossil",
      color: "Brown",
      secondaryColor: null,
      serialHint: "Held safely in Desk Locker B-12",
      marks: "Embossed letters visible inside fold; light corner wear.",
      zone: "Engineering Block",
      detail: "Outside Room 204 stairwell",
      date: relativeDate(4),
      time: "15:45",
      reward: null,
      status: "UNDER_REVIEW",
      q1: "What two-letter initials are stamped inside the wallet?",
      a1: "LP",
      q2: "What kind of punch card is tucked behind the transit pass?",
      a2: "coffee punch card",
      contact: "IN_APP_ONLY",
      age: "-4 days",
    },
    {
      id: "rpt_lost_bottle",
      reporterId: "usr_maya",
      type: "LOST",
      title: "Hydro Flask 32oz Teal Insulated Bottle",
      description:
        "Teal wide-mouth Hydro Flask stainless water bottle with a black straw lid and national park sticker near the base.",
      category: "Sports & Gear",
      brand: "Hydro Flask",
      color: "Teal",
      secondaryColor: "Black",
      serialHint: null,
      marks: "Small dent near bottom rim and a Yosemite sticker.",
      zone: "Sports Complex & Gym",
      detail: "Bleachers next to indoor basketball court",
      date: relativeDate(6),
      time: "18:20",
      reward: null,
      status: "OPEN",
      q1: null,
      a1: null,
      q2: null,
      a2: null,
      contact: "IN_APP_ONLY",
      age: "-6 days",
    },
    {
      id: "rpt_found_bottle",
      reporterId: "usr_admin",
      type: "FOUND",
      title: "Insulated Teal Wide-Mouth Flask Bottle",
      description:
        "Stainless steel teal water bottle with black flip straw cap and decorative sticker on the lower half.",
      category: "Sports & Gear",
      brand: "Hydro Flask",
      color: "Teal",
      secondaryColor: "Black",
      serialHint: "Shelf C-3 Security Office",
      marks: "Minor dent on lower edge.",
      zone: "Dormitory & Residence Hall",
      detail: "Lobby bench facing gym path",
      date: relativeDate(5),
      time: "08:00",
      reward: null,
      status: "OPEN",
      q1: "Which park or place is shown on the bottle sticker?",
      a1: "Yosemite",
      q2: null,
      a2: null,
      contact: "EMAIL_AFTER_APPROVAL",
      age: "-5 days",
    },
    {
      id: "rpt_found_keys",
      reporterId: "usr_mod",
      type: "FOUND",
      title: "Honda Car Key Fob with Brass Tag",
      description:
        "Black 4-button Honda key fob attached to a stainless split ring with two house keys and an engraved brass tag.",
      category: "Keys",
      brand: "Honda",
      color: "Black",
      secondaryColor: "Gold",
      serialHint: "Tag engraving withheld",
      marks: "Small red paracord loop attached to the ring.",
      zone: "North Parking & Transit",
      detail: "Lot B crosswalk near bike racks",
      date: relativeDate(2),
      time: "11:30",
      reward: null,
      status: "OPEN",
      q1: "What word or apartment code is engraved on the brass tag?",
      a1: "Oak 208",
      q2: "What color is the woven cord loop on the keychain?",
      a2: "red",
      contact: "IN_APP_ONLY",
      age: "-2 days",
    },
    {
      id: "rpt_lost_backpack",
      reporterId: "usr_liam",
      type: "LOST",
      title: "Navy Herschel Canvas Backpack",
      description:
        "Navy blue Herschel Little America backpack with tan magnetic buckle straps containing an algorithms notebook and graphing calculator.",
      category: "Bags & Backpacks",
      brand: "Herschel",
      color: "Navy",
      secondaryColor: "Tan / Beige",
      serialHint: "Name written inside front flap",
      marks: "Small brass owl enamel pin on the front pocket.",
      zone: "Cafeteria & Dining Hall",
      detail: "Corner booth near espresso counter",
      date: relativeDate(2),
      time: "12:45",
      reward: 35,
      status: "OPEN",
      q1: null,
      a1: null,
      q2: null,
      a2: null,
      contact: "EMAIL_AFTER_APPROVAL",
      age: "-2 days",
    },
    {
      id: "rpt_lost_laptop_sleeve",
      reporterId: "usr_maya",
      type: "LOST",
      title: "Silver MacBook Air M2 Laptop Sleeve",
      description:
        "Padded silver-gray Tomtoc zipper sleeve carrying a charger brick and USB-C hub (no laptop inside).",
      category: "Electronics",
      brand: "Tomtoc",
      color: "Silver",
      secondaryColor: "Gray",
      serialHint: "Hub brand Anker 7-in-1",
      marks: "Light ink smudge near the outer pocket zipper.",
      zone: "Science Complex",
      detail: "Chemistry Atrium bench",
      date: relativeDate(1),
      time: "10:15",
      reward: 20,
      status: "OPEN",
      q1: null,
      a1: null,
      q2: null,
      a2: null,
      contact: "IN_APP_ONLY",
      age: "-1 days",
    },
    {
      id: "rpt_found_id_holder",
      reporterId: "usr_admin",
      type: "FOUND",
      title: "Blue Student ID & Access Card Holder",
      description:
        "Royal blue vertical lanyard sleeve with campus library pass and door keycard recovered near the main reception kiosk.",
      category: "Documents & IDs",
      brand: null,
      color: "Blue",
      secondaryColor: "White",
      serialHint: "Cardholder name verified privately",
      marks: "Reflective striped lanyard attached.",
      zone: "Student Center",
      detail: "Information kiosk counter",
      date: relativeDate(1),
      time: "13:00",
      reward: null,
      status: "OPEN",
      q1: "What are the last 4 digits on the access card?",
      a1: "7742",
      q2: null,
      a2: null,
      contact: "IN_APP_ONLY",
      age: "-1 days",
    },
  ];

  for (const r of reports) {
    insertReport.run(
      r.id,
      r.reporterId,
      r.type,
      r.title,
      r.description,
      r.category,
      r.brand,
      r.color,
      r.secondaryColor,
      r.serialHint,
      r.marks,
      r.zone,
      r.detail,
      r.date,
      r.time,
      r.reward,
      r.status,
      r.q1,
      r.a1 ? hashVerificationAnswer(r.a1) : null,
      r.q2,
      r.a2 ? hashVerificationAnswer(r.a2) : null,
      r.contact,
      r.age,
      r.age
    );
    recordStatusEvent(
      {
        reportId: r.id,
        actorId: r.reporterId,
        fromStatus: null,
        toStatus: "OPEN",
        note: `${r.type === "LOST" ? "Lost" : "Found"} item report published.`,
      },
      db
    );
  }

  recordStatusEvent(
    {
      reportId: "rpt_found_wallet",
      actorId: "usr_mod",
      fromStatus: "OPEN",
      toStatus: "UNDER_REVIEW",
      note: "Private ownership verification claim submitted by claimant.",
    },
    db
  );

  // Seed item media linked to clean local SVG illustrations in public/demo-media/
  const mediaDir = path.resolve(process.cwd(), "public", "demo-media");
  const insertMedia = db.prepare(
    `INSERT INTO item_media (
      id, report_id, uploader_id, file_name, mime_type, size_bytes, storage_path, caption, is_primary, is_private, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, datetime('now'))`
  );

  const mediaSeeds = [
    ["med_1", "rpt_lost_headphones", "usr_maya", "headphones-lost.svg", "Reference product photo"],
    ["med_2", "rpt_found_headphones", "usr_liam", "headphones-found.svg", "Recovered in Main Library"],
    ["med_3", "rpt_lost_wallet", "usr_liam", "wallet.svg", "Brown leather bifold style"],
    ["med_4", "rpt_found_wallet", "usr_mod", "wallet-found.svg", "Secured at Student Services desk"],
    ["med_5", "rpt_lost_bottle", "usr_maya", "bottle.svg", "32oz teal insulated bottle"],
    ["med_6", "rpt_found_bottle", "usr_admin", "bottle-found.svg", "Found outside Residence Hall"],
    ["med_7", "rpt_found_keys", "usr_mod", "keys.svg", "Key fob with brass tag (engraving hidden)"],
    ["med_8", "rpt_lost_backpack", "usr_liam", "backpack.svg", "Navy Herschel canvas backpack"],
    ["med_9", "rpt_lost_laptop_sleeve", "usr_maya", "sleeve.svg", "Silver padded laptop sleeve"],
    ["med_10", "rpt_found_id_holder", "usr_admin", "id-card.svg", "Blue lanyard card holder (details masked)"],
  ];

  for (const [id, reportId, uploaderId, filename, caption] of mediaSeeds) {
    const absPath = path.join(mediaDir, filename);
    const sizeBytes = fs.existsSync(absPath) ? fs.statSync(absPath).size : 1024;
    insertMedia.run(
      id,
      reportId,
      uploaderId,
      filename,
      "image/svg+xml",
      sizeBytes,
      `public:demo-media/${filename}`,
      caption
    );
  }

  // Run automated matching engine on seeded reports
  runGlobalMatcher({ notify: true, db });

  // Seed one active private ownership verification claim for immediate exploration
  db.prepare(
    `INSERT INTO claims (
      id, report_id, matched_report_id, claimant_id, answer_1, answer_2,
      proof_description, proof_media_id, answer_match_score, status,
      reviewer_id, reviewer_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'PENDING', NULL, NULL, datetime('now', '-2 hours'), datetime('now', '-2 hours'))`
  ).run(
    "clm_seed_wallet",
    "rpt_found_wallet",
    "rpt_lost_wallet",
    "usr_liam",
    "LP",
    "Coffee punch card from campus espresso bar",
    "My Fossil wallet slipped out during the afternoon Thermodynamics lecture in Engineering Room 204. The student gym pass inside ends in 831.",
    88
  );

  createNotification(
    {
      userId: "usr_mod",
      type: "CLAIM_SUBMITTED",
      title: "New verification claim",
      message: 'Liam Patel submitted private proof of ownership for "Brown Leather Wallet with Transit Card".',
      link: "/claims",
    },
    db
  );

  createNotification(
    {
      userId: "usr_maya",
      type: "SYSTEM",
      title: "Welcome to TraceBack",
      message: "Automated matching monitors new reports continuously and notifies you privately when strong candidates appear.",
      link: "/matches",
    },
    db
  );
}
