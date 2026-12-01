import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import http from 'node:http';
import { createApp } from '../app/server/index.mjs';

function invokeExpress(app, method, urlPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;
    req.headers = {
      'content-type': 'application/json',
      'x-user-role': 'ADMIN',
      'x-actor-id': '29',
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
    };

    const res = new http.ServerResponse(req);
    const chunks = [];
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null });
      } catch {
        resolve({ status: res.statusCode, data: raw });
      }
      return res;
    };

    if (body !== null) {
      const payload = JSON.stringify(body);
      req.headers['content-length'] = String(Buffer.byteLength(payload));
      req.push(payload);
    }
    req.push(null);

    app(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

async function runTests() {
  const { app, db } = createApp(':memory:');

  let passed = 0;
  let failed = 0;
  async function test(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log(`PASS: ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL: ${name} ->`, err);
      process.exitCode = 1;
    }
  }

  try {
    await test('1. Schema & 440+ seed records loaded across tables', async () => {
      const { status, data } = await invokeExpress(app, 'GET', '/api/health');
      assert.equal(status, 200);
      assert.equal(data.counts.users, 30);
      assert.equal(data.counts.vehicles, 36);
      assert.equal(data.counts.slots, 48);
      assert.equal(data.counts.reservations, 70);
      assert.ok(data.counts.entries >= 60);
    });

    await test('2. Negative Integrity: UNIQUE plate, CHECK time window, FK & Payment XOR constraints', () => {
      assert.throws(() => {
        db.prepare(`INSERT INTO vehicle (user_id, plate_number, vehicle_type, make_model, color) VALUES (1, 'DL01AB1001', 'CAR', 'Test', 'Red')`).run();
      }, /UNIQUE/);

      assert.throws(() => {
        db.prepare(`INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time) VALUES (1, 1, 4, '2026-12-08 12:00:00', '2026-12-08 10:00:00')`).run();
      }, /CHECK/);

      assert.throws(() => {
        db.prepare(`INSERT INTO vehicle (user_id, plate_number, vehicle_type, make_model, color) VALUES (9999, 'ZZ99ZZ9999', 'CAR', 'Ghost', 'Black')`).run();
      }, /FOREIGN KEY/);

      assert.throws(() => {
        db.prepare(`INSERT INTO payment (violation_id, exit_id, amount, payment_method, receipt_no) VALUES (1, 1, 100, 'UPI', 'BAD-XOR-1')`).run();
      }, /CHECK/);
    });

    await test('3. Negative Business Rule: Suspended user rejected by dynamic allocator', async () => {
      const { status, data } = await invokeExpress(app, 'POST', '/api/reservations/allocate', {
        userId: 7,
        vehicleId: 8,
        zoneId: 1,
        startTime: '2026-12-10 09:00:00',
        endTime: '2026-12-10 11:00:00',
      });
      assert.equal(status, 409);
      assert.match(data.message, /USER_SUSPENDED/);
    });

    await test('4. Trigger: Overlapping reservation on same slot is blocked', () => {
      assert.throws(() => {
        db.prepare(`
          INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
          VALUES (2, 2, 3, '2026-12-01 17:00:00', '2026-12-01 19:00:00', 'CONFIRMED')
        `).run();
      }, /OVERLAPPING_RESERVATION/);
    });

    await test('5. Positive Lifecycle: Dynamic allocation -> Gate Check-In -> SAVEPOINT Checkout', async () => {
      // User 4 (Ananya Iyer) owns vehicle 5? Let's check vehicle 5 owner dynamically from DB
      const evVeh = db.prepare(`SELECT vehicle_id, user_id FROM vehicle WHERE is_ev = 1 LIMIT 1`).get();
      const alloc = await invokeExpress(app, 'POST', '/api/reservations/allocate', {
        userId: evVeh.user_id,
        vehicleId: evVeh.vehicle_id,
        zoneId: 3,
        slotType: 'EV_CHARGING',
        startTime: '2026-12-11 09:00:00',
        endTime: '2026-12-11 11:00:00',
      });
      assert.equal(alloc.status, 201);
      const allocatedRes = alloc.data;

      const slotAfterAlloc = db.prepare('SELECT current_status FROM parking_slot WHERE slot_id = ?').get(allocatedRes.slot_id);
      assert.equal(slotAfterAlloc.current_status, 'RESERVED');

      const checkin = await invokeExpress(
        app,
        'POST',
        '/api/gate/checkin',
        { slotId: allocatedRes.slot_id, vehicleId: evVeh.vehicle_id, reservationId: allocatedRes.reservation_id, gateCode: 'G3-EV' },
        { 'x-user-role': 'SECURITY', 'x-actor-id': '25' }
      );
      assert.equal(checkin.status, 201);

      const slotAfterIn = db.prepare('SELECT current_status FROM parking_slot WHERE slot_id = ?').get(allocatedRes.slot_id);
      assert.equal(slotAfterIn.current_status, 'OCCUPIED');

      const checkout = await invokeExpress(
        app,
        'POST',
        '/api/gate/checkout',
        { entryId: checkin.data.entry_id, gateCode: 'G3-OUT', simulateSavepointFailure: true },
        { 'x-user-role': 'SECURITY', 'x-actor-id': '25' }
      );
      assert.equal(checkout.status, 200);
      assert.equal(checkout.data.savepoint_rolled_back, true);

      const slotAfterOut = db.prepare('SELECT current_status FROM parking_slot WHERE slot_id = ?').get(allocatedRes.slot_id);
      assert.equal(slotAfterOut.current_status, 'AVAILABLE');
    });

    await test('6. Concurrency: Two competing sessions on same slot -> 1 wins, 1 rejected (zero double allocation)', async () => {
      const { status, data } = await invokeExpress(app, 'POST', '/api/concurrency/simulate', {
        zoneId: 4,
        simulateLastSlotContention: true,
      });
      assert.equal(status, 200);
      const wins = data.results.filter((r) => r.outcome === 'ALLOCATED');
      const rejections = data.results.filter((r) => r.outcome === 'REJECTED_CONFLICT');
      assert.equal(wins.length, 1);
      assert.equal(rejections.length, 1);
    });

    await test('7. Security RBAC: STUDENT role blocked from Gate Check-In and SECURITY blocked from ETL', async () => {
      const r1 = await invokeExpress(
        app,
        'POST',
        '/api/gate/checkin',
        { slotId: 4, vehicleId: 2 },
        { 'x-user-role': 'STUDENT', 'x-actor-id': '2' }
      );
      assert.equal(r1.status, 403);
      assert.equal(r1.data.error, 'RBAC_FORBIDDEN');

      const r2 = await invokeExpress(app, 'POST', '/api/analytics/etl', {}, { 'x-user-role': 'SECURITY', 'x-actor-id': '25' });
      assert.equal(r2.status, 403);
    });

    await test('8. Security SQL Injection Prevention: Parameterized lookup neutralizes attack payloads', async () => {
      const benign = await invokeExpress(app, 'POST', '/api/security/sqli-test', { plateInput: 'DL01AB1002' });
      assert.equal(benign.status, 200);
      assert.equal(benign.data.matchedCount, 1);

      const sqli1 = await invokeExpress(app, 'POST', '/api/security/sqli-test', { plateInput: "' OR '1'='1" });
      assert.equal(sqli1.status, 200);
      assert.equal(sqli1.data.matchedCount, 0);
      assert.equal(sqli1.data.looksLikeInjection, true);

      const sqli2 = await invokeExpress(app, 'POST', '/api/security/sqli-test', { plateInput: "'; DROP TABLE violation; --" });
      assert.equal(sqli2.status, 200);
      assert.equal(sqli2.data.matchedCount, 0);
      const violCount = db.prepare('SELECT COUNT(*) AS c FROM violation').get().c;
      assert.ok(violCount >= 28);
    });

    await test('9. CO2 Complex SQL & CO4 Star Schema + NoSQL Endpoints return valid analytics', async () => {
      const an = await invokeExpress(app, 'GET', '/api/analytics/queries');
      assert.equal(an.status, 200);
      assert.equal(an.data.zoneUtilizationRanking.length, 6);
      assert.ok(an.data.peakHours.length > 0);
      assert.ok(an.data.repeatViolators.length >= 3);
      assert.ok(an.data.noShowUsers.length >= 5);
      assert.ok(an.data.warehouseRollup.length > 0);

      const nq = await invokeExpress(app, 'GET', '/api/nosql/events');
      assert.equal(nq.status, 200);
      assert.ok(nq.data.documents.length >= 6);
      assert.ok(nq.data.aggregationByZone.length >= 4);
    });

    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed.`);
  } finally {
    db.close();
  }
}

runTests();
