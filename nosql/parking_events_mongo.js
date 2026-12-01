// ============================================================================
// PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM (CO4 - NoSQL)
// File: nosql/parking_events_mongo.js
// Target: MongoDB 8.x (run via: mongosh < nosql/parking_events_mongo.js)
// Purpose: Semi-structured ANPR gate telemetry, sensor events, & visitor
//          incident documents with CRUD, indexing, and aggregation pipelines.
// ============================================================================

const dbName = 'smart_parking_nosql';
const parkingDb = db.getSiblingDB(dbName);

// Reset collections for repeatable demonstration
parkingDb.gate_telemetry_events.drop();
parkingDb.visitor_incident_docs.drop();

// 1. Create collection with JSON Schema validation for semi-structured telemetry
parkingDb.createCollection('gate_telemetry_events', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['event_id', 'event_type', 'zone_code', 'gate_code', 'timestamp'],
      properties: {
        event_id: { bsonType: 'string' },
        event_type: { enum: ['ANPR_SCAN', 'BARRIER_OPEN', 'SENSOR_HEARTBEAT', 'TAILGATE_ALERT'] },
        zone_code: { bsonType: 'string' },
        gate_code: { bsonType: 'string' },
        timestamp: { bsonType: 'date' }
      }
    }
  }
});

// 2. CREATE (insertMany) - Semi-structured polymorphic event payloads
parkingDb.gate_telemetry_events.insertMany([
  {
    event_id: 'EVT-9001',
    event_type: 'ANPR_SCAN',
    zone_code: 'Z-MAIN',
    slot_code: 'M-01',
    gate_code: 'G1-IN',
    timestamp: ISODate('2026-12-01T10:00:12Z'),
    anpr: {
      detected_plate: 'DL01AB1002',
      confidence: 0.98,
      camera_id: 'CAM-G1-01',
      lighting: 'DAYLIGHT',
      snapshot_url: '/evidence/g1/evt-9001.jpg'
    },
    tags: ['registered', 'reservation_matched']
  },
  {
    event_id: 'EVT-9002',
    event_type: 'ANPR_SCAN',
    zone_code: 'Z-MAIN',
    slot_code: 'M-02',
    gate_code: 'G1-IN',
    timestamp: ISODate('2026-12-01T11:14:40Z'),
    anpr: {
      detected_plate: 'MH12CD2003',
      confidence: 0.94,
      camera_id: 'CAM-G1-01',
      lighting: 'DAYLIGHT'
    },
    tags: ['registered']
  },
  {
    event_id: 'EVT-9003',
    event_type: 'TAILGATE_ALERT',
    zone_code: 'Z-EV',
    slot_code: 'EV-01',
    gate_code: 'G3-EV',
    timestamp: ISODate('2026-12-01T11:40:05Z'),
    sensor_payload: {
      ultrasonic_cm: 18,
      loop_coil_triggered: true,
      ev_charger_status: 'UNPLUGGED_OCCUPIED'
    },
    anpr: {
      detected_plate: 'DL03LM6007',
      confidence: 0.71,
      camera_id: 'CAM-EV-02',
      blur_flag: true
    },
    severity: 'HIGH',
    tags: ['ev_blocking', 'manual_review_needed']
  },
  {
    event_id: 'EVT-9004',
    event_type: 'BARRIER_OPEN',
    zone_code: 'Z-VIS',
    slot_code: 'V-01',
    gate_code: 'G2-VIS',
    timestamp: ISODate('2026-12-01T13:15:02Z'),
    visitor_pass_ref: 21,
    qr_verification: {
      scanner_id: 'KIOSK-G2',
      verified_in_ms: 140,
      host_notified: true
    },
    tags: ['visitor', 'qr_verified']
  },
  {
    event_id: 'EVT-9005',
    event_type: 'SENSOR_HEARTBEAT',
    zone_code: 'Z-ENG',
    gate_code: 'G1-IN',
    timestamp: ISODate('2026-12-01T13:30:00Z'),
    iot_metrics: {
      active_nodes: 8,
      battery_avg_pct: 91.5,
      occupied_detected: 2
    },
    tags: ['telemetry']
  },
  {
    event_id: 'EVT-9006',
    event_type: 'ANPR_SCAN',
    zone_code: 'Z-RES',
    slot_code: 'R-01',
    gate_code: 'G1-IN',
    timestamp: ISODate('2026-12-01T08:30:11Z'),
    anpr: {
      detected_plate: 'DL08DD1717',
      confidence: 0.99,
      camera_id: 'CAM-RES-01',
      is_ev_badge: true
    },
    tags: ['resident', 'ev']
  }
]);

// Flexible visitor incident documents (CO4 requirement: visitor/event records)
parkingDb.visitor_incident_docs.insertMany([
  {
    incident_code: 'VINC-2026-01',
    visitor_plate: 'VIS20XY120',
    zone_code: 'Z-VIS',
    reported_at: ISODate('2026-12-01T14:10:00Z'),
    category: 'PASS_EXTENSION_REQUEST',
    metadata: {
      requested_extra_hours: 2,
      host_approval_channel: 'SMS_OTP',
      approved_by: 'Officer S. Yadav'
    },
    attachments: [
      { type: 'ID_SCAN', mime: 'image/webp', size_kb: 184 }
    ],
    resolved: true
  },
  {
    incident_code: 'VINC-2026-02',
    visitor_plate: 'VIS11XY111',
    zone_code: 'Z-VIS',
    reported_at: ISODate('2026-12-01T14:45:00Z'),
    category: 'WRONG_BAY_PARKED',
    metadata: {
      assigned_slot: 'V-02',
      actual_slot: 'V-04',
      warning_issued: true
    },
    resolved: false
  }
]);

// 3. INDEXES
parkingDb.gate_telemetry_events.createIndex({ zone_code: 1, timestamp: -1 });
parkingDb.gate_telemetry_events.createIndex({ 'anpr.detected_plate': 1 }, { sparse: true });
parkingDb.gate_telemetry_events.createIndex({ tags: 1 });
parkingDb.visitor_incident_docs.createIndex({ resolved: 1, reported_at: -1 });

// 4. READ & UPDATE & DELETE (CRUD demonstration)
print('--- Low-confidence ANPR scans (< 0.85) ---');
printjson(
  parkingDb.gate_telemetry_events
    .find({ 'anpr.confidence': { $lt: 0.85 } }, { event_id: 1, zone_code: 1, anpr: 1, _id: 0 })
    .toArray()
);

// Update: Mark incident VINC-2026-02 as resolved with resolution note
parkingDb.visitor_incident_docs.updateOne(
  { incident_code: 'VINC-2026-02' },
  {
    $set: {
      resolved: true,
      resolution_note: 'Visitor relocated vehicle to assigned bay V-02',
      resolved_at: ISODate('2026-12-01T15:00:00Z')
    }
  }
);

// Delete: Prune low-value heartbeat logs older than retention cutoff (demo delete)
const deleteRes = parkingDb.gate_telemetry_events.deleteMany({
  event_type: 'SENSOR_HEARTBEAT',
  timestamp: { $lt: ISODate('2026-11-01T00:00:00Z') }
});
print('Pruned old heartbeats:', deleteRes.deletedCount);

// 5. AGGREGATION PIPELINES
print('--- Aggregation 1: Event counts & average ANPR confidence by Zone ---');
printjson(
  parkingDb.gate_telemetry_events.aggregate([
    {
      $group: {
        _id: '$zone_code',
        total_events: { $sum: 1 },
        alerts: {
          $sum: { $cond: [{ $eq: ['$event_type', 'TAILGATE_ALERT'] }, 1, 0] }
        },
        avg_anpr_confidence: { $avg: '$anpr.confidence' }
      }
    },
    { $sort: { total_events: -1 } }
  ]).toArray()
);

print('--- Aggregation 2: Tag frequency across real-time gate events ---');
printjson(
  parkingDb.gate_telemetry_events.aggregate([
    { $unwind: '$tags' },
    { $group: { _id: '$tags', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]).toArray()
);
