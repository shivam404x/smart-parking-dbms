import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  createParkingDb,
  resetDemoDatabase,
  allocateDynamicSlot,
  checkInVehicle,
  checkOutVehicle,
  runEtlToWarehouse,
} from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(dbPath) {
  const db = createParkingDb(dbPath);
  const app = express();
  app.use(express.json());

  // RBAC middleware reading active role header (for interactive role-based testing)
  function getActor(req) {
    const role = String(req.headers['x-user-role'] || 'ADMIN').toUpperCase();
    const userId = Number(req.headers['x-actor-id'] || 29);
    return { role, userId };
  }

  function requireRole(allowedRoles) {
    return (req, res, next) => {
      const actor = getActor(req);
      if (!allowedRoles.includes(actor.role)) {
        return res.status(403).json({
          error: 'RBAC_FORBIDDEN',
          message: `Role '${actor.role}' is not permitted to perform this action. Required: ${allowedRoles.join(' or ')}.`,
        });
      }
      req.actor = actor;
      next();
    };
  }

  app.get('/api/health', (_req, res) => {
    const counts = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM vehicle) AS vehicles,
        (SELECT COUNT(*) FROM parking_slot) AS slots,
        (SELECT COUNT(*) FROM reservation) AS reservations,
        (SELECT COUNT(*) FROM entry_log) AS entries,
        (SELECT COUNT(*) FROM exit_log) AS exits,
        (SELECT COUNT(*) FROM violation) AS violations,
        (SELECT COUNT(*) FROM payment) AS payments
    `).get();
    res.json({ status: 'ok', engine: 'sqlite (PostgreSQL parity)', counts });
  });

  app.get('/api/overview', (_req, res) => {
    const zones = db.prepare('SELECT * FROM v_current_slot_availability ORDER BY zone_code').all();
    const activeVehicles = db.prepare('SELECT * FROM v_active_parked_vehicles ORDER BY entry_time DESC').all();
    const unpaidViolations = db.prepare('SELECT * FROM v_unpaid_violations ORDER BY violation_time DESC').all();
    const recentAudit = db.prepare('SELECT * FROM audit_log ORDER BY audit_id DESC LIMIT 12').all();
    const totals = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM parking_slot) AS total_slots,
        (SELECT COUNT(*) FROM parking_slot WHERE current_status = 'AVAILABLE') AS available_slots,
        (SELECT COUNT(*) FROM parking_slot WHERE current_status = 'OCCUPIED') AS occupied_slots,
        (SELECT COUNT(*) FROM parking_slot WHERE current_status = 'RESERVED') AS reserved_slots,
        (SELECT COALESCE(SUM(amount), 0) FROM payment WHERE payment_status = 'SUCCESS') AS total_revenue,
        (SELECT COUNT(*) FROM violation WHERE status = 'OPEN') AS open_violations
    `).get();

    res.json({ totals, zones, activeVehicles, unpaidViolations, recentAudit });
  });

  app.get('/api/slots', (req, res) => {
    const zoneId = req.query.zoneId ? Number(req.query.zoneId) : null;
    const zones = db.prepare('SELECT * FROM parking_zone ORDER BY zone_code').all();
    const slots = db.prepare(`
      SELECT ps.*, pz.zone_code, pz.zone_name, pz.hourly_rate
      FROM parking_slot ps
      JOIN parking_zone pz ON pz.zone_id = ps.zone_id
      WHERE (? IS NULL OR ps.zone_id = ?)
      ORDER BY pz.zone_id, ps.slot_id
    `).all(zoneId, zoneId);
    res.json({ zones, slots });
  });

  app.get('/api/reference', (_req, res) => {
    const users = db.prepare('SELECT user_id, full_name, email, user_role, department_or_unit, account_status FROM users ORDER BY user_id').all();
    const vehicles = db.prepare(`
      SELECT v.*, u.full_name AS owner_name, u.account_status
      FROM vehicle v
      JOIN users u ON u.user_id = v.user_id
      ORDER BY v.vehicle_id
    `).all();
    const violationTypes = db.prepare('SELECT * FROM violation_type ORDER BY violation_type_id').all();
    const reservations = db.prepare(`
      SELECT r.*, u.full_name, v.plate_number, ps.slot_code, pz.zone_code
      FROM reservation r
      JOIN users u ON u.user_id = r.user_id
      JOIN vehicle v ON v.vehicle_id = r.vehicle_id
      JOIN parking_slot ps ON ps.slot_id = r.slot_id
      JOIN parking_zone pz ON pz.zone_id = ps.zone_id
      ORDER BY r.reservation_id DESC
      LIMIT 30
    `).all();
    const visitorPasses = db.prepare(`
      SELECT vp.*, vis.full_name AS visitor_name, vis.id_proof_type, ps.slot_code
      FROM visitor_pass vp
      JOIN visitor vis ON vis.visitor_id = vp.visitor_id
      JOIN parking_slot ps ON ps.slot_id = vp.slot_id
      ORDER BY vp.pass_id DESC
      LIMIT 20
    `).all();
    res.json({ users, vehicles, violationTypes, reservations, visitorPasses });
  });

  // Dynamic Slot Allocation (Atomic Transaction)
  app.post('/api/reservations/allocate', requireRole(['STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN']), (req, res) => {
    try {
      const { userId, vehicleId, zoneId, slotType, startTime, endTime } = req.body;
      if (!userId || !vehicleId || !zoneId || !startTime || !endTime) {
        return res.status(400).json({ error: 'MISSING_FIELDS', message: 'userId, vehicleId, zoneId, startTime, endTime are required' });
      }
      const result = allocateDynamicSlot(db, {
        userId: Number(userId),
        vehicleId: Number(vehicleId),
        zoneId: Number(zoneId),
        slotType: slotType || null,
        startTime,
        endTime,
        actor: `${req.actor.role}#${req.actor.userId}`,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(409).json({ error: 'ALLOCATION_REJECTED', message: err.message });
    }
  });

  app.post('/api/reservations/:id/cancel', requireRole(['STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN']), (req, res) => {
    const resId = Number(req.params.id);
    db.exec('BEGIN IMMEDIATE;');
    try {
      const existing = db.prepare('SELECT * FROM reservation WHERE reservation_id = ?').get(resId);
      if (!existing) {
        db.exec('ROLLBACK;');
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Reservation not found' });
      }
      if (existing.status !== 'CONFIRMED') {
        db.exec('ROLLBACK;');
        return res.status(409).json({ error: 'INVALID_STATE', message: `Only CONFIRMED reservations can be cancelled (current=${existing.status})` });
      }
      db.prepare(`UPDATE reservation SET status = 'CANCELLED' WHERE reservation_id = ?`).run(resId);
      db.prepare(`UPDATE parking_slot SET current_status = 'AVAILABLE' WHERE slot_id = ? AND current_status = 'RESERVED'`).run(existing.slot_id);
      db.prepare(`INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary) VALUES ('reservation', ?, 'UPDATE', ?, 'Reservation cancelled and slot released')`).run(String(resId), req.actor.role);
      db.exec('COMMIT;');
      res.json({ reservation_id: resId, status: 'CANCELLED' });
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch {}
      res.status(500).json({ error: 'CANCEL_FAILED', message: err.message });
    }
  });

  // Two-Session Concurrency Simulation
  app.post('/api/concurrency/simulate', requireRole(['STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN']), async (req, res) => {
    const zoneId = Number(req.body.zoneId || 5); // Default Z-VIS or chosen zone
    const startTime = req.body.startTime || '2026-12-05 10:00:00';
    const endTime = req.body.endTime || '2026-12-05 12:00:00';
    const simulateLastSlotContention = req.body.simulateLastSlotContention !== false;

    const results = [];
    // Use an isolated savepoint/rollback or run two competing allocations on a dedicated slot pool
    const freeSlotsBefore = db.prepare(`SELECT slot_id, slot_code FROM parking_slot WHERE zone_id = ? AND current_status = 'AVAILABLE' ORDER BY slot_id`).all(zoneId);
    if (freeSlotsBefore.length === 0) {
      return res.status(409).json({ error: 'NO_FREE_SLOTS', message: 'Select a zone with at least 1 AVAILABLE slot to demonstrate contention.' });
    }

    // If simulateLastSlotContention is true and >1 slots are free, temporarily hold extras inside a single outer test? No, we shouldn't mutate unrelated data permanently.
    // Instead, run two asynchronous concurrent promises targeting the same specific slot (or dynamic zone pool) and restore/report cleanly if dryRun, OR perform real allocation for User A (vehicle 2) and User B (vehicle 3)!
    const pairA = { userId: 2, vehicleId: 2 };
    const pairB = { userId: 3, vehicleId: 3 };

    const attempt = (label, pair, forceSingleSlotId) =>
      new Promise((resolve) => {
        setImmediate(() => {
          try {
            if (forceSingleSlotId) {
              // Direct competing attempt for the exact same slot_id (triggers overlap/status lock check)
              db.exec('BEGIN IMMEDIATE;');
              const slot = db.prepare(`SELECT slot_id, slot_code, current_status FROM parking_slot WHERE slot_id = ?`).get(forceSingleSlotId);
              if (!slot || slot.current_status !== 'AVAILABLE') {
                db.exec('ROLLBACK;');
                return resolve({ session: label, outcome: 'REJECTED_CONFLICT', reason: `Slot ${slot?.slot_code || forceSingleSlotId} is already ${slot?.current_status || 'UNAVAILABLE'} (double-allocation prevented)` });
              }
              const r = db.prepare(`INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status) VALUES (?, ?, ?, ?, ?, 'CONFIRMED')`)
                .run(pair.userId, pair.vehicleId, forceSingleSlotId, startTime, endTime);
              db.prepare(`UPDATE parking_slot SET current_status = 'RESERVED' WHERE slot_id = ?`).run(forceSingleSlotId);
              db.prepare(`INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary) VALUES ('reservation', ?, 'INSERT', ?, ?)`).run(String(r.lastInsertRowid), label, `Concurrency test won slot ${slot.slot_code}`);
              db.exec('COMMIT;');
              return resolve({ session: label, outcome: 'ALLOCATED', slot_id: slot.slot_id, slot_code: slot.slot_code, reservation_id: Number(r.lastInsertRowid) });
            }
            const allocated = allocateDynamicSlot(db, { ...pair, zoneId, slotType: null, startTime, endTime, actor: label });
            resolve({ session: label, outcome: 'ALLOCATED', ...allocated });
          } catch (err) {
            try { db.exec('ROLLBACK;'); } catch {}
            resolve({ session: label, outcome: 'REJECTED_CONFLICT', reason: err.message });
          }
        });
      });

    const targetSlotId = simulateLastSlotContention ? freeSlotsBefore[0].slot_id : null;
    const [resA, resB] = await Promise.all([
      attempt('Session-A', pairA, targetSlotId),
      attempt('Session-B', pairB, targetSlotId),
    ]);
    results.push(resA, resB);

    res.json({
      mode: simulateLastSlotContention ? 'SINGLE_SLOT_CONTENTION' : 'DYNAMIC_ZONE_POOL',
      targetSlot: freeSlotsBefore[0],
      isolationMechanism: 'BEGIN IMMEDIATE write-lock + slot status & overlap trigger verification',
      results,
    });
  });

  // Gate Check-in (Security / Admin only)
  app.post('/api/gate/checkin', requireRole(['SECURITY', 'ADMIN']), (req, res) => {
    try {
      const { slotId, vehicleId, reservationId, passId, gateCode } = req.body;
      if (!slotId) return res.status(400).json({ error: 'MISSING_SLOT', message: 'slotId is required' });
      const out = checkInVehicle(db, {
        slotId: Number(slotId),
        vehicleId: vehicleId ? Number(vehicleId) : null,
        reservationId: reservationId ? Number(reservationId) : null,
        passId: passId ? Number(passId) : null,
        gateCode: gateCode || 'G1-IN',
        recordedBy: req.actor.userId,
      });
      res.status(201).json(out);
    } catch (err) {
      res.status(409).json({ error: 'CHECKIN_FAILED', message: err.message });
    }
  });

  // Gate Check-out (Security / Admin only, demonstrates SAVEPOINT)
  app.post('/api/gate/checkout', requireRole(['SECURITY', 'ADMIN']), (req, res) => {
    try {
      const { entryId, gateCode, paymentMethod, simulateSavepointFailure } = req.body;
      if (!entryId) return res.status(400).json({ error: 'MISSING_ENTRY', message: 'entryId is required' });
      const out = checkOutVehicle(db, {
        entryId: Number(entryId),
        gateCode: gateCode || 'G1-OUT',
        recordedBy: req.actor.userId,
        paymentMethod: paymentMethod || 'UPI',
        simulateSavepointFailure: Boolean(simulateSavepointFailure),
      });
      res.json(out);
    } catch (err) {
      res.status(409).json({ error: 'CHECKOUT_FAILED', message: err.message });
    }
  });

  // Issue Visitor Pass (Security / Admin only)
  app.post('/api/visitors/pass', requireRole(['SECURITY', 'ADMIN']), (req, res) => {
    const { fullName, phone, idProofType, idProofNumber, hostUserId, slotId, vehiclePlate, validFrom, validUntil } = req.body;
    if (!fullName || !phone || !idProofType || !idProofNumber || !hostUserId || !slotId || !vehiclePlate || !validFrom || !validUntil) {
      return res.status(400).json({ error: 'MISSING_FIELDS', message: 'All visitor pass fields are required' });
    }
    db.exec('BEGIN IMMEDIATE;');
    try {
      const slot = db.prepare('SELECT slot_id, slot_code, current_status FROM parking_slot WHERE slot_id = ?').get(Number(slotId));
      if (!slot || slot.current_status !== 'AVAILABLE') {
        throw new Error(`Slot ${slot?.slot_code || slotId} is not AVAILABLE`);
      }
      let visitor = db.prepare('SELECT visitor_id FROM visitor WHERE id_proof_number = ?').get(idProofNumber);
      let visitorId;
      if (visitor) {
        visitorId = visitor.visitor_id;
      } else {
        const vRes = db.prepare(`INSERT INTO visitor (full_name, phone, id_proof_type, id_proof_number, host_user_id) VALUES (?, ?, ?, ?, ?)`)
          .run(fullName, phone, idProofType, idProofNumber, Number(hostUserId));
        visitorId = Number(vRes.lastInsertRowid);
      }

      const passRes = db.prepare(`
        INSERT INTO visitor_pass (visitor_id, slot_id, vehicle_plate, valid_from, valid_until, pass_status, issued_by)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?)
      `).run(visitorId, Number(slotId), vehiclePlate.toUpperCase(), validFrom, validUntil, req.actor.userId);

      db.prepare(`UPDATE parking_slot SET current_status = 'RESERVED' WHERE slot_id = ?`).run(Number(slotId));
      db.prepare(`INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary) VALUES ('visitor_pass', ?, 'INSERT', ?, ?)`).run(
        String(passRes.lastInsertRowid),
        req.actor.role,
        `Visitor pass issued for ${vehiclePlate.toUpperCase()} on slot ${slot.slot_code}`
      );
      db.exec('COMMIT;');
      res.status(201).json({ pass_id: Number(passRes.lastInsertRowid), visitor_id: visitorId, slot_code: slot.slot_code });
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch {}
      res.status(409).json({ error: 'VISITOR_PASS_FAILED', message: err.message });
    }
  });

  // Report Violation (Security / Admin only)
  app.post('/api/violations', requireRole(['SECURITY', 'ADMIN']), (req, res) => {
    const { vehicleId, passId, slotId, violationTypeId, notes } = req.body;
    if ((!vehicleId && !passId) || !violationTypeId) {
      return res.status(400).json({ error: 'MISSING_FIELDS', message: 'vehicleId or passId and violationTypeId are required' });
    }
    try {
      const ins = db.prepare(`
        INSERT INTO violation (vehicle_id, pass_id, slot_id, violation_type_id, reported_by, notes, status)
        VALUES (?, ?, ?, ?, ?, ?, 'OPEN')
      `).run(vehicleId ? Number(vehicleId) : null, passId ? Number(passId) : null, slotId ? Number(slotId) : null, Number(violationTypeId), req.actor.userId, notes || '');
      res.status(201).json({ violation_id: Number(ins.lastInsertRowid), status: 'OPEN' });
    } catch (err) {
      res.status(400).json({ error: 'VIOLATION_FAILED', message: err.message });
    }
  });

  // Pay Violation Fine
  app.post('/api/violations/:id/pay', requireRole(['STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN']), (req, res) => {
    const violationId = Number(req.params.id);
    const paymentMethod = req.body.paymentMethod || 'UPI';
    db.exec('BEGIN IMMEDIATE;');
    try {
      const v = db.prepare(`
        SELECT vl.violation_id, vl.status, vt.base_penalty, veh.user_id AS owner_id
        FROM violation vl
        JOIN violation_type vt ON vt.violation_type_id = vl.violation_type_id
        LEFT JOIN vehicle veh ON veh.vehicle_id = vl.vehicle_id
        WHERE vl.violation_id = ?
      `).get(violationId);

      if (!v) throw new Error('Violation not found');
      if (v.status !== 'OPEN' && v.status !== 'DISPUTED') throw new Error(`Violation is already ${v.status}`);

      const receiptNo = `RCPT-FINE-${Date.now()}-${violationId}`;
      db.prepare(`
        INSERT INTO payment (violation_id, exit_id, payer_user_id, amount, payment_method, payment_status, receipt_no)
        VALUES (?, NULL, ?, ?, ?, 'SUCCESS', ?)
      `).run(violationId, v.owner_id || req.actor.userId, v.base_penalty, paymentMethod, receiptNo);

      db.prepare(`UPDATE violation SET status = 'PAID' WHERE violation_id = ?`).run(violationId);
      db.prepare(`INSERT INTO audit_log (table_name, record_pk, action_type, changed_by, new_summary) VALUES ('violation', ?, 'UPDATE', ?, ?)`).run(
        String(violationId),
        req.actor.role,
        `Fine paid via ${paymentMethod} (${receiptNo})`
      );
      db.exec('COMMIT;');
      res.json({ violation_id: violationId, status: 'PAID', amount: v.base_penalty, receipt_no: receiptNo });
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch {}
      res.status(409).json({ error: 'PAYMENT_FAILED', message: err.message });
    }
  });

  // Project 6 Analytics & Complex SQL Showcase
  app.get('/api/analytics/queries', (_req, res) => {
    const zoneUtilizationRanking = db.prepare(`
      WITH zone_sessions AS (
        SELECT
          pz.zone_id,
          pz.zone_code,
          pz.zone_name,
          pz.total_capacity,
          COUNT(el.entry_id) AS total_entries,
          ROUND(CAST(COUNT(el.entry_id) AS REAL) / pz.total_capacity, 2) AS entries_per_slot
        FROM parking_zone pz
        LEFT JOIN parking_slot ps ON ps.zone_id = pz.zone_id
        LEFT JOIN entry_log el ON el.slot_id = ps.slot_id
        GROUP BY pz.zone_id, pz.zone_code, pz.zone_name, pz.total_capacity
      )
      SELECT
        zone_code, zone_name, total_capacity, total_entries, entries_per_slot,
        RANK() OVER (ORDER BY entries_per_slot DESC) AS utilization_rank,
        DENSE_RANK() OVER (ORDER BY entries_per_slot DESC) AS utilization_dense_rank
      FROM zone_sessions
      ORDER BY utilization_rank, zone_code
    `).all();

    const avgDurationByZone = db.prepare(`
      SELECT
        pz.zone_code,
        pz.zone_name,
        COALESCE(v.vehicle_type, 'VISITOR') AS vehicle_category,
        COUNT(ex.exit_id) AS completed_sessions,
        ROUND(AVG(ex.duration_minutes), 1) AS avg_duration_minutes,
        ROUND(AVG(ex.computed_fee), 2) AS avg_fee_inr
      FROM exit_log ex
      JOIN entry_log el ON el.entry_id = ex.entry_id
      JOIN parking_slot ps ON ps.slot_id = el.slot_id
      JOIN parking_zone pz ON pz.zone_id = ps.zone_id
      LEFT JOIN vehicle v ON v.vehicle_id = el.vehicle_id
      GROUP BY pz.zone_code, pz.zone_name, COALESCE(v.vehicle_type, 'VISITOR')
      ORDER BY avg_duration_minutes DESC
    `).all();

    const peakHours = db.prepare(`
      WITH hourly AS (
        SELECT CAST(substr(entry_time, 12, 2) AS INTEGER) AS entry_hour, COUNT(*) AS total_entries
        FROM entry_log
        GROUP BY CAST(substr(entry_time, 12, 2) AS INTEGER)
      )
      SELECT
        printf('%02d:00 - %02d:00', entry_hour, (entry_hour + 1) % 24) AS hour_window,
        entry_hour,
        total_entries,
        ROUND((total_entries * 100.0) / SUM(total_entries) OVER (), 2) AS share_pct,
        DENSE_RANK() OVER (ORDER BY total_entries DESC) AS peak_rank
      FROM hourly
      ORDER BY total_entries DESC, entry_hour ASC
    `).all();

    const repeatViolators = db.prepare(`
      SELECT
        u.user_id, u.full_name, u.user_role, u.account_status, v.plate_number,
        COUNT(vl.violation_id) AS total_violations,
        SUM(vt.base_penalty) AS total_fines_assessed,
        SUM(CASE WHEN vl.status = 'OPEN' THEN vt.base_penalty ELSE 0 END) AS unpaid_fines
      FROM users u
      JOIN vehicle v ON v.user_id = u.user_id
      JOIN violation vl ON vl.vehicle_id = v.vehicle_id
      JOIN violation_type vt ON vt.violation_type_id = vl.violation_type_id
      GROUP BY u.user_id, u.full_name, u.user_role, u.account_status, v.plate_number
      HAVING COUNT(vl.violation_id) >= 2
      ORDER BY total_violations DESC, unpaid_fines DESC
    `).all();

    const noShowUsers = db.prepare(`
      SELECT u.user_id, u.full_name, u.email, u.user_role, COUNT(r.reservation_id) AS no_show_count
      FROM users u
      JOIN reservation r ON r.user_id = u.user_id
      WHERE r.status = 'NO_SHOW'
      GROUP BY u.user_id, u.full_name, u.email, u.user_role
      ORDER BY no_show_count DESC, u.full_name
    `).all();

    const warehouseRollup = db.prepare(`
      SELECT
        dz.zone_code,
        fps.user_role,
        COUNT(*) AS sessions,
        ROUND(AVG(fps.duration_minutes), 1) AS avg_minutes,
        ROUND(SUM(fps.revenue_inr), 2) AS total_revenue_inr
      FROM fact_parking_session fps
      JOIN dim_zone dz ON dz.zone_key = fps.zone_key
      GROUP BY dz.zone_code, fps.user_role
      ORDER BY total_revenue_inr DESC
    `).all();

    res.json({
      zoneUtilizationRanking,
      avgDurationByZone,
      peakHours,
      repeatViolators,
      noShowUsers,
      warehouseRollup,
    });
  });

  app.post('/api/analytics/etl', requireRole(['ADMIN']), (_req, res) => {
    runEtlToWarehouse(db);
    const factCount = db.prepare('SELECT COUNT(*) AS count FROM fact_parking_session').get().count;
    res.json({ status: 'ETL_COMPLETE', fact_rows: factCount });
  });

  // SQL Injection Prevention Demo (Parameterized vs Vulnerable explanation)
  app.post('/api/security/sqli-test', (req, res) => {
    const plateInput = String(req.body.plateInput || '');
    // Safe parameterized query: input is bound as a literal value, NEVER interpolated into SQL
    const matchedRows = db.prepare(`
      SELECT v.vehicle_id, v.plate_number, v.vehicle_type, v.make_model, u.full_name, u.account_status
      FROM vehicle v
      JOIN users u ON u.user_id = v.user_id
      WHERE v.plate_number = ?
    `).all(plateInput);

    const looksLikeInjection = /('|--|;|\bOR\b|\bUNION\b|\bDROP\b)/i.test(plateInput);
    res.json({
      input: plateInput,
      looksLikeInjection,
      queryExecuted: 'SELECT ... FROM vehicle WHERE plate_number = ? (Bound Parameter)',
      vulnerableEquivalent: `SELECT ... FROM vehicle WHERE plate_number = '${plateInput}'`,
      matchedCount: matchedRows.length,
      matchedRows,
      protectionStatus: looksLikeInjection
        ? 'NEUTRALIZED: Payload treated as a literal string; 0 unintended rows exposed.'
        : 'SAFE_LOOKUP_EXECUTED',
    });
  });

  // CO4 NoSQL Event Log Endpoints & Aggregation
  app.get('/api/nosql/events', (_req, res) => {
    const docs = db.prepare('SELECT * FROM nosql_gate_events ORDER BY created_at DESC').all().map((row) => ({
      ...row,
      payload: JSON.parse(row.payload),
    }));

    // Aggregation pipeline equivalent (by zone_code)
    const zoneAgg = {};
    const tagCounts = {};
    for (const d of docs) {
      if (!zoneAgg[d.zone_code]) {
        zoneAgg[d.zone_code] = { zone_code: d.zone_code, total_events: 0, alerts: 0, confidences: [] };
      }
      zoneAgg[d.zone_code].total_events += 1;
      if (d.event_type === 'TAILGATE_ALERT') zoneAgg[d.zone_code].alerts += 1;
      if (d.payload?.anpr?.confidence) zoneAgg[d.zone_code].confidences.push(d.payload.anpr.confidence);
      if (Array.isArray(d.payload?.tags)) {
        for (const t of d.payload.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    }

    const aggregationByZone = Object.values(zoneAgg).map((z) => ({
      zone_code: z.zone_code,
      total_events: z.total_events,
      alerts: z.alerts,
      avg_anpr_confidence: z.confidences.length
        ? Number((z.confidences.reduce((a, b) => a + b, 0) / z.confidences.length).toFixed(2))
        : null,
    }));

    res.json({
      documents: docs,
      aggregationByZone,
      tagFrequency: Object.entries(tagCounts).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count),
    });
  });

  app.post('/api/nosql/events', requireRole(['SECURITY', 'ADMIN']), (req, res) => {
    const { zone_code, event_type, plate, confidence, notes } = req.body;
    if (!zone_code || !event_type) {
      return res.status(400).json({ error: 'MISSING_FIELDS', message: 'zone_code and event_type are required' });
    }
    const docId = `EVT-${Date.now().toString().slice(-5)}`;
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const payload = {
      event_id: docId,
      event_type,
      zone_code,
      anpr: plate ? { detected_plate: plate.toUpperCase(), confidence: Number(confidence || 0.95) } : undefined,
      notes: notes || undefined,
      tags: [event_type.toLowerCase(), 'live_ingest'],
    };
    db.prepare(`INSERT INTO nosql_gate_events (doc_id, collection, zone_code, event_type, payload, created_at) VALUES (?, 'gate_telemetry_events', ?, ?, ?, ?)`)
      .run(docId, zone_code, event_type, JSON.stringify(payload), now);
    res.status(201).json({ doc_id: docId, payload });
  });

  app.post('/api/admin/reset', requireRole(['ADMIN']), (_req, res) => {
    resetDemoDatabase(db);
    res.json({ status: 'RESET_COMPLETE', message: 'Database restored to 441 initial seed records.' });
  });

  // Serve built React frontend locally (on Vercel CDN serves app/dist directly)
  const distDir = path.resolve(__dirname, '../dist');
  if (!process.env.VERCEL && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, db };
}

// Start server only when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4100);
  const { app } = createApp();
  app.listen(port, () => {
    console.log(`Smart Parking DBMS API & UI running at http://localhost:${port}`);
  });
}
