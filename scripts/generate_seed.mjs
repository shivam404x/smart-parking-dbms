import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const users = [
  ['Aarav Sharma', 'aarav.sharma@campus.edu', '9810001001', 'STUDENT', 'CSE', 'ACTIVE'],
  ['Diya Patel', 'diya.patel@campus.edu', '9810001002', 'STUDENT', 'Data Science', 'ACTIVE'],
  ['Rohan Verma', 'rohan.verma@campus.edu', '9810001003', 'STUDENT', 'Cyber Security', 'ACTIVE'],
  ['Ananya Iyer', 'ananya.iyer@campus.edu', '9810001004', 'STUDENT', 'ECE', 'ACTIVE'],
  ['Kabir Malhotra', 'kabir.malhotra@campus.edu', '9810001005', 'STUDENT', 'CSE', 'ACTIVE'],
  ['Meera Nair', 'meera.nair@campus.edu', '9810001006', 'STUDENT', 'Mechanical', 'ACTIVE'],
  ['Siddharth Rao', 'siddharth.rao@campus.edu', '9810001007', 'STUDENT', 'AI & ML', 'SUSPENDED'],
  ['Priya Kulkarni', 'priya.kulkarni@campus.edu', '9810001008', 'STUDENT', 'CSE', 'ACTIVE'],
  ['Vikram Joshi', 'vikram.joshi@campus.edu', '9810001009', 'EMPLOYEE', 'Faculty - CSE', 'ACTIVE'],
  ['Neha Deshmukh', 'neha.deshmukh@campus.edu', '9810001010', 'EMPLOYEE', 'Faculty - ECE', 'ACTIVE'],
  ['Arjun Menon', 'arjun.menon@campus.edu', '9810001011', 'EMPLOYEE', 'Administration', 'ACTIVE'],
  ['Kavita Singh', 'kavita.singh@campus.edu', '9810001012', 'EMPLOYEE', 'Accounts', 'ACTIVE'],
  ['Rajesh Gupta', 'rajesh.gupta@campus.edu', '9810001013', 'EMPLOYEE', 'IT Services', 'ACTIVE'],
  ['Sunita Bansal', 'sunita.bansal@campus.edu', '9810001014', 'EMPLOYEE', 'Library', 'ACTIVE'],
  ['Manish Tiwari', 'manish.tiwari@campus.edu', '9810001015', 'EMPLOYEE', 'Research Lab', 'ACTIVE'],
  ['Pooja Mehta', 'pooja.mehta@campus.edu', '9810001016', 'EMPLOYEE', 'Placement Cell', 'ACTIVE'],
  ['Nikhil Kapoor', 'nikhil.kapoor@campus.edu', '9810001017', 'RESIDENT', 'Faculty Quarters A-101', 'ACTIVE'],
  ['Shreya Chatterjee', 'shreya.chatterjee@campus.edu', '9810001018', 'RESIDENT', 'Faculty Quarters B-204', 'ACTIVE'],
  ['Aditya Kulkarni', 'aditya.kulkarni@campus.edu', '9810001019', 'RESIDENT', 'Staff Hostel C-12', 'ACTIVE'],
  ['Tanvi Agarwal', 'tanvi.agarwal@campus.edu', '9810001020', 'RESIDENT', 'PG Block D-08', 'ACTIVE'],
  ['Devansh Saxena', 'devansh.saxena@campus.edu', '9810001021', 'STUDENT', 'Data Science', 'ACTIVE'],
  ['Ishita Bose', 'ishita.bose@campus.edu', '9810001022', 'STUDENT', 'Cyber Security', 'ACTIVE'],
  ['Karan Bhatia', 'karan.bhatia@campus.edu', '9810001023', 'EMPLOYEE', 'Facilities', 'ACTIVE'],
  ['Ritu Chawla', 'ritu.chawla@campus.edu', '9810001024', 'RESIDENT', 'Faculty Quarters A-302', 'ACTIVE'],
  ['Inspector R. Kumar', 'r.kumar@security.campus.edu', '9810002001', 'SECURITY', 'Gate-1 Security', 'ACTIVE'],
  ['Officer S. Yadav', 's.yadav@security.campus.edu', '9810002002', 'SECURITY', 'Gate-2 Security', 'ACTIVE'],
  ['Officer M. Khan', 'm.khan@security.campus.edu', '9810002003', 'SECURITY', 'Patrol Unit', 'ACTIVE'],
  ['Officer P. Das', 'p.das@security.campus.edu', '9810002004', 'SECURITY', 'EV Zone Patrol', 'ACTIVE'],
  ['Dr. S. Krishnan', 'admin.parking@campus.edu', '9810003001', 'ADMIN', 'Parking Authority', 'ACTIVE'],
  ['Lakshmi Narayanan', 'lakshmi.admin@campus.edu', '9810003002', 'ADMIN', 'Central Facility Ops', 'ACTIVE'],
];

const vehicles = [
  [1, 'DL01AB1001', 'TWO_WHEELER', 'Honda Activa 6G', 'Pearl White', false],
  [2, 'DL01AB1002', 'CAR', 'Maruti Swift', 'Silver', false],
  [3, 'MH12CD2003', 'CAR', 'Hyundai i20', 'Titan Grey', false],
  [3, 'MH12CD2099', 'TWO_WHEELER', 'Yamaha MT-15', 'Matte Black', false],
  [4, 'KA05EF3004', 'EV', 'Tata Nexon EV', 'Teal Blue', true],
  [5, 'UP16GH4005', 'CAR', 'Honda City', 'Radiant Red', false],
  [6, 'HR26JK5006', 'TWO_WHEELER', 'TVS Jupiter', 'Midnight Blue', false],
  [7, 'DL03LM6007', 'SUV', 'Mahindra XUV700', 'Black', false],
  [8, 'DL04NP7008', 'CAR', 'Tata Altroz', 'Gold', false],
  [9, 'DL05QR8009', 'SUV', 'Hyundai Creta', 'White', false],
  [9, 'DL05QR8099', 'EV', 'MG ZS EV', 'Silver', true],
  [10, 'MH02ST9010', 'CAR', 'Volkswagen Virtus', 'Blue', false],
  [11, 'KA01UV1111', 'SUV', 'Kia Seltos', 'Gravity Grey', false],
  [12, 'DL06WX1212', 'CAR', 'Maruti Baleno', 'Nexa Blue', false],
  [13, 'UP14YZ1313', 'EV', 'Tata Tiago EV', 'Tropical Mist', true],
  [14, 'HR51AA1414', 'CAR', 'Toyota Glanza', 'White', false],
  [15, 'DL07BB1515', 'SUV', 'Toyota Innova Hycross', 'Silver', false],
  [16, 'MH04CC1616', 'CAR', 'Honda Amaze', 'Brown', false],
  [17, 'DL08DD1717', 'EV', 'Hyundai Kona Electric', 'White', true],
  [17, 'DL08DD1799', 'CAR', 'Maruti Brezza', 'Red', false],
  [18, 'WB02EE1818', 'CAR', 'Skoda Slavia', 'Crystal Blue', false],
  [19, 'KA03FF1919', 'TWO_WHEELER', 'Bajaj Chetak EV', 'Indigo', true],
  [20, 'RJ14GG2020', 'TWO_WHEELER', 'Ather 450X', 'Space Grey', true],
  [21, 'DL09HH2121', 'TWO_WHEELER', 'Royal Enfield Classic 350', 'Chrome', false],
  [22, 'WB06JJ2222', 'CAR', 'Tata Punch', 'Atomic Orange', false],
  [23, 'DL10KK2323', 'VAN', 'Maruti Eeco', 'White', false],
  [24, 'PB10LL2424', 'SUV', 'MG Hector', 'Burgundy', false],
  [1, 'DL01AB1088', 'CAR', 'Renault Kwid', 'Silver', false],
  [5, 'UP16GH4088', 'TWO_WHEELER', 'Ola S1 Pro', 'Coral Glam', true],
  [10, 'MH02ST9088', 'TWO_WHEELER', 'Suzuki Access 125', 'Matte Blue', false],
  [11, 'KA01UV1188', 'EV', 'BYD Atto 3', 'Boulder Grey', true],
  [13, 'UP14YZ1388', 'CAR', 'Maruti Dzire', 'White', false],
  [15, 'DL07BB1588', 'VAN', 'Force Traveller', 'White', false],
  [18, 'WB02EE1888', 'TWO_WHEELER', 'Honda Shine', 'Black', false],
  [21, 'DL09HH2188', 'CAR', 'Hyundai Grand i10', 'Grey', false],
  [22, 'WB06JJ2288', 'TWO_WHEELER', 'TVS iQube', 'White', true],
];

const zones = [
  ['Z-MAIN', 'Main Academic Plaza', 'Near Central Library & Gate 1', 10, 30.00, false, true],
  ['Z-ENG', 'Engineering Block Lot', 'Adjacent to CSE & Robotics Wing', 8, 25.00, false, true],
  ['Z-EV', 'Green EV Charging Hub', 'Solar Canopy West Wing', 8, 20.00, true, true],
  ['Z-RES', 'Residential & Quarters', 'Faculty Quarters & Hostel Ring', 8, 15.00, false, true],
  ['Z-VIS', 'Visitor Welcome Plaza', 'Gate 2 Main Reception', 6, 50.00, true, true],
  ['Z-TWO', 'Two-Wheeler Express Bay', 'East Gate Covered Shed', 8, 10.00, true, true],
];

// 48 slots across 6 zones
const slots = [
  // Zone 1: Z-MAIN (10 slots: 1..10)
  [1, 'M-01', 'STANDARD', 'G', 'OCCUPIED', true],
  [1, 'M-02', 'STANDARD', 'G', 'OCCUPIED', true],
  [1, 'M-03', 'COMPACT', 'G', 'RESERVED', true],
  [1, 'M-04', 'COMPACT', 'G', 'AVAILABLE', true],
  [1, 'M-05', 'STANDARD', 'G', 'AVAILABLE', false],
  [1, 'M-06', 'HANDICAPPED', 'G', 'AVAILABLE', true],
  [1, 'M-07', 'STANDARD', 'B1', 'OCCUPIED', true],
  [1, 'M-08', 'STANDARD', 'B1', 'AVAILABLE', true],
  [1, 'M-09', 'COMPACT', 'B1', 'AVAILABLE', true],
  [1, 'M-10', 'STANDARD', 'B1', 'MAINTENANCE', true],
  // Zone 2: Z-ENG (8 slots: 11..18)
  [2, 'E-01', 'STANDARD', 'G', 'OCCUPIED', false],
  [2, 'E-02', 'STANDARD', 'G', 'RESERVED', false],
  [2, 'E-03', 'COMPACT', 'G', 'AVAILABLE', false],
  [2, 'E-04', 'COMPACT', 'G', 'AVAILABLE', false],
  [2, 'E-05', 'STANDARD', 'G', 'AVAILABLE', false],
  [2, 'E-06', 'HANDICAPPED', 'G', 'AVAILABLE', true],
  [2, 'E-07', 'STANDARD', 'G', 'AVAILABLE', false],
  [2, 'E-08', 'STANDARD', 'G', 'AVAILABLE', false],
  // Zone 3: Z-EV (8 slots: 19..26)
  [3, 'EV-01', 'EV_CHARGING', 'G', 'OCCUPIED', true],
  [3, 'EV-02', 'EV_CHARGING', 'G', 'RESERVED', true],
  [3, 'EV-03', 'EV_CHARGING', 'G', 'AVAILABLE', true],
  [3, 'EV-04', 'EV_CHARGING', 'G', 'AVAILABLE', true],
  [3, 'EV-05', 'EV_CHARGING', 'G', 'AVAILABLE', true],
  [3, 'EV-06', 'EV_CHARGING', 'G', 'AVAILABLE', true],
  [3, 'EV-07', 'EV_CHARGING', 'G', 'AVAILABLE', true],
  [3, 'EV-08', 'EV_CHARGING', 'G', 'MAINTENANCE', true],
  // Zone 4: Z-RES (8 slots: 27..34)
  [4, 'R-01', 'STANDARD', 'G', 'OCCUPIED', true],
  [4, 'R-02', 'STANDARD', 'G', 'AVAILABLE', true],
  [4, 'R-03', 'STANDARD', 'G', 'AVAILABLE', false],
  [4, 'R-04', 'COMPACT', 'G', 'AVAILABLE', false],
  [4, 'R-05', 'STANDARD', 'G', 'AVAILABLE', false],
  [4, 'R-06', 'HANDICAPPED', 'G', 'AVAILABLE', true],
  [4, 'R-07', 'STANDARD', 'G', 'AVAILABLE', false],
  [4, 'R-08', 'COMPACT', 'G', 'AVAILABLE', false],
  // Zone 5: Z-VIS (6 slots: 35..40)
  [5, 'V-01', 'VISITOR', 'G', 'OCCUPIED', true],
  [5, 'V-02', 'VISITOR', 'G', 'RESERVED', true],
  [5, 'V-03', 'VISITOR', 'G', 'AVAILABLE', false],
  [5, 'V-04', 'VISITOR', 'G', 'AVAILABLE', false],
  [5, 'V-05', 'VISITOR', 'G', 'AVAILABLE', false],
  [5, 'V-06', 'VISITOR', 'G', 'AVAILABLE', false],
  // Zone 6: Z-TWO (8 slots: 41..48)
  [6, 'T-01', 'TWO_WHEELER', 'G', 'OCCUPIED', true],
  [6, 'T-02', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-03', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-04', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-05', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-06', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-07', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
  [6, 'T-08', 'TWO_WHEELER', 'G', 'AVAILABLE', true],
];

const violationTypes = [
  ['OVERSTAY', 'Parked beyond reserved or pass validity window', 300.00],
  ['NO_RESERVATION', 'Occupied reserved zone slot without active booking or pass', 500.00],
  ['WRONG_ZONE', 'Vehicle parked in unauthorized slot category', 400.00],
  ['EV_BLOCKING', 'Non-EV vehicle occupying an EV charging bay', 750.00],
  ['HANDICAPPED_MISUSE', 'Unauthorized parking in handicapped-designated slot', 1000.00],
  ['SPEEDING', 'Exceeded 15 km/h campus parking zone speed limit', 600.00],
];

const visitors = [
  ['Ramesh Khanna', '9820001001', 'DRIVING_LICENSE', 'DL-042019001122', 9],
  ['Sonal Kulkarni', '9820001002', 'AADHAAR', 'AAD-441122334401', 10],
  ['Prakash Rao', '9820001003', 'DRIVING_LICENSE', 'KA-012018009911', 11],
  ['Deepika Menon', '9820001004', 'PASSPORT', 'P88123901', 16],
  ['Harish Nambiar', '9820001005', 'AADHAAR', 'AAD-552233445502', 13],
  ['Nandini Roy', '9820001006', 'DRIVING_LICENSE', 'WB-022020004411', 14],
  ['Gaurav Jain', '9820001007', 'COLLEGE_ID', 'ALUM-2019-441', 1],
  ['Alok Mishra', '9820001008', 'AADHAAR', 'AAD-663344556603', 15],
  ['Swati Bhargava', '9820001009', 'DRIVING_LICENSE', 'RJ-142017003312', 12],
  ['Tarun Bhat', '9820001010', 'PASSPORT', 'P99441122', 17],
  ['Vidya Krishnan', '9820001011', 'AADHAAR', 'AAD-774455667704', 29],
  ['Kunal Deshpande', '9820001012', 'DRIVING_LICENSE', 'MH-122021007788', 2],
  ['Anjali Hegde', '9820001013', 'AADHAAR', 'AAD-885566778805', 18],
  ['Mohan Lal', '9820001014', 'DRIVING_LICENSE', 'HR-262016002211', 23],
  ['Preeti Saxena', '9820001015', 'COLLEGE_ID', 'GUEST-LEC-091', 9],
  ['Suresh Iyer', '9820001016', 'PASSPORT', 'P77220011', 10],
  ['Rekha Verma', '9820001017', 'AADHAAR', 'AAD-996677889906', 11],
  ['Vivek Choudhary', '9820001018', 'DRIVING_LICENSE', 'UP-162019005544', 16],
  ['Farhan Qureshi', '9820001019', 'AADHAAR', 'AAD-112299887707', 13],
  ['Madhuri Joshi', '9820001020', 'DRIVING_LICENSE', 'DL-052022006633', 24],
];

function fmtTs(dayOffset, hour, minute = 0) {
  // Base date: 2026-11-18 + dayOffset
  const d = new Date(Date.UTC(2026, 10, 18 + dayOffset, hour, minute, 0));
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

// Build visitor passes (22 passes)
const visitorPasses = [];
for (let i = 0; i < 22; i++) {
  const visitorId = (i % 20) + 1;
  const slotId = 35 + (i % 5); // V-01..V-05
  const plate = `VIS${String(10 + i).padStart(2, '0')}XY${100 + i}`;
  let day = Math.floor(i / 2);
  let status = 'USED';
  let startHr = 9 + (i % 6);
  let endHr = startHr + 4;
  if (i === 20) {
    day = 13; // today (2026-12-01)
    status = 'ACTIVE';
    // slot 35 (V-01) is OCCUPIED by visitor pass 21
    visitorPasses.push([visitorId, 35, plate, fmtTs(13, 13, 0), fmtTs(13, 18, 0), status, 25]);
    continue;
  }
  if (i === 21) {
    day = 13;
    status = 'ACTIVE';
    // slot 36 (V-02) is RESERVED for visitor pass 22
    visitorPasses.push([visitorId, 36, plate, fmtTs(13, 15, 0), fmtTs(13, 20, 0), status, 26]);
    continue;
  }
  if (i % 7 === 0) status = 'EXPIRED';
  visitorPasses.push([visitorId, slotId, plate, fmtTs(day, startHr, 0), fmtTs(day, endHr, 0), status, 25 + (i % 2)]);
}

// Build 70 reservations across days 0..13
// Ensure:
// - 45 COMPLETED (have entry + exit)
// - 6 CHECKED_IN (active entry, no exit yet, matching OCCUPIED slots: 1, 2, 7, 11, 19, 27)
// - 3 CONFIRMED (active reservation for slots marked RESERVED: 3, 12, 20)
// - 10 NO_SHOW (reserved but did not enter -> great for "users who reserve but do not enter"!)
// - 6 CANCELLED
const reservations = [];
const entryLogs = [];
const exitLogs = [];
const payments = [];

let receiptCounter = 1001;
function nextReceipt() {
  return `RCPT-2026-${receiptCounter++}`;
}

// Helper: pick vehicle & matching slot
const nonOccupiedSlots = [4, 5, 6, 8, 9, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 28, 29, 30, 31, 32, 33, 34, 42, 43, 44, 45, 46, 47, 48];
const peakHours = [8, 9, 9, 10, 10, 11, 14, 16, 17, 17, 18];

// 1..45 COMPLETED reservations + entries + exits + payments
for (let i = 0; i < 45; i++) {
  const vehicleId = (i % 36) + 1;
  const userId = vehicles[vehicleId - 1][0];
  const isTwoWheeler = vehicles[vehicleId - 1][2] === 'TWO_WHEELER';
  const isEv = vehicles[vehicleId - 1][5];
  let slotId;
  if (isTwoWheeler) slotId = 42 + (i % 7);
  else if (isEv && i % 2 === 0) slotId = 21 + (i % 5);
  else slotId = nonOccupiedSlots[i % 20];

  const day = i % 13; // days 0..12
  const hr = peakHours[i % peakHours.length];
  const durHours = 2 + (i % 4);
  const resStart = fmtTs(day, hr, 0);
  const resEnd = fmtTs(day, hr + durHours, 0);
  reservations.push([userId, vehicleId, slotId, resStart, resEnd, 'COMPLETED']);
  const resId = reservations.length;

  const entryTime = fmtTs(day, hr, (i * 7) % 25);
  const actualMins = durHours * 60 + ((i % 3) * 15 - 10);
  const exitTotalMins = hr * 60 + ((i * 7) % 25) + actualMins;
  const exitHr = Math.floor(exitTotalMins / 60);
  const exitMin = exitTotalMins % 60;
  const exitTime = fmtTs(day, exitHr, exitMin);

  const zoneId = slots[slotId - 1][0];
  const hourlyRate = zones[zoneId - 1][4];
  const fee = Number((Math.ceil(actualMins / 60) * hourlyRate).toFixed(2));
  const gate = ['G1-IN', 'G2-IN', 'G3-EV'][zoneId % 3];
  const gateOut = gate.replace('-IN', '-OUT').replace('-EV', '-OUT');
  const secOfficer = 25 + (i % 4);

  entryLogs.push([slotId, vehicleId, resId, null, gate, entryTime, secOfficer]);
  const entryId = entryLogs.length;
  exitLogs.push([entryId, gateOut, exitTime, actualMins, fee, secOfficer]);
  const exitId = exitLogs.length;

  const methods = ['UPI', 'CARD', 'WALLET', 'PAYROLL_DEDUCT', 'CASH'];
  payments.push([null, exitId, userId, fee, methods[i % methods.length], 'SUCCESS', exitTime, nextReceipt()]);
}

// 46..51 CHECKED_IN (6 currently occupied registered slots: 1, 2, 7, 11, 19, 27)
const occupiedConfig = [
  [1, 2, 10, 0],   // slot 1 (M-01), vehicle 2
  [2, 3, 11, 15],  // slot 2 (M-02), vehicle 3
  [7, 5, 9, 30],   // slot 7 (M-07), vehicle 5
  [11, 9, 10, 45], // slot 11 (E-01), vehicle 9
  [19, 5, 12, 0],  // slot 19 (EV-01), vehicle 5 -> wait use vehicle 4 (EV!)
  [27, 17, 8, 30], // slot 27 (R-01), vehicle 17
];
occupiedConfig[4][1] = 4; // EV vehicle

for (let i = 0; i < occupiedConfig.length; i++) {
  const [slotId, vehicleId, hr, min] = occupiedConfig[i];
  const userId = vehicles[vehicleId - 1][0];
  reservations.push([userId, vehicleId, slotId, fmtTs(13, hr, 0), fmtTs(13, hr + 6, 0), 'CHECKED_IN']);
  const resId = reservations.length;
  entryLogs.push([slotId, vehicleId, resId, null, 'G1-IN', fmtTs(13, hr, min), 25 + (i % 4)]);
}

// Also 2 active entries without reservation: slot 41 (T-01 two wheeler) & slot 35 (V-01 visitor pass 21)
entryLogs.push([41, 1, null, null, 'G3-TWO', fmtTs(13, 11, 20), 27]);
entryLogs.push([35, null, null, 21, 'G2-VIS', fmtTs(13, 13, 15), 26]);

// Also 7 completed walk-in / visitor entries (with exits + payments) so entryLogs = 60, exitLogs = 52
for (let i = 0; i < 7; i++) {
  const passId = i + 1;
  const slotId = 37 + (i % 4); // V-03..V-06
  const day = i;
  const hr = 10 + (i % 4);
  const entryTime = fmtTs(day, hr, 10);
  const exitTime = fmtTs(day, hr + 2, 25);
  const mins = 135;
  const fee = 150.00;
  entryLogs.push([slotId, null, null, passId, 'G2-VIS', entryTime, 26]);
  const entryId = entryLogs.length;
  exitLogs.push([entryId, 'G2-OUT', exitTime, mins, fee, 26]);
  const exitId = exitLogs.length;
  payments.push([null, exitId, visitors[passId - 1][4], fee, 'UPI', 'SUCCESS', exitTime, nextReceipt()]);
}

// 52..54 CONFIRMED reservations for RESERVED slots (3, 12, 20)
const confirmedConfig = [
  [3, 8, 16, 20],
  [12, 12, 16, 19],
  [20, 15, 17, 21],
];
for (const [slotId, vehicleId, hrStart, hrEnd] of confirmedConfig) {
  const userId = vehicles[vehicleId - 1][0];
  reservations.push([userId, vehicleId, slotId, fmtTs(13, hrStart, 0), fmtTs(13, hrEnd, 0), 'CONFIRMED']);
}

// 55..64 NO_SHOW reservations (10 records -> users who reserve but never entered!)
const noShowUsers = [3, 5, 7, 7, 11, 14, 18, 21, 21, 22];
for (let i = 0; i < noShowUsers.length; i++) {
  const uId = noShowUsers[i];
  const vIdx = vehicles.findIndex((v) => v[0] === uId) + 1;
  const slotId = nonOccupiedSlots[(i + 5) % nonOccupiedSlots.length];
  const day = i + 1;
  reservations.push([uId, vIdx, slotId, fmtTs(day, 9, 0), fmtTs(day, 12, 0), 'NO_SHOW']);
}

// 65..70 CANCELLED reservations (6 records)
for (let i = 0; i < 6; i++) {
  const vehicleId = 10 + i;
  const userId = vehicles[vehicleId - 1][0];
  const slotId = nonOccupiedSlots[(i + 10) % nonOccupiedSlots.length];
  reservations.push([userId, vehicleId, slotId, fmtTs(i + 2, 14, 0), fmtTs(i + 2, 17, 0), 'CANCELLED']);
}

// 28 Violations (with repeat offenders: vehicle 8 (user 7) has 5, vehicle 3 (user 3) has 4, vehicle 10 (user 9) has 3)
const violations = [
  [8, null, 6, 5, 25, fmtTs(1, 10, 15), 'Parked SUV in handicapped bay M-06 without permit', 'PAID'],
  [8, null, 19, 4, 28, fmtTs(3, 11, 40), 'Non-EV Mahindra XUV700 blocking EV-01 charger', 'OPEN'],
  [8, null, 1, 1, 25, fmtTs(5, 18, 20), 'Overstayed booking window by 95 minutes', 'OPEN'],
  [8, null, 3, 2, 26, fmtTs(8, 9, 50), 'Occupied reserved slot M-03 without booking', 'DISPUTED'],
  [8, null, 11, 6, 27, fmtTs(11, 14, 5), 'Recorded at 28 km/h near Engineering Plaza', 'OPEN'],
  [3, null, 20, 4, 28, fmtTs(2, 12, 10), 'Non-EV Hyundai i20 in EV-02 bay', 'PAID'],
  [3, null, 12, 1, 26, fmtTs(4, 17, 30), 'Overstay beyond 17:00 limit', 'PAID'],
  [3, null, 27, 3, 27, fmtTs(7, 15, 0), 'Student car parked in Residential Quarters zone', 'OPEN'],
  [3, null, 5, 2, 25, fmtTs(10, 9, 25), 'Entered M-05 without reservation during peak hours', 'OPEN'],
  [10, null, 21, 4, 28, fmtTs(2, 16, 10), 'Parked petrol sedan in EV charging bay', 'PAID'],
  [10, null, 16, 5, 26, fmtTs(6, 11, 0), 'Used accessible slot E-06 without permit', 'PAID'],
  [10, null, 13, 1, 25, fmtTs(9, 19, 10), 'Overstayed 2 hours past reservation end', 'OPEN'],
];

for (let i = 0; i < 16; i++) {
  const isVisitor = i % 5 === 0;
  const vId = isVisitor ? null : ((i * 2) % 34) + 1;
  const pId = isVisitor ? (i % 15) + 1 : null;
  const slotId = isVisitor ? 35 + (i % 5) : nonOccupiedSlots[i % nonOccupiedSlots.length];
  const vTypeId = (i % 6) + 1;
  const status = i % 3 === 0 ? 'PAID' : i % 4 === 0 ? 'WAIVED' : 'OPEN';
  violations.push([vId, pId, slotId, vTypeId, 25 + (i % 4), fmtTs(i % 13, 10 + (i % 8), 20), `Automated patrol citation #${i + 13}`, status]);
}

// Payments for PAID violations
for (let i = 0; i < violations.length; i++) {
  const v = violations[i];
  if (v[7] === 'PAID') {
    const penalty = violationTypes[v[3] - 1][2];
    const payerId = v[0] ? vehicles[v[0] - 1][0] : visitors[visitorPasses[v[1] - 1][0] - 1][4];
    payments.push([i + 1, null, payerId, penalty, 'UPI', 'SUCCESS', v[5], nextReceipt()]);
  }
}

// Helper SQL formatter
function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

const lines = [];
lines.push('-- ============================================================================');
lines.push('-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM');
lines.push('-- File: 02_seed_data.sql');
lines.push('-- Purpose: Realistic multi-week dataset (430+ rows across 12 operational tables)');
lines.push('-- Generated deterministically by scripts/generate_seed.mjs');
lines.push('-- ============================================================================');
lines.push('');
lines.push('SET search_path TO smart_parking, public;');
lines.push('BEGIN;');
lines.push('');

lines.push('-- 1. USERS (30 rows)');
lines.push('INSERT INTO users (full_name, email, phone, user_role, department_or_unit, account_status) VALUES');
lines.push(users.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 2. VEHICLE (${vehicles.length} rows)`);
lines.push('INSERT INTO vehicle (user_id, plate_number, vehicle_type, make_model, color, is_ev) VALUES');
lines.push(vehicles.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 3. PARKING_ZONE (${zones.length} rows)`);
lines.push('INSERT INTO parking_zone (zone_code, zone_name, location_desc, total_capacity, hourly_rate, allows_visitors, is_active) VALUES');
lines.push(zones.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 4. PARKING_SLOT (${slots.length} rows)`);
lines.push('INSERT INTO parking_slot (zone_id, slot_code, slot_type, floor_level, current_status, is_covered) VALUES');
lines.push(slots.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 5. VIOLATION_TYPE (${violationTypes.length} rows)`);
lines.push('INSERT INTO violation_type (code, description, base_penalty) VALUES');
lines.push(violationTypes.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 6. VISITOR (${visitors.length} rows)`);
lines.push('INSERT INTO visitor (full_name, phone, id_proof_type, id_proof_number, host_user_id) VALUES');
lines.push(visitors.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 7. VISITOR_PASS (${visitorPasses.length} rows)`);
lines.push('INSERT INTO visitor_pass (visitor_id, slot_id, vehicle_plate, valid_from, valid_until, pass_status, issued_by) VALUES');
lines.push(visitorPasses.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 8. RESERVATION (${reservations.length} rows)`);
lines.push('INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status) VALUES');
lines.push(reservations.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 9. ENTRY_LOG (${entryLogs.length} rows)`);
lines.push('INSERT INTO entry_log (slot_id, vehicle_id, reservation_id, pass_id, gate_code, entry_time, recorded_by) VALUES');
lines.push(entryLogs.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 10. EXIT_LOG (${exitLogs.length} rows)`);
lines.push('INSERT INTO exit_log (entry_id, gate_code, exit_time, duration_minutes, computed_fee, recorded_by) VALUES');
lines.push(exitLogs.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 11. VIOLATION (${violations.length} rows)`);
lines.push('INSERT INTO violation (vehicle_id, pass_id, slot_id, violation_type_id, reported_by, violation_time, notes, status) VALUES');
lines.push(violations.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push(`-- 12. PAYMENT (${payments.length} rows)`);
lines.push('INSERT INTO payment (violation_id, exit_id, payer_user_id, amount, payment_method, payment_status, paid_at, receipt_no) VALUES');
lines.push(payments.map((r) => `  (${r.map(sqlVal).join(', ')})`).join(',\n') + ';');
lines.push('');

lines.push('COMMIT;');

const totalRows =
  users.length +
  vehicles.length +
  zones.length +
  slots.length +
  violationTypes.length +
  visitors.length +
  visitorPasses.length +
  reservations.length +
  entryLogs.length +
  exitLogs.length +
  violations.length +
  payments.length;

fs.mkdirSync(path.join(rootDir, 'sql'), { recursive: true });
fs.writeFileSync(path.join(rootDir, 'sql', '02_seed_data.sql'), lines.join('\n'), 'utf8');

const seedPayload = {
  users,
  vehicles,
  zones,
  slots,
  violationTypes,
  visitors,
  visitorPasses,
  reservations,
  entryLogs,
  exitLogs,
  violations,
  payments,
  totalRows,
};

fs.mkdirSync(path.join(rootDir, 'app', 'server'), { recursive: true });
fs.writeFileSync(
  path.join(rootDir, 'app', 'server', 'seed_data.json'),
  JSON.stringify(seedPayload, null, 2),
  'utf8'
);
fs.writeFileSync(
  path.join(rootDir, 'app', 'server', 'seed_data.mjs'),
  `export default ${JSON.stringify(seedPayload)};\n`,
  'utf8'
);

console.log(`Generated 02_seed_data.sql and seed_data.json with ${totalRows} total records.`);
