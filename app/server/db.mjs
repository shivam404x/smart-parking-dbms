import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import seedData from './seed_data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveDefaultDbPath() {
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') {
    return '/tmp/parking.db';
  }
  return path.join(__dirname, 'parking.db');
}

export function createParkingDb(dbPath = resolveDefaultDbPath()) {
  const isNew = dbPath === ':memory:' || !fs.existsSync(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  const hasUsers =
    !isNew &&
    Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get());

  if (isNew || !hasUsers) {
    initSchema(db);
    seedDatabase(db);
    runEtlToWarehouse(db);
  } else {
    createTriggers(db);
  }
  return db;
}

export function resetDemoDatabase(db) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DROP TRIGGER IF EXISTS trg_reservation_prevent_overlap;
    DROP TRIGGER IF EXISTS trg_entry_sync_slot_and_audit;
    DROP TRIGGER IF EXISTS trg_exit_release_slot_and_audit;
    DELETE FROM audit_log;
    DELETE FROM nosql_gate_events;
    DELETE FROM fact_parking_session;
    DELETE FROM dim_zone;
    DELETE FROM payment;
    DELETE FROM violation;
    DELETE FROM exit_log;
    DELETE FROM entry_log;
    DELETE FROM reservation;
    DELETE FROM visitor_pass;
    DELETE FROM visitor;
    DELETE FROM violation_type;
    DELETE FROM parking_slot;
    DELETE FROM parking_zone;
    DELETE FROM vehicle;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;
    PRAGMA foreign_keys = ON;
  `);
  seedDatabase(db);
  runEtlToWarehouse(db);
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id            INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name          TEXT NOT NULL,
      email              TEXT NOT NULL UNIQUE,
      phone              TEXT NOT NULL UNIQUE,
      user_role          TEXT NOT NULL CHECK (user_role IN ('STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN')),
      department_or_unit TEXT NOT NULL,
      account_status     TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')),
      created_at         TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicle (
      vehicle_id    INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id       INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
      plate_number  TEXT NOT NULL UNIQUE,
      vehicle_type  TEXT NOT NULL CHECK (vehicle_type IN ('TWO_WHEELER', 'CAR', 'SUV', 'EV', 'VAN')),
      make_model    TEXT NOT NULL,
      color         TEXT NOT NULL,
      is_ev         INTEGER NOT NULL DEFAULT 0 CHECK (is_ev IN (0, 1)),
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parking_zone (
      zone_id         INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_code       TEXT NOT NULL UNIQUE,
      zone_name       TEXT NOT NULL,
      location_desc   TEXT NOT NULL,
      total_capacity  INTEGER NOT NULL CHECK (total_capacity > 0),
      hourly_rate     REAL NOT NULL CHECK (hourly_rate >= 0),
      allows_visitors INTEGER NOT NULL DEFAULT 0 CHECK (allows_visitors IN (0, 1)),
      is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS parking_slot (
      slot_id        INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id        INTEGER NOT NULL REFERENCES parking_zone(zone_id) ON DELETE CASCADE ON UPDATE CASCADE,
      slot_code      TEXT NOT NULL,
      slot_type      TEXT NOT NULL CHECK (slot_type IN ('COMPACT', 'STANDARD', 'EV_CHARGING', 'HANDICAPPED', 'VISITOR', 'TWO_WHEELER')),
      floor_level    TEXT NOT NULL DEFAULT 'G',
      current_status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (current_status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE')),
      is_covered     INTEGER NOT NULL DEFAULT 0 CHECK (is_covered IN (0, 1)),
      UNIQUE (zone_id, slot_code)
    );

    CREATE TABLE IF NOT EXISTS reservation (
      reservation_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      vehicle_id     INTEGER NOT NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      slot_id        INTEGER NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      start_time     TEXT NOT NULL,
      end_time       TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK (end_time > start_time)
    );

    CREATE TABLE IF NOT EXISTS visitor (
      visitor_id      INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name       TEXT NOT NULL,
      phone           TEXT NOT NULL,
      id_proof_type   TEXT NOT NULL CHECK (id_proof_type IN ('AADHAAR', 'DRIVING_LICENSE', 'PASSPORT', 'COLLEGE_ID')),
      id_proof_number TEXT NOT NULL UNIQUE,
      host_user_id    INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );

    CREATE TABLE IF NOT EXISTS visitor_pass (
      pass_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id    INTEGER NOT NULL REFERENCES visitor(visitor_id) ON DELETE CASCADE ON UPDATE CASCADE,
      slot_id       INTEGER NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      vehicle_plate TEXT NOT NULL,
      valid_from    TEXT NOT NULL,
      valid_until   TEXT NOT NULL,
      pass_status   TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (pass_status IN ('ACTIVE', 'USED', 'EXPIRED', 'REVOKED')),
      issued_by     INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CHECK (valid_until > valid_from)
    );

    CREATE TABLE IF NOT EXISTS entry_log (
      entry_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_id        INTEGER NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      vehicle_id     INTEGER NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      reservation_id INTEGER NULL REFERENCES reservation(reservation_id) ON DELETE SET NULL ON UPDATE CASCADE,
      pass_id        INTEGER NULL REFERENCES visitor_pass(pass_id) ON DELETE SET NULL ON UPDATE CASCADE,
      gate_code      TEXT NOT NULL,
      entry_time     TEXT NOT NULL DEFAULT (datetime('now')),
      recorded_by    INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CHECK (vehicle_id IS NOT NULL OR pass_id IS NOT NULL)
    );

    CREATE TABLE IF NOT EXISTS exit_log (
      exit_id          INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_id         INTEGER NOT NULL UNIQUE REFERENCES entry_log(entry_id) ON DELETE CASCADE ON UPDATE CASCADE,
      gate_code        TEXT NOT NULL,
      exit_time        TEXT NOT NULL DEFAULT (datetime('now')),
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 0),
      computed_fee     REAL NOT NULL CHECK (computed_fee >= 0),
      recorded_by      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );

    CREATE TABLE IF NOT EXISTS violation_type (
      violation_type_id INTEGER PRIMARY KEY AUTOINCREMENT,
      code              TEXT NOT NULL UNIQUE,
      description       TEXT NOT NULL,
      base_penalty      REAL NOT NULL CHECK (base_penalty > 0)
    );

    CREATE TABLE IF NOT EXISTS violation (
      violation_id      INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id        INTEGER NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      pass_id           INTEGER NULL REFERENCES visitor_pass(pass_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      slot_id           INTEGER NULL REFERENCES parking_slot(slot_id) ON DELETE SET NULL ON UPDATE CASCADE,
      violation_type_id INTEGER NOT NULL REFERENCES violation_type(violation_type_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      reported_by       INTEGER NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      violation_time    TEXT NOT NULL DEFAULT (datetime('now')),
      notes             TEXT,
      status            TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PAID', 'WAIVED', 'DISPUTED')),
      CHECK (vehicle_id IS NOT NULL OR pass_id IS NOT NULL)
    );

    CREATE TABLE IF NOT EXISTS payment (
      payment_id     INTEGER PRIMARY KEY AUTOINCREMENT,
      violation_id   INTEGER NULL REFERENCES violation(violation_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      exit_id        INTEGER NULL REFERENCES exit_log(exit_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      payer_user_id  INTEGER NULL REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
      amount         REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'CARD', 'WALLET', 'CASH', 'PAYROLL_DEDUCT')),
      payment_status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (payment_status IN ('SUCCESS', 'FAILED', 'REFUNDED')),
      paid_at        TEXT NOT NULL DEFAULT (datetime('now')),
      receipt_no     TEXT NOT NULL UNIQUE,
      CHECK ((violation_id IS NOT NULL AND exit_id IS NULL) OR (violation_id IS NULL AND exit_id IS NOT NULL))
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      audit_id    INTEGER PRIMARY KEY AUTOINCREMENT,
      table_name  TEXT NOT NULL,
      record_pk   TEXT NOT NULL,
      action_type TEXT NOT NULL CHECK (action_type IN ('INSERT', 'UPDATE', 'DELETE')),
      changed_by  TEXT NOT NULL DEFAULT 'SYSTEM',
      old_summary TEXT,
      new_summary TEXT,
      changed_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- CO4 Star Schema Tables (Warehouse)
    CREATE TABLE IF NOT EXISTS dim_zone (
      zone_key       INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_id        INTEGER NOT NULL UNIQUE,
      zone_code      TEXT NOT NULL,
      zone_name      TEXT NOT NULL,
      total_capacity INTEGER NOT NULL,
      hourly_rate    REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fact_parking_session (
      session_fact_id  INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_id         INTEGER NOT NULL UNIQUE,
      zone_key         INTEGER NOT NULL REFERENCES dim_zone(zone_key),
      vehicle_type     TEXT NOT NULL,
      user_role        TEXT NOT NULL,
      park_date        TEXT NOT NULL,
      park_hour        INTEGER NOT NULL,
      was_reserved     INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL,
      revenue_inr      REAL NOT NULL
    );

    -- CO4 Embedded NoSQL Document Store mirror (mirrors nosql/parking_events_mongo.js)
    CREATE TABLE IF NOT EXISTS nosql_gate_events (
      doc_id     TEXT PRIMARY KEY,
      collection TEXT NOT NULL,
      zone_code  TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload    TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    -- Indexes
    CREATE INDEX IF NOT EXISTS idx_parking_slot_zone_status ON parking_slot (zone_id, current_status, slot_type);
    CREATE INDEX IF NOT EXISTS idx_reservation_slot_window ON reservation (slot_id, start_time, end_time);
    CREATE INDEX IF NOT EXISTS idx_entry_log_entry_time ON entry_log (entry_time);
    CREATE INDEX IF NOT EXISTS idx_violation_vehicle_status ON violation (vehicle_id, status);

    -- Views
    CREATE VIEW IF NOT EXISTS v_current_slot_availability AS
    SELECT
      pz.zone_id,
      pz.zone_code,
      pz.zone_name,
      pz.hourly_rate,
      pz.allows_visitors,
      COUNT(ps.slot_id) AS total_slots,
      SUM(CASE WHEN ps.current_status = 'AVAILABLE' THEN 1 ELSE 0 END) AS available_slots,
      SUM(CASE WHEN ps.current_status = 'RESERVED' THEN 1 ELSE 0 END) AS reserved_slots,
      SUM(CASE WHEN ps.current_status = 'OCCUPIED' THEN 1 ELSE 0 END) AS occupied_slots,
      SUM(CASE WHEN ps.current_status = 'MAINTENANCE' THEN 1 ELSE 0 END) AS maintenance_slots,
      ROUND((SUM(CASE WHEN ps.current_status IN ('OCCUPIED', 'RESERVED') THEN 1.0 ELSE 0.0 END) / COUNT(ps.slot_id)) * 100, 2) AS current_utilization_pct
    FROM parking_zone pz
    JOIN parking_slot ps ON ps.zone_id = pz.zone_id
    GROUP BY pz.zone_id, pz.zone_code, pz.zone_name, pz.hourly_rate, pz.allows_visitors;

    CREATE VIEW IF NOT EXISTS v_active_parked_vehicles AS
    SELECT
      el.entry_id,
      el.slot_id,
      pz.zone_id,
      pz.zone_code,
      ps.slot_code,
      COALESCE(v.plate_number, vp.vehicle_plate) AS plate_number,
      COALESCE(u.full_name, vis.full_name) AS driver_name,
      CASE WHEN el.vehicle_id IS NOT NULL THEN 'REGISTERED' ELSE 'VISITOR' END AS driver_category,
      COALESCE(v.is_ev, 0) AS is_ev,
      el.gate_code,
      el.entry_time
    FROM entry_log el
    LEFT JOIN exit_log ex ON ex.entry_id = el.entry_id
    JOIN parking_slot ps ON ps.slot_id = el.slot_id
    JOIN parking_zone pz ON pz.zone_id = ps.zone_id
    LEFT JOIN vehicle v ON v.vehicle_id = el.vehicle_id
    LEFT JOIN users u ON u.user_id = v.user_id
    LEFT JOIN visitor_pass vp ON vp.pass_id = el.pass_id
    LEFT JOIN visitor vis ON vis.visitor_id = vp.visitor_id
    WHERE ex.exit_id IS NULL;

    CREATE VIEW IF NOT EXISTS v_unpaid_violations AS
    SELECT
      vl.violation_id,
      vt.code AS violation_code,
      vt.description,
      vt.base_penalty,
      COALESCE(v.plate_number, vp.vehicle_plate) AS plate_number,
      COALESCE(u.full_name, vis.full_name) AS responsible_person,
      ps.slot_code,
      vl.violation_time,
      vl.status
    FROM violation vl
    JOIN violation_type vt ON vt.violation_type_id = vl.violation_type_id
    LEFT JOIN vehicle v ON v.vehicle_id = vl.vehicle_id
    LEFT JOIN users u ON u.user_id = v.user_id
    LEFT JOIN visitor_pass vp ON vp.pass_id = vl.pass_id
    LEFT JOIN visitor vis ON vis.visitor_id = vp.visitor_id
    LEFT JOIN parking_slot ps ON ps.slot_id = vl.slot_id
    WHERE vl.status IN ('OPEN', 'DISPUTED');
  `);
}

export function createTriggers(db) {
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_reservation_prevent_overlap
    BEFORE INSERT ON reservation
    WHEN NEW.status IN ('CONFIRMED', 'CHECKED_IN')
    BEGIN
      SELECT CASE
        WHEN EXISTS (
          SELECT 1 FROM reservation r
          WHERE r.slot_id = NEW.slot_id
            AND r.status IN ('CONFIRMED', 'CHECKED_IN')
            AND NEW.start_time < r.end_time
            AND NEW.end_time > r.start_time
        )
        THEN RAISE(ABORT, 'OVERLAPPING_RESERVATION: Slot already reserved in this time window')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_entry_sync_slot_and_audit
    AFTER INSERT ON entry_log
    BEGIN
      SELECT CASE
        WHEN (SELECT current_status FROM parking_slot WHERE slot_id = NEW.slot_id) IN ('OCCUPIED', 'MAINTENANCE')
        THEN RAISE(ABORT, 'SLOT_UNAVAILABLE: Slot is currently occupied or under maintenance')
      END;

      UPDATE parking_slot SET current_status = 'OCCUPIED' WHERE slot_id = NEW.slot_id;
      UPDATE reservation SET status = 'CHECKED_IN' WHERE reservation_id = NEW.reservation_id AND NEW.reservation_id IS NOT NULL;
      UPDATE visitor_pass SET pass_status = 'USED' WHERE pass_id = NEW.pass_id AND NEW.pass_id IS NOT NULL;

      INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary)
      VALUES ('entry_log', CAST(NEW.entry_id AS TEXT), 'INSERT', 'TRIGGER',
              'Checked in to slot_id=' || NEW.slot_id || ' gate=' || NEW.gate_code);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_exit_release_slot_and_audit
    AFTER INSERT ON exit_log
    BEGIN
      UPDATE parking_slot
      SET current_status = 'AVAILABLE'
      WHERE slot_id = (SELECT slot_id FROM entry_log WHERE entry_id = NEW.entry_id);

      UPDATE reservation
      SET status = 'COMPLETED'
      WHERE reservation_id = (SELECT reservation_id FROM entry_log WHERE entry_id = NEW.entry_id)
        AND (SELECT reservation_id FROM entry_log WHERE entry_id = NEW.entry_id) IS NOT NULL;

      INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary)
      VALUES ('exit_log', CAST(NEW.exit_id AS TEXT), 'INSERT', 'TRIGGER',
              'Exited entry_id=' || NEW.entry_id || ' fee=' || NEW.computed_fee);
    END;
  `);
}

export function seedDatabase(db) {
  const data = seedData;

  db.exec('BEGIN;');
  try {
    const insUser = db.prepare('INSERT INTO users (full_name, email, phone, user_role, department_or_unit, account_status) VALUES (?, ?, ?, ?, ?, ?)');
    for (const r of data.users) insUser.run(...r);

    const insVeh = db.prepare('INSERT INTO vehicle (user_id, plate_number, vehicle_type, make_model, color, is_ev) VALUES (?, ?, ?, ?, ?, ?)');
    for (const r of data.vehicles) insVeh.run(r[0], r[1], r[2], r[3], r[4], r[5] ? 1 : 0);

    const insZone = db.prepare('INSERT INTO parking_zone (zone_code, zone_name, location_desc, total_capacity, hourly_rate, allows_visitors, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const r of data.zones) insZone.run(r[0], r[1], r[2], r[3], r[4], r[5] ? 1 : 0, r[6] ? 1 : 0);

    const insSlot = db.prepare('INSERT INTO parking_slot (zone_id, slot_code, slot_type, floor_level, current_status, is_covered) VALUES (?, ?, ?, ?, ?, ?)');
    for (const r of data.slots) insSlot.run(r[0], r[1], r[2], r[3], r[4], r[5] ? 1 : 0);

    const insVType = db.prepare('INSERT INTO violation_type (code, description, base_penalty) VALUES (?, ?, ?)');
    for (const r of data.violationTypes) insVType.run(...r);

    const insVisitor = db.prepare('INSERT INTO visitor (full_name, phone, id_proof_type, id_proof_number, host_user_id) VALUES (?, ?, ?, ?, ?)');
    for (const r of data.visitors) insVisitor.run(...r);

    const insPass = db.prepare('INSERT INTO visitor_pass (visitor_id, slot_id, vehicle_plate, valid_from, valid_until, pass_status, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const r of data.visitorPasses) insPass.run(...r);

    const insRes = db.prepare('INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, ?)');
    for (const r of data.reservations) insRes.run(...r);

    const insEntry = db.prepare('INSERT INTO entry_log (slot_id, vehicle_id, reservation_id, pass_id, gate_code, entry_time, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const r of data.entryLogs) insEntry.run(...r);

    const insExit = db.prepare('INSERT INTO exit_log (entry_id, gate_code, exit_time, duration_minutes, computed_fee, recorded_by) VALUES (?, ?, ?, ?, ?, ?)');
    for (const r of data.exitLogs) insExit.run(...r);

    const insViol = db.prepare('INSERT INTO violation (vehicle_id, pass_id, slot_id, violation_type_id, reported_by, violation_time, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of data.violations) insViol.run(...r);

    const insPay = db.prepare('INSERT INTO payment (violation_id, exit_id, payer_user_id, amount, payment_method, payment_status, paid_at, receipt_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of data.payments) insPay.run(...r);

    // Seed NoSQL telemetry mirror documents
    const nosqlDocs = [
      ['EVT-9001', 'gate_telemetry_events', 'Z-MAIN', 'ANPR_SCAN', JSON.stringify({ event_id: 'EVT-9001', event_type: 'ANPR_SCAN', zone_code: 'Z-MAIN', slot_code: 'M-01', gate_code: 'G1-IN', anpr: { detected_plate: 'DL01AB1002', confidence: 0.98, camera_id: 'CAM-G1-01' }, tags: ['registered', 'reservation_matched'] }), '2026-12-01 10:00:12'],
      ['EVT-9002', 'gate_telemetry_events', 'Z-MAIN', 'ANPR_SCAN', JSON.stringify({ event_id: 'EVT-9002', event_type: 'ANPR_SCAN', zone_code: 'Z-MAIN', slot_code: 'M-02', gate_code: 'G1-IN', anpr: { detected_plate: 'MH12CD2003', confidence: 0.94, camera_id: 'CAM-G1-01' }, tags: ['registered'] }), '2026-12-01 11:14:40'],
      ['EVT-9003', 'gate_telemetry_events', 'Z-EV', 'TAILGATE_ALERT', JSON.stringify({ event_id: 'EVT-9003', event_type: 'TAILGATE_ALERT', zone_code: 'Z-EV', slot_code: 'EV-01', gate_code: 'G3-EV', severity: 'HIGH', anpr: { detected_plate: 'DL03LM6007', confidence: 0.71, blur_flag: true }, sensor_payload: { ev_charger_status: 'UNPLUGGED_OCCUPIED' }, tags: ['ev_blocking', 'manual_review_needed'] }), '2026-12-01 11:40:05'],
      ['EVT-9004', 'gate_telemetry_events', 'Z-VIS', 'BARRIER_OPEN', JSON.stringify({ event_id: 'EVT-9004', event_type: 'BARRIER_OPEN', zone_code: 'Z-VIS', slot_code: 'V-01', gate_code: 'G2-VIS', qr_verification: { scanner_id: 'KIOSK-G2', verified_in_ms: 140, host_notified: true }, tags: ['visitor', 'qr_verified'] }), '2026-12-01 13:15:02'],
      ['EVT-9005', 'gate_telemetry_events', 'Z-ENG', 'SENSOR_HEARTBEAT', JSON.stringify({ event_id: 'EVT-9005', event_type: 'SENSOR_HEARTBEAT', zone_code: 'Z-ENG', gate_code: 'G1-IN', iot_metrics: { active_nodes: 8, battery_avg_pct: 91.5 }, tags: ['telemetry'] }), '2026-12-01 13:30:00'],
      ['VINC-2026-01', 'visitor_incident_docs', 'Z-VIS', 'PASS_EXTENSION_REQUEST', JSON.stringify({ incident_code: 'VINC-2026-01', visitor_plate: 'VIS20XY120', metadata: { requested_extra_hours: 2, host_approval_channel: 'SMS_OTP' }, resolved: true }), '2026-12-01 14:10:00'],
    ];
    const insDoc = db.prepare('INSERT INTO nosql_gate_events (doc_id, collection, zone_code, event_type, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    for (const d of nosqlDocs) insDoc.run(...d);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  // Install runtime triggers AFTER historical seed load so historical entries/exits preserve seed statuses
  createTriggers(db);
}

export function calculateParkingFee(hourlyRate, entryTimeStr, exitTimeStr, isEv = false) {
  const entryMs = Date.parse(entryTimeStr.replace(' ', 'T') + 'Z');
  const exitMs = Date.parse(exitTimeStr.replace(' ', 'T') + 'Z');
  if (Number.isNaN(entryMs) || Number.isNaN(exitMs) || exitMs < entryMs) {
    throw new Error('Invalid entry/exit timestamps');
  }
  const minutes = Math.round((exitMs - entryMs) / 60000);
  if (minutes <= 15) return { minutes, fee: 0 };
  const hours = Math.ceil(minutes / 60);
  let fee = hours * hourlyRate;
  if (isEv) fee = Number((fee * 0.8).toFixed(2));
  return { minutes, fee };
}

export function allocateDynamicSlot(db, { userId, vehicleId, zoneId, slotType, startTime, endTime, actor = 'SYSTEM' }) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const user = db.prepare('SELECT user_id, full_name, account_status FROM users WHERE user_id = ?').get(userId);
    if (!user) throw new Error('USER_NOT_FOUND: Invalid user_id');
    if (user.account_status !== 'ACTIVE') {
      throw new Error(`USER_SUSPENDED: ${user.full_name} account status is ${user.account_status}`);
    }

    const vehicle = db.prepare('SELECT vehicle_id, user_id, plate_number, vehicle_type, is_ev FROM vehicle WHERE vehicle_id = ?').get(vehicleId);
    if (!vehicle) throw new Error('VEHICLE_NOT_FOUND: Invalid vehicle_id');
    if (vehicle.user_id !== user.user_id) {
      throw new Error('VEHICLE_OWNERSHIP_MISMATCH: Vehicle does not belong to selected user');
    }

    const candidate = db.prepare(`
      SELECT ps.slot_id, ps.slot_code, ps.slot_type, pz.zone_code
      FROM parking_slot ps
      JOIN parking_zone pz ON pz.zone_id = ps.zone_id
      WHERE ps.zone_id = ?
        AND (? IS NULL OR ps.slot_type = ?)
        AND ps.current_status = 'AVAILABLE'
        AND NOT EXISTS (
          SELECT 1 FROM reservation r
          WHERE r.slot_id = ps.slot_id
            AND r.status IN ('CONFIRMED', 'CHECKED_IN')
            AND ? < r.end_time
            AND ? > r.start_time
        )
      ORDER BY ps.slot_id ASC
      LIMIT 1
    `).get(zoneId, slotType || null, slotType || null, startTime, endTime);

    if (!candidate) {
      throw new Error(`NO_AVAILABLE_SLOTS: No free ${slotType || 'matching'} slot in zone_id=${zoneId}`);
    }

    const ins = db.prepare(`
      INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
      VALUES (?, ?, ?, ?, ?, 'CONFIRMED')
    `).run(userId, vehicleId, candidate.slot_id, startTime, endTime);

    const reservationId = Number(ins.lastInsertRowid);

    db.prepare(`UPDATE parking_slot SET current_status = 'RESERVED' WHERE slot_id = ?`).run(candidate.slot_id);
    db.prepare(`
      INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary)
      VALUES ('reservation', ?, 'INSERT', ?, ?)
    `).run(String(reservationId), actor, `Dynamic allocation slot=${candidate.slot_code} (${candidate.zone_code}) to ${user.full_name}`);

    db.exec('COMMIT;');
    return {
      reservation_id: reservationId,
      slot_id: candidate.slot_id,
      slot_code: candidate.slot_code,
      zone_code: candidate.zone_code,
      plate_number: vehicle.plate_number,
      user_name: user.full_name,
      status: 'CONFIRMED',
    };
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  }
}

export function checkInVehicle(db, { slotId, vehicleId = null, reservationId = null, passId = null, gateCode = 'G1-IN', recordedBy = 25 }) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const entryTime = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const res = db.prepare(`
      INSERT INTO entry_log (slot_id, vehicle_id, reservation_id, pass_id, gate_code, entry_time, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(slotId, vehicleId, reservationId, passId, gateCode, entryTime, recordedBy);

    db.exec('COMMIT;');
    return { entry_id: Number(res.lastInsertRowid), slot_id: slotId, entry_time: entryTime };
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  }
}

export function checkOutVehicle(db, { entryId, gateCode = 'G1-OUT', recordedBy = 25, paymentMethod = 'UPI', simulateSavepointFailure = false }) {
  db.exec('BEGIN IMMEDIATE;');
  let savepointRolledBack = false;
  try {
    const row = db.prepare(`
      SELECT el.entry_id, el.slot_id, el.entry_time, el.vehicle_id, pz.zone_id, pz.hourly_rate,
             v.user_id, v.is_ev
      FROM entry_log el
      JOIN parking_slot ps ON ps.slot_id = el.slot_id
      JOIN parking_zone pz ON pz.zone_id = ps.zone_id
      LEFT JOIN vehicle v ON v.vehicle_id = el.vehicle_id
      LEFT JOIN exit_log ex ON ex.entry_id = el.entry_id
      WHERE el.entry_id = ? AND ex.exit_id IS NULL
    `).get(entryId);

    if (!row) throw new Error('ACTIVE_ENTRY_NOT_FOUND: Entry does not exist or has already exited');

    const nowMs = Date.now();
    const entryMs = Date.parse(row.entry_time.replace(' ', 'T') + 'Z');
    const exitTime = new Date(Math.max(nowMs, entryMs + 60 * 60000)).toISOString().slice(0, 19).replace('T', ' ');
    const { minutes, fee } = calculateParkingFee(row.hourly_rate, row.entry_time, exitTime, Boolean(row.is_ev));

    const exitRes = db.prepare(`
      INSERT INTO exit_log (entry_id, gate_code, exit_time, duration_minutes, computed_fee, recorded_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(entryId, gateCode, exitTime, minutes, fee, recordedBy);

    const exitId = Number(exitRes.lastInsertRowid);
    const receiptNo = `RCPT-${Date.now()}-${exitId}`;

    if (fee > 0) {
      db.prepare(`
        INSERT INTO payment (exit_id, payer_user_id, amount, payment_method, payment_status, paid_at, receipt_no)
        VALUES (?, ?, ?, ?, 'SUCCESS', ?, ?)
      `).run(exitId, row.user_id || null, fee, paymentMethod, exitTime, receiptNo);
    }

    // Demonstrate SAVEPOINT for optional fine settlement
    db.exec('SAVEPOINT sp_optional_fine;');
    try {
      if (simulateSavepointFailure) {
        // Deliberately violate CHECK constraint (negative amount) to prove SAVEPOINT recovery
        db.prepare(`
          INSERT INTO payment (violation_id, exit_id, payer_user_id, amount, payment_method, payment_status, receipt_no)
          VALUES (1, NULL, ?, -100, 'UPI', 'FAILED', 'RCPT-BAD')
        `).run(row.user_id || null);
      }
      db.exec('RELEASE SAVEPOINT sp_optional_fine;');
    } catch {
      db.exec('ROLLBACK TO SAVEPOINT sp_optional_fine;');
      db.exec('RELEASE SAVEPOINT sp_optional_fine;');
      savepointRolledBack = true;
      db.prepare(`
        INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary)
        VALUES ('payment', ?, 'INSERT', 'SAVEPOINT_DEMO', 'Optional fine payment failed; rolled back to SAVEPOINT without losing exit_id=' || ?)
      `).run(String(exitId), String(exitId));
    }

    db.exec('COMMIT;');
    return {
      exit_id: exitId,
      entry_id: entryId,
      duration_minutes: minutes,
      computed_fee: fee,
      receipt_no: fee > 0 ? receiptNo : null,
      savepoint_rolled_back: savepointRolledBack,
    };
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  }
}

export function runEtlToWarehouse(db) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.exec(`
      INSERT INTO dim_zone (zone_id, zone_code, zone_name, total_capacity, hourly_rate)
      SELECT zone_id, zone_code, zone_name, total_capacity, hourly_rate
      FROM parking_zone
      WHERE 1=1
      ON CONFLICT(zone_id) DO UPDATE SET
        zone_name = excluded.zone_name,
        total_capacity = excluded.total_capacity,
        hourly_rate = excluded.hourly_rate;

      INSERT INTO fact_parking_session (
        entry_id, zone_key, vehicle_type, user_role, park_date, park_hour,
        was_reserved, duration_minutes, revenue_inr
      )
      SELECT
        el.entry_id,
        dz.zone_key,
        COALESCE(v.vehicle_type, 'VISITOR'),
        COALESCE(u.user_role, 'VISITOR'),
        substr(el.entry_time, 1, 10),
        CAST(substr(el.entry_time, 12, 2) AS INTEGER),
        CASE WHEN el.reservation_id IS NOT NULL THEN 1 ELSE 0 END,
        COALESCE(ex.duration_minutes, 0),
        COALESCE(ex.computed_fee, 0)
      FROM entry_log el
      JOIN parking_slot ps ON ps.slot_id = el.slot_id
      JOIN dim_zone dz ON dz.zone_id = ps.zone_id
      LEFT JOIN exit_log ex ON ex.entry_id = el.entry_id
      LEFT JOIN vehicle v ON v.vehicle_id = el.vehicle_id
      LEFT JOIN users u ON u.user_id = v.user_id
      WHERE 1=1
      ON CONFLICT(entry_id) DO UPDATE SET
        duration_minutes = excluded.duration_minutes,
        revenue_inr = excluded.revenue_inr;
    `);
    db.exec('COMMIT;');
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  }
}
