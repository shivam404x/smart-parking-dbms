/**
 * Project 6 — Section 9: NoSQL Document Store & Relational Comparison Demo
 * Demonstrates semi-structured visitor/vehicle event CRUD + aggregation pipelines
 * matching nosql/parking_events_mongo.js without requiring an external daemon.
 */
import { createParkingDb } from '../app/server/db.mjs';

function main() {
  const db = createParkingDb(':memory:');

  console.log('=== 1. Existing NoSQL Event Documents (Semi-Structured) ===');
  const initialDocs = db.prepare('SELECT doc_id, collection, zone_code, event_type, payload FROM nosql_gate_events').all();
  console.log(`Loaded ${initialDocs.length} documents across gate_telemetry_events & visitor_incident_docs.`);

  console.log('\n=== 2. Insert Polymorphic Visitor Vehicle Event Document ===');
  const newEvent = {
    event_id: 'EVT-9099',
    event_type: 'ANPR_SCAN',
    zone_code: 'Z-VIS',
    slot_code: 'V-03',
    gate_code: 'G2-VIS',
    visitor_context: {
      pass_ref: 22,
      host_department: 'CSE',
      escort_required: false,
    },
    anpr: {
      detected_plate: 'VIS22XY122',
      confidence: 0.79,
      camera_id: 'CAM-G2-01',
      rain_glare_detected: true,
    },
    tags: ['visitor', 'low_confidence', 'manual_review_needed'],
  };
  db.prepare(`
    INSERT INTO nosql_gate_events (doc_id, collection, zone_code, event_type, payload, created_at)
    VALUES (?, 'gate_telemetry_events', ?, ?, ?, datetime('now'))
  `).run(newEvent.event_id, newEvent.zone_code, newEvent.event_type, JSON.stringify(newEvent));
  console.log('Inserted:', newEvent.event_id);

  console.log('\n=== 3. Aggregation Pipeline: Zone Event Summary & Avg ANPR Confidence ===');
  const allDocs = db.prepare('SELECT zone_code, event_type, payload FROM nosql_gate_events').all()
    .map((r) => ({ ...r, payload: JSON.parse(r.payload) }));

  const zoneSummary = {};
  for (const d of allDocs) {
    if (!zoneSummary[d.zone_code]) {
      zoneSummary[d.zone_code] = { zone_code: d.zone_code, total_events: 0, alerts: 0, confs: [] };
    }
    zoneSummary[d.zone_code].total_events += 1;
    if (d.event_type === 'TAILGATE_ALERT') zoneSummary[d.zone_code].alerts += 1;
    if (typeof d.payload?.anpr?.confidence === 'number') {
      zoneSummary[d.zone_code].confs.push(d.payload.anpr.confidence);
    }
  }
  console.table(
    Object.values(zoneSummary).map((z) => ({
      zone_code: z.zone_code,
      total_events: z.total_events,
      alerts: z.alerts,
      avg_anpr_confidence: z.confs.length
        ? Number((z.confs.reduce((a, b) => a + b, 0) / z.confs.length).toFixed(2))
        : null,
    }))
  );

  console.log('\n=== 4. Low-Confidence ANPR Scans (< 0.85) ===');
  const lowConf = allDocs
    .filter((d) => typeof d.payload?.anpr?.confidence === 'number' && d.payload.anpr.confidence < 0.85)
    .map((d) => ({
      event_id: d.payload.event_id,
      zone_code: d.zone_code,
      plate: d.payload.anpr.detected_plate,
      confidence: d.payload.anpr.confidence,
    }));
  console.table(lowConf);

  db.close();
}

main();
