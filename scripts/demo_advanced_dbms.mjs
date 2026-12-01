/**
 * Project 6 — Section 8: Mandatory Advanced DBMS Challenge Demo
 * Demonstrates:
 *   1. Dynamic Slot Allocation (Atomic Transaction + COMMIT)
 *   2. Two-Session Concurrent Contention (Zero Double Allocation)
 *   3. Failure Case & Full ROLLBACK (Verifying Zero Partial State)
 *   4. Multi-Step SAVEPOINT Partial Rollback
 *   5. Index Query-Plan Inspection
 */
import { DatabaseSync } from 'node:sqlite';
import {
  initSchema,
  seedDatabase,
  allocateDynamicSlot,
  checkInVehicle,
  checkOutVehicle,
} from '../app/server/db.mjs';

function banner(title) {
  console.log('\n' + '='.repeat(76));
  console.log(title);
  console.log('='.repeat(76));
}

async function main() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  seedDatabase(db);

  banner('DEMO 1: Dynamic Slot Allocation (COMMIT)');
  const alloc = allocateDynamicSlot(db, {
    userId: 2,
    vehicleId: 2,
    zoneId: 1,
    slotType: 'COMPACT',
    startTime: '2026-12-15 09:00:00',
    endTime: '2026-12-15 11:00:00',
    actor: 'DEMO_USER',
  });
  console.log('Result:', alloc);

  banner('DEMO 2: Two-Session Concurrency (Competing for Last Slot in Zone 6)');
  // First mark slots T-03..T-08 as MAINTENANCE temporarily so ONLY T-02 (slot_id=42) is AVAILABLE
  db.exec(`UPDATE parking_slot SET current_status = 'MAINTENANCE' WHERE zone_id = 6 AND slot_id > 42;`);
  const freeBefore = db.prepare(`SELECT slot_id, slot_code, current_status FROM parking_slot WHERE zone_id = 6 AND current_status = 'AVAILABLE'`).all();
  console.log('Available slots in Zone 6 before race:', freeBefore);

  const runSession = (sessionName, userId, vehicleId) =>
    new Promise((resolve) => {
      setImmediate(() => {
        try {
          const r = allocateDynamicSlot(db, {
            userId,
            vehicleId,
            zoneId: 6,
            slotType: 'TWO_WHEELER',
            startTime: '2026-12-16 10:00:00',
            endTime: '2026-12-16 12:00:00',
            actor: sessionName,
          });
          resolve({ session: sessionName, status: 'COMMITTED', allocation: r });
        } catch (err) {
          resolve({ session: sessionName, status: 'ROLLED_BACK_CONFLICT', error: err.message });
        }
      });
    });

  // User 1 (vehicle 1) and User 19 (vehicle 22) both race for the single slot T-02
  const [sA, sB] = await Promise.all([
    runSession('Session-A', 1, 1),
    runSession('Session-B', 19, 22),
  ]);
  console.log('Session A outcome:', sA);
  console.log('Session B outcome:', sB);
  const slotAfterRace = db.prepare(`SELECT slot_id, slot_code, current_status FROM parking_slot WHERE slot_id = 42`).get();
  console.log('Slot T-02 state after race:', slotAfterRace);

  banner('DEMO 3: Failure Case & Full ROLLBACK');
  const countBefore = db.prepare('SELECT COUNT(*) AS res_cnt, (SELECT COUNT(*) FROM payment) AS pay_cnt FROM reservation').get();
  console.log('Counts BEFORE failed transaction:', countBefore);

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Step 1: Valid-looking reservation insert inside transaction
    db.prepare(`
      INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
      VALUES (2, 2, 5, '2026-12-18 09:00:00', '2026-12-18 11:00:00', 'CONFIRMED')
    `).run();

    // Step 2: Simulated downstream failure (violating payment XOR & positive amount CHECK constraint)
    db.prepare(`
      INSERT INTO payment (violation_id, exit_id, payer_user_id, amount, payment_method, payment_status, receipt_no)
      VALUES (NULL, NULL, 2, -250, 'UPI', 'FAILED', 'RCPT-ROLLBACK-TEST')
    `).run();

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    console.log('Caught error mid-transaction -> Executed ROLLBACK:', err.message);
  }

  const countAfter = db.prepare('SELECT COUNT(*) AS res_cnt, (SELECT COUNT(*) FROM payment) AS pay_cnt FROM reservation').get();
  console.log('Counts AFTER ROLLBACK (unchanged):', countAfter);

  banner('DEMO 4: SAVEPOINT Partial Rollback on Gate Exit');
  const checkin = checkInVehicle(db, { slotId: 5, vehicleId: 2, gateCode: 'G1-IN', recordedBy: 25 });
  const checkout = checkOutVehicle(db, {
    entryId: checkin.entry_id,
    gateCode: 'G1-OUT',
    recordedBy: 25,
    paymentMethod: 'UPI',
    simulateSavepointFailure: true,
  });
  console.log('Checkout with SAVEPOINT result:', checkout);

  banner('DEMO 5: Query Plan Verification (EXPLAIN QUERY PLAN)');
  const plan = db.prepare(`
    EXPLAIN QUERY PLAN
    SELECT ps.slot_id, ps.slot_code
    FROM parking_slot ps
    WHERE ps.zone_id = 1 AND ps.current_status = 'AVAILABLE'
  `).all();
  console.table(plan);

  db.close();
}

main();
