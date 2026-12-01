import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const docsDir = path.join(rootDir, 'docs');
fs.mkdirSync(docsDir, { recursive: true });

const htmlPath = path.join(docsDir, 'Shivam_2501010138_report.html');
const pdfPath = path.join(docsDir, 'Shivam_2501010138.pdf');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Shivam_2501010138 — Smart Parking DBMS Capstone Report</title>
<style>
  @page {
    size: A4;
    margin: 15mm 14mm 16mm 14mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: "Segoe UI", Inter, Roboto, Arial, sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 10pt;
    line-height: 1.48;
    margin: 0;
  }
  .cover {
    min-height: 252mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    border: 2px solid #1e293b;
    padding: 24px 28px;
    page-break-after: always;
    background: #ffffff;
  }
  .cover-top { border-bottom: 2px solid #4338ca; padding-bottom: 14px; }
  .badge {
    display: inline-block;
    background: #eef2ff;
    color: #3730a3;
    border: 1px solid #c7d2fe;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .cover h1 {
    font-size: 24pt;
    line-height: 1.2;
    margin: 14px 0 8px 0;
    color: #0f172a;
  }
  .cover-sub { font-size: 11.5pt; color: #334155; margin: 0; }
  .student-card {
    background: #f8fafc;
    border: 1.5px solid #cbd5e1;
    border-left: 5px solid #4338ca;
    border-radius: 8px;
    padding: 16px 20px;
    margin: 22px 0;
  }
  .student-card h2 {
    margin: 0 0 10px 0;
    font-size: 11pt;
    color: #3730a3;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border: none;
    padding: 0;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 18px;
    font-size: 10pt;
  }
  .meta-item strong { color: #0f172a; }
  .meta-item span { color: #334155; }
  .toc {
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 14px 18px;
    background: #ffffff;
  }
  .toc h3 { margin: 0 0 8px 0; font-size: 10.5pt; color: #0f172a; }
  .toc-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 16px;
    font-size: 9pt;
    color: #334155;
  }
  .cover-footer {
    border-top: 1px solid #cbd5e1;
    padding-top: 10px;
    font-size: 8.8pt;
    color: #475569;
    display: flex;
    justify-content: space-between;
  }

  h2 {
    font-size: 13.5pt;
    color: #1e1b4b;
    border-bottom: 2px solid #4338ca;
    padding-bottom: 4px;
    margin: 18px 0 10px 0;
    page-break-after: avoid;
  }
  h3 {
    font-size: 11pt;
    color: #312e81;
    margin: 12px 0 6px 0;
    page-break-after: avoid;
  }
  p, li { margin: 4px 0; color: #1e293b; }
  ul, ol { padding-left: 18px; margin: 4px 0 8px 0; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 8px 0 12px 0;
    font-size: 8.8pt;
    page-break-inside: avoid;
  }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 5px 7px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f1f5f9;
    color: #0f172a;
    font-weight: 700;
  }
  tr:nth-child(even) td { background: #fafafa; }
  code {
    font-family: Consolas, "Courier New", monospace;
    background: #f1f5f9;
    color: #3730a3;
    padding: 1px 4px;
    border-radius: 3px;
    font-size: 8.6pt;
  }
  pre {
    font-family: Consolas, "Courier New", monospace;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-left: 3px solid #4338ca;
    border-radius: 5px;
    padding: 8px 10px;
    font-size: 8.1pt;
    line-height: 1.38;
    white-space: pre-wrap;
    word-break: break-word;
    page-break-inside: avoid;
    margin: 6px 0 10px 0;
  }
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin: 10px 0;
    page-break-inside: avoid;
  }
  .kpi {
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 8px 10px;
    background: #f8fafc;
    text-align: center;
  }
  .kpi .num { font-size: 14pt; font-weight: 700; color: #3730a3; }
  .kpi .lbl { font-size: 8pt; color: #475569; text-transform: uppercase; }
  .callout {
    background: #eef2ff;
    border: 1px solid #c7d2fe;
    border-radius: 6px;
    padding: 8px 12px;
    font-size: 9.2pt;
    margin: 8px 0;
    page-break-inside: avoid;
  }
  .page-break { page-break-before: always; }
  .er-box {
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 10px;
    background: #ffffff;
    page-break-inside: avoid;
    margin: 8px 0 12px 0;
  }
</style>
</head>
<body>

<!-- ==================== COVER PAGE ==================== -->
<section class="cover">
  <div>
    <div class="cover-top">
      <span class="badge">DBMS Capstone Submission • ETCCMS304</span>
      <h1>Project 6: Smart Parking Management &amp; Allocation System</h1>
      <p class="cover-sub">
        Normalized Relational Database Design (BCNF), Dynamic Concurrency-Safe Slot Allocation,
        ACID Transactions, RBAC Security, MongoDB Telemetry &amp; Star Schema Analytics
      </p>
    </div>

    <div class="student-card">
      <h2>Student &amp; Submission Details</h2>
      <div class="meta-grid">
        <div class="meta-item"><strong>Student Name:</strong> <span>Shivam</span></div>
        <div class="meta-item"><strong>Registration No.:</strong> <span>2501010138</span></div>
        <div class="meta-item"><strong>Course:</strong> <span>Database Management Systems (ETCCMS304)</span></div>
        <div class="meta-item"><strong>Program / Semester:</strong> <span>B.Tech. CSE / Data Science / Cyber Security — Sem III</span></div>
        <div class="meta-item"><strong>Project Assigned:</strong> <span>Project 6 — Smart Parking Management</span></div>
        <div class="meta-item"><strong>Submission Date:</strong> <span>01 December 2026</span></div>
        <div class="meta-item" style="grid-column: span 2;">
          <strong>Live Production Deployment (Vercel):</strong>
          <span><code>https://smart-parking-dbms.vercel.app</code></span>
        </div>
      </div>
    </div>

    <div class="kpi-row">
      <div class="kpi"><div class="num">13</div><div class="lbl">BCNF Tables</div></div>
      <div class="kpi"><div class="num">441</div><div class="lbl">Seeded Records</div></div>
      <div class="kpi"><div class="num">3 / 2 / 2</div><div class="lbl">Triggers / Procs / Fns</div></div>
      <div class="kpi"><div class="num">9 / 9</div><div class="lbl">Tests Passing</div></div>
    </div>

    <div class="toc">
      <h3>Report Contents (Phases 1–7 &amp; Brief Sections 8–11)</h3>
      <div class="toc-grid">
        <div>1. Phase 1 — Requirement Analysis &amp; Business Rules</div>
        <div>6. Phase 6 — CO4 MongoDB NoSQL &amp; Star Schema ETL</div>
        <div>2. Phase 2 — Conceptual Design (ER / EER Model)</div>
        <div>7. Phase 7 — Verification &amp; Automated Test Results</div>
        <div>3. Phase 3 — Relational Schema, FDs &amp; BCNF Proof</div>
        <div>8. Section 8 — Advanced Concurrency &amp; ROLLBACK</div>
        <div>4. Phase 4 — Complex SQL, Views, Indexes &amp; CTEs</div>
        <div>9. Section 9 — NoSQL Comparison &amp; Cloud Setup</div>
        <div>5. Phase 5 — Transactions, Triggers, RBAC &amp; SQLi</div>
        <div>10. Sections 10–11 — Prerequisites &amp; Deliverables</div>
      </div>
    </div>
  </div>

  <div class="cover-footer">
    <span>Document ID: Shivam_2501010138.pdf</span>
    <span>Stack: PostgreSQL 15+ • Node 24 SQLite Parity • MongoDB 8 • Express • React (White Theme)</span>
  </div>
</section>

<!-- ==================== PHASE 1 ==================== -->
<h2>Phase 1 — Requirement Analysis &amp; Business Rules</h2>
<p>
  Universities, business parks, and residential complexes struggle with static slot assignment—leaving
  some zones overcrowded while peripheral slots sit idle—and manual gate tracking that allows
  double-booking, uncollected fees, and untracked violations. This system models the complete
  parking lifecycle across 13 normalized tables, enforced by ACID transactions, row-level locking,
  triggers, role-based access control (RBAC), a MongoDB telemetry store, and a Star Schema warehouse.
</p>

<h3>1.1 Stakeholders &amp; Functional Modules</h3>
<ul>
  <li><strong>Students / Employees / Residents:</strong> Register vehicles, reserve slots, pay parking fees &amp; fines.</li>
  <li><strong>Visitors:</strong> Receive host-sponsored temporary passes at designated visitor zones (<code>Z-VIS</code>).</li>
  <li><strong>Security Officers:</strong> Record gate check-in/check-out, issue visitor passes, cite violations.</li>
  <li><strong>Parking Administrators:</strong> Manage zones/slots, account suspensions, warehouse ETL, and audit trails.</li>
  <li><strong>Management:</strong> Analyze zone utilization rankings, peak hours, repeat offenders, and revenue.</li>
</ul>

<h3>1.2 Core Business Rules</h3>
<ol>
  <li><strong>Unique Identity:</strong> Unique <code>email</code> and <code>phone</code> per user; unique <code>plate_number</code> per vehicle; unique <code>(zone_id, slot_code)</code> per zone.</li>
  <li><strong>Non-Overlapping Reservations:</strong> No two <code>CONFIRMED</code> or <code>CHECKED_IN</code> reservations may overlap on the same <code>slot_id</code>.</li>
  <li><strong>Concurrency-Safe Dynamic Allocation:</strong> Concurrent requests for a zone's remaining available slot must serialize using locking (<code>FOR UPDATE SKIP LOCKED</code> / <code>BEGIN IMMEDIATE</code>) with zero double allocation.</li>
  <li><strong>Eligibility Guard:</strong> Users with <code>account_status &lt;&gt; 'ACTIVE'</code> (e.g., <code>SUSPENDED</code>) are rejected.</li>
  <li><strong>Fee &amp; EV Incentive Policy:</strong> First 15 minutes are free; thereafter billed per commenced hour at <code>hourly_rate</code>, with a 20% EV discount when <code>is_ev = TRUE</code>.</li>
  <li><strong>Payment XOR Constraint:</strong> A <code>payment</code> row must reference <em>either</em> an <code>exit_id</code> <em>or</em> a <code>violation_id</code>, never both or neither.</li>
  <li><strong>Automated State Sync &amp; Audit:</strong> Gate entry marks the slot <code>OCCUPIED</code> and logs <code>audit_log</code>; gate exit releases it to <code>AVAILABLE</code> and completes any linked reservation.</li>
</ol>

<div class="page-break"></div>

<!-- ==================== PHASE 2 ==================== -->
<h2>Phase 2 — Conceptual Design (ER / EER Model)</h2>
<p>
  The conceptual schema captures 13 core entity sets with strict cardinality, total/partial participation,
  and EER role/actor specialization.
</p>

<div class="er-box">
  <svg viewBox="0 0 820 340" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family: Segoe UI, Arial, sans-serif;">
    <defs>
      <marker id="arrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
        <polygon points="0 0, 8 3, 0 6" fill="#4338ca" />
      </marker>
    </defs>
    <!-- Entities -->
    <g fill="#f8fafc" stroke="#334155" stroke-width="1.4">
      <rect x="20" y="20" width="120" height="44" rx="6" />
      <rect x="200" y="20" width="120" height="44" rx="6" />
      <rect x="390" y="20" width="130" height="44" rx="6" />
      <rect x="590" y="20" width="140" height="44" rx="6" />

      <rect x="20" y="125" width="120" height="44" rx="6" />
      <rect x="205" y="125" width="130" height="44" rx="6" />
      <rect x="395" y="125" width="130" height="44" rx="6" />
      <rect x="590" y="125" width="140" height="44" rx="6" />

      <rect x="20" y="235" width="130" height="44" rx="6" />
      <rect x="205" y="235" width="130" height="44" rx="6" />
      <rect x="395" y="235" width="130" height="44" rx="6" />
      <rect x="590" y="235" width="140" height="44" rx="6" />
    </g>
    <!-- Labels -->
    <g font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">
      <text x="80" y="46">USERS</text>
      <text x="260" y="46">VEHICLE</text>
      <text x="455" y="46">RESERVATION</text>
      <text x="660" y="46">PARKING_ZONE</text>

      <text x="80" y="151">VISITOR</text>
      <text x="270" y="151">VISITOR_PASS</text>
      <text x="460" y="151">ENTRY_LOG</text>
      <text x="660" y="151">PARKING_SLOT</text>

      <text x="85" y="261">VIOLATION_TYPE</text>
      <text x="270" y="261">VIOLATION</text>
      <text x="460" y="261">EXIT_LOG</text>
      <text x="660" y="261">PAYMENT</text>
    </g>
    <!-- Connectors (routed cleanly without crossing boxes) -->
    <g stroke="#4338ca" stroke-width="1.3" fill="none" marker-end="url(#arrow)">
      <line x1="140" y1="42" x2="198" y2="42" />
      <line x1="320" y1="42" x2="388" y2="42" />
      <line x1="660" y1="64" x2="660" y2="123" />
      <line x1="520" y1="48" x2="588" y2="138" />
      <line x1="80" y1="64" x2="80" y2="123" />
      <line x1="140" y1="147" x2="203" y2="147" />
      <line x1="335" y1="147" x2="393" y2="147" />
      <line x1="590" y1="147" x2="527" y2="147" />
      <line x1="460" y1="169" x2="460" y2="233" />
      <path d="M 260 64 L 260 94 L 175 94 L 175 244 L 203 244" />
      <line x1="150" y1="262" x2="203" y2="262" />
      <path d="M 270 279 L 270 300 L 660 300 L 660 281" />
      <line x1="525" y1="257" x2="588" y2="257" />
    </g>
    <!-- Cardinality notes -->
    <g font-size="8.5" fill="#475569">
      <text x="169" y="37">1 : N</text>
      <text x="354" y="37">1 : N</text>
      <text x="674" y="98">1 : N</text>
      <text x="92" y="98">1 : N (hosts)</text>
      <text x="171" y="142">1 : N</text>
      <text x="364" y="142">1 : 0..1</text>
      <text x="556" y="142">1 : N</text>
      <text x="472" y="206">1 : 0..1</text>
      <text x="176" y="257">1 : N</text>
      <text x="556" y="252">1 : 0..1</text>
      <text x="465" y="295">1 : 0..1 (settles fine)</text>
    </g>
    <text x="410" y="324" font-size="9.2" fill="#334155" text-anchor="middle">
      Plus AUDIT_LOG populated automatically by trg_entry_sync_slot_and_audit, trg_exit_release_slot_and_audit &amp; sp_allocate_dynamic_slot
    </text>
  </svg>
</div>

<ul>
  <li><strong>EER Specialization:</strong> <code>USERS</code> specializes disjointly via <code>user_role</code> into <code>STUDENT</code>, <code>EMPLOYEE</code>, <code>RESIDENT</code>, <code>SECURITY</code>, and <code>ADMIN</code>.</li>
  <li><strong>Actor Generalization:</strong> <code>ENTRY_LOG</code> and <code>VIOLATION</code> uniformly support both registered vehicles (<code>vehicle_id</code>) and temporary visitors (<code>pass_id</code>) via <code>CHECK (vehicle_id IS NOT NULL OR pass_id IS NOT NULL)</code>.</li>
</ul>

<!-- ==================== PHASE 3 ==================== -->
<h2>Phase 3 — Relational Schema, FDs &amp; Normalization (1NF &rarr; BCNF)</h2>

<table>
  <thead>
    <tr><th>#</th><th>Table Name</th><th>Primary &amp; Candidate Keys</th><th>Key Foreign Keys &amp; Constraints</th></tr>
  </thead>
  <tbody>
    <tr><td>1</td><td><code>users</code></td><td>PK: <code>user_id</code>; CK: <code>email</code>, <code>phone</code></td><td><code>CHECK(user_role)</code>, <code>CHECK(account_status)</code></td></tr>
    <tr><td>2</td><td><code>vehicle</code></td><td>PK: <code>vehicle_id</code>; CK: <code>plate_number</code></td><td>FK <code>user_id &rarr; users</code> (CASCADE)</td></tr>
    <tr><td>3</td><td><code>parking_zone</code></td><td>PK: <code>zone_id</code>; CK: <code>zone_code</code></td><td><code>CHECK(total_capacity &gt; 0)</code>, <code>CHECK(hourly_rate &gt;= 0)</code></td></tr>
    <tr><td>4</td><td><code>parking_slot</code></td><td>PK: <code>slot_id</code>; CK: <code>(zone_id, slot_code)</code></td><td>FK <code>zone_id &rarr; parking_zone</code>; <code>CHECK(current_status)</code></td></tr>
    <tr><td>5</td><td><code>reservation</code></td><td>PK: <code>reservation_id</code></td><td>FK <code>user_id, vehicle_id, slot_id</code>; <code>CHECK(end_time &gt; start_time)</code></td></tr>
    <tr><td>6</td><td><code>visitor</code></td><td>PK: <code>visitor_id</code>; CK: <code>id_proof_number</code></td><td>FK <code>host_user_id &rarr; users</code></td></tr>
    <tr><td>7</td><td><code>visitor_pass</code></td><td>PK: <code>pass_id</code></td><td>FK <code>visitor_id, slot_id, issued_by</code>; <code>CHECK(valid_until &gt; valid_from)</code></td></tr>
    <tr><td>8</td><td><code>entry_log</code></td><td>PK: <code>entry_id</code></td><td>FK <code>slot_id, vehicle_id, reservation_id, pass_id, recorded_by</code></td></tr>
    <tr><td>9</td><td><code>exit_log</code></td><td>PK: <code>exit_id</code>; CK: <code>entry_id</code> (UNIQUE)</td><td>FK <code>entry_id &rarr; entry_log</code>; <code>CHECK(duration_minutes &gt;= 0)</code></td></tr>
    <tr><td>10</td><td><code>violation_type</code></td><td>PK: <code>violation_type_id</code>; CK: <code>code</code></td><td><code>CHECK(base_penalty &gt; 0)</code> (3NF penalty catalog)</td></tr>
    <tr><td>11</td><td><code>violation</code></td><td>PK: <code>violation_id</code></td><td>FK <code>vehicle_id, pass_id, slot_id, violation_type_id, reported_by</code></td></tr>
    <tr><td>12</td><td><code>payment</code></td><td>PK: <code>payment_id</code>; CK: <code>receipt_no</code></td><td>FK <code>violation_id, exit_id, payer_user_id</code>; XOR CHECK</td></tr>
    <tr><td>13</td><td><code>audit_log</code></td><td>PK: <code>audit_id</code></td><td><code>CHECK(action_type IN ('INSERT','UPDATE','DELETE'))</code></td></tr>
  </tbody>
</table>

<h3>3.1 Functional Dependencies &amp; BCNF Proof</h3>
<ul>
  <li><strong>1NF &amp; 2NF:</strong> Every attribute is atomic; single-attribute surrogate primary keys eliminate partial dependencies on composite keys.</li>
  <li><strong>3NF Elimination of Transitive Dependencies:</strong>
    <ul>
      <li><code>slot_id &rarr; zone_id &rarr; {zone_name, hourly_rate}</code>: <code>zone_id</code> is intentionally omitted from <code>reservation</code> because it is transitively determined by <code>slot_id</code>.</li>
      <li><code>violation_type_id &rarr; {code, description, base_penalty}</code>: Separated into <code>violation_type</code> so penalty updates cause zero update anomalies in <code>violation</code>.</li>
      <li><code>entry_id &rarr; {exit_time, duration_minutes, computed_fee}</code>: Separated into <code>exit_log</code> so active parked entries carry no nullable exit fields.</li>
    </ul>
  </li>
  <li><strong>BCNF Verification:</strong> For every non-trivial FD <code>X &rarr; Y</code> across all 13 tables, <code>X</code> is a superkey (<code>{user_id}</code>, <code>{email}</code>, <code>{plate_number}</code>, <code>{zone_id, slot_code}</code>, <code>{entry_id}</code>, <code>{receipt_no}</code>). All 13 relations are in <strong>BCNF</strong>.</li>
</ul>

<div class="page-break"></div>

<!-- ==================== PHASE 4 ==================== -->
<h2>Phase 4 — Complex SQL, Views, Indexes &amp; Window/CTE Queries (CO2)</h2>
<p>
  Implemented across <code>sql/03_views_indexes_plpgsql.sql</code> and <code>sql/04_complex_queries.sql</code>
  with <strong>441 seeded records</strong> (<code>sql/02_seed_data.sql</code>):
</p>
<ul>
  <li><strong>Views:</strong> <code>v_current_slot_availability</code>, <code>v_active_parked_vehicles</code>, <code>v_unpaid_violations</code>.</li>
  <li><strong>Indexes:</strong> <code>idx_parking_slot_zone_status</code>, <code>idx_reservation_slot_window</code> (partial index on active bookings), <code>idx_entry_log_entry_time</code>, <code>idx_violation_vehicle_status</code>.</li>
  <li><strong>Set Operations &amp; Joins:</strong> <code>EXCEPT</code> for reserved-but-never-entered (<code>NO_SHOW</code>) users; <code>INTERSECT</code> for users with both reservations and violations; <code>SELF JOIN</code> for co-department EV owners.</li>
</ul>

<pre>-- Zone Utilization Ranking with CTE + Window Functions (RANK &amp; DENSE_RANK)
WITH zone_sessions AS (
  SELECT pz.zone_code, pz.zone_name, pz.total_capacity,
         COUNT(el.entry_id) AS total_entries,
         ROUND(COUNT(el.entry_id)::NUMERIC / pz.total_capacity, 2) AS entries_per_slot
  FROM parking_zone pz
  LEFT JOIN parking_slot ps ON ps.zone_id = pz.zone_id
  LEFT JOIN entry_log el    ON el.slot_id = ps.slot_id
  GROUP BY pz.zone_id, pz.zone_code, pz.zone_name, pz.total_capacity
)
SELECT zone_code, total_capacity, total_entries, entries_per_slot,
       RANK() OVER (ORDER BY entries_per_slot DESC) AS utilization_rank,
       DENSE_RANK() OVER (ORDER BY entries_per_slot DESC) AS utilization_dense_rank
FROM zone_sessions;</pre>

<p><strong>Live Query Results Verified in Production:</strong></p>
<table>
  <thead>
    <tr><th>Metric / Query</th><th>Observed Live Output on 441-Record Dataset</th></tr>
  </thead>
  <tbody>
    <tr><td>Top Utilized Zones (<code>RANK()</code>)</td><td><code>Z-EV</code> &amp; <code>Z-TWO</code> tied at Rank #1 (<code>1.75</code> entries/slot, 14 entries each)</td></tr>
    <tr><td>Peak Parking Hour (CTE + Window)</td><td><code>10:00 - 11:00</code> Rank #1 (12 entries, <code>20.0%</code> share)</td></tr>
    <tr><td>Repeat Violators (Correlated Subquery)</td><td>Siddharth Rao (5 citations, ₹1,650 unpaid), Rohan Verma (5 citations, ₹1,400 unpaid), Vikram Joshi (3 citations)</td></tr>
    <tr><td>Reserved But Did Not Enter (<code>NO_SHOW</code>)</td><td>8 users identified (led by Devansh Saxena &amp; Siddharth Rao with 2 no-shows each)</td></tr>
  </tbody>
</table>

<!-- ==================== PHASE 5 & SECTION 8 ==================== -->
<h2>Phase 5 &amp; Section 8 — Mandatory Advanced DBMS Challenge (Transactions, Concurrency, Triggers &amp; Security)</h2>

<h3>8.1 Dynamic Allocation &amp; Two-Session Concurrency Control</h3>
<p>
  <code>sp_allocate_dynamic_slot</code> (PostgreSQL) uses <code>SELECT ... FOR UPDATE OF ps SKIP LOCKED</code>
  inside a transaction, while the Node/SQLite parity layer uses <code>BEGIN IMMEDIATE</code> write-locking
  plus <code>trg_reservation_prevent_overlap</code>.
</p>
<table>
  <thead>
    <tr><th>Time</th><th>Session A (User 1)</th><th>Session B (User 19)</th><th>Lock / Isolation Behavior</th></tr>
  </thead>
  <tbody>
    <tr><td>t1</td><td><code>BEGIN;</code></td><td><code>BEGIN;</code></td><td>Both initiate transactions under <code>READ COMMITTED</code></td></tr>
    <tr><td>t2</td><td>Locks last free slot <code>T-02</code> (<code>slot_id=42</code>)</td><td>Requests same slot <code>T-02</code></td><td>Session A acquires exclusive lock; Session B blocks/waits</td></tr>
    <tr><td>t3</td><td>Inserts reservation #72, sets <code>T-02='RESERVED'</code></td><td>Blocked until Session A finishes</td><td>Dirty read &amp; lost update prevented</td></tr>
    <tr><td>t4</td><td><code>COMMIT;</code></td><td>Re-evaluates <code>current_status='AVAILABLE'</code></td><td><code>T-02</code> is now <code>RESERVED</code> &rarr; Session B sees 0 free slots</td></tr>
    <tr><td>t5</td><td><strong>Success: Allocated T-02</strong></td><td><strong>Rejected &amp; ROLLED BACK</strong></td><td><strong>Zero double allocation</strong></td></tr>
  </tbody>
</table>

<h3>8.2 Failure Case, Full ROLLBACK &amp; SAVEPOINT Demonstration</h3>
<pre>-- Observed Output from: node scripts/demo_advanced_dbms.mjs
DEMO 2 (Two-Session Race on Zone 6 last slot T-02):
  Session-A -&gt; COMMITTED (reservation_id: 72, slot_code: 'T-02')
  Session-B -&gt; ROLLED_BACK_CONFLICT ('NO_AVAILABLE_SLOTS: No free TWO_WHEELER slot in zone_id=6')

DEMO 3 (Failure Case &amp; Full ROLLBACK):
  Counts BEFORE failed transaction: { res_cnt: 72, pay_cnt: 63 }
  Caught error mid-transaction -&gt; Executed ROLLBACK: CHECK constraint failed: amount &gt; 0
  Counts AFTER ROLLBACK (unchanged): { res_cnt: 72, pay_cnt: 63 }

DEMO 4 (SAVEPOINT Partial Rollback on Checkout):
  { exit_id: 53, duration_minutes: 60, computed_fee: 30, savepoint_rolled_back: true }

DEMO 5 (EXPLAIN QUERY PLAN):
  SEARCH ps USING INDEX idx_parking_slot_zone_status (zone_id=? AND current_status=?)</pre>

<h3>8.3 RBAC &amp; SQL Injection Prevention (CO3)</h3>
<ul>
  <li><strong>RBAC (<code>06_security_rbac.sql</code> &amp; Express Middleware):</strong> <code>STUDENT</code> role attempting <code>POST /api/gate/checkin</code> or <code>SECURITY</code> attempting <code>POST /api/analytics/etl</code> receives <code>403 RBAC_FORBIDDEN</code>.</li>
  <li><strong>SQL Injection Prevention:</strong> All lookups use prepared/bound parameters (<code>PREPARE/EXECUTE</code> in PostgreSQL; <code>?</code> bindings in <code>node:sqlite</code>). Payloads <code>' OR '1'='1</code> and <code>'; DROP TABLE violation; --</code> return 0 rows safely without altering data.</li>
</ul>

<div class="page-break"></div>

<!-- ==================== PHASE 6 & SECTION 9 ==================== -->
<h2>Phase 6 &amp; Section 9 — CO4 Extension: MongoDB NoSQL, Cloud &amp; Star Schema DW</h2>

<h3>9.1 Relational OLTP vs. NoSQL Document Store Comparison</h3>
<table>
  <thead>
    <tr><th>Dimension</th><th>Relational OLTP (PostgreSQL / SQLite)</th><th>NoSQL Document Store (MongoDB 8)</th></tr>
  </thead>
  <tbody>
    <tr><td>Use Case</td><td>Slot bookings, concurrency locking, violations, payments</td><td>ANPR camera scans, IoT sensor heartbeats, visitor incident docs</td></tr>
    <tr><td>Schema</td><td>Strict 13-table BCNF schema with PK/FK/CHECK</td><td>Flexible JSON/BSON documents with <code>$jsonSchema</code> validation</td></tr>
    <tr><td>Concurrency</td><td>Multi-table ACID, <code>FOR UPDATE SKIP LOCKED</code>, <code>SAVEPOINT</code></td><td>High-throughput append writes &amp; single-doc atomicity</td></tr>
    <tr><td>Analytics</td><td>Window functions, CTEs, Star Schema ETL (<code>ROLLUP</code>)</td><td>Nested queries (<code>anpr.confidence &lt; 0.85</code>), <code>$unwind</code> tag aggregations</td></tr>
  </tbody>
</table>

<h3>9.2 Star Schema Warehouse (<code>07_star_schema_etl.sql</code>) &amp; Cloud Deployment</h3>
<ul>
  <li><strong>Star Schema:</strong> Dimensions <code>dim_zone</code>, <code>dim_time</code>, <code>dim_vehicle_category</code>, <code>dim_user_role</code> feeding <code>fact_parking_session</code> and <code>fact_violation</code>.</li>
  <li><strong>Container &amp; Cloud Support:</strong> <code>docker-compose.yml</code> (PostgreSQL 16 + MongoDB 8), <code>.env.example</code> (Neon/Supabase &amp; MongoDB Atlas), plus live Vercel production deployment at <code>https://smart-parking-dbms.vercel.app</code>.</li>
</ul>

<!-- ==================== PHASE 7 & SECTIONS 10-11 ==================== -->
<h2>Phase 7, Section 10 &amp; Section 11 — Prerequisites, Deliverables &amp; Test Results</h2>

<h3>10.1 Automated Test Suite Verification (<code>tests/run_tests.mjs</code> — 9/9 Passing)</h3>
<table>
  <thead>
    <tr><th>#</th><th>Test Case</th><th>Category</th><th>Result</th></tr>
  </thead>
  <tbody>
    <tr><td>1</td><td>Schema &amp; 441-record seed load across 13 tables</td><td>Positive / Setup</td><td><strong>PASS</strong></td></tr>
    <tr><td>2</td><td>UNIQUE plate, CHECK window, FK &amp; Payment XOR rejection</td><td>Negative / Integrity</td><td><strong>PASS</strong></td></tr>
    <tr><td>3</td><td>Suspended user (<code>Siddharth Rao</code>) blocked by dynamic allocator</td><td>Negative / Rule</td><td><strong>PASS</strong></td></tr>
    <tr><td>4</td><td>Overlapping reservation rejected by <code>trg_reservation_prevent_overlap</code></td><td>Trigger Integrity</td><td><strong>PASS</strong></td></tr>
    <tr><td>5</td><td>Dynamic allocation &rarr; Check-in trigger &rarr; <code>SAVEPOINT</code> checkout</td><td>Transaction / ACID</td><td><strong>PASS</strong></td></tr>
    <tr><td>6</td><td>Two competing sessions on same slot (1 wins, 1 rejected)</td><td>Concurrency</td><td><strong>PASS</strong></td></tr>
    <tr><td>7</td><td><code>STUDENT</code> blocked from Gate Check-In; <code>SECURITY</code> blocked from ETL</td><td>Security / RBAC</td><td><strong>PASS</strong></td></tr>
    <tr><td>8</td><td><code>' OR '1'='1</code> and <code>DROP TABLE</code> payloads neutralized</td><td>Security / SQLi</td><td><strong>PASS</strong></td></tr>
    <tr><td>9</td><td>CO2 SQL rankings, Star Schema rollup &amp; NoSQL aggregations</td><td>Analytics / CO4</td><td><strong>PASS</strong></td></tr>
  </tbody>
</table>

<h3>11.1 Deliverables Inventory</h3>
<table>
  <thead>
    <tr><th>Deliverable</th><th>Repository Artifact</th></tr>
  </thead>
  <tbody>
    <tr><td>PostgreSQL DDL, 441-row Seed, Views, Triggers, Procedures</td><td><code>sql/01_schema.sql</code>, <code>sql/02_seed_data.sql</code>, <code>sql/03_views_indexes_plpgsql.sql</code></td></tr>
    <tr><td>Complex SQL, Transactions/Concurrency, RBAC &amp; Star Schema</td><td><code>sql/04_complex_queries.sql</code>, <code>05_transactions_concurrency.sql</code>, <code>06_security_rbac.sql</code>, <code>07_star_schema_etl.sql</code></td></tr>
    <tr><td>CO4 MongoDB Script &amp; Cloud Configs</td><td><code>nosql/parking_events_mongo.js</code>, <code>docker-compose.yml</code>, <code>.env.example</code></td></tr>
    <tr><td>Production Web App (White Theme) &amp; Live Deployment</td><td><code>api/index.js</code>, <code>app/server/</code>, <code>app/client/</code> &rarr; <code>https://smart-parking-dbms.vercel.app</code></td></tr>
    <tr><td>CLI Concurrency/NoSQL Demos, Tests &amp; Final PDF</td><td><code>scripts/demo_*.mjs</code>, <code>tests/run_tests.mjs</code>, <code>docs/Shivam_2501010138.pdf</code></td></tr>
  </tbody>
</table>

</body>
</html>
`;

fs.writeFileSync(htmlPath, html, 'utf8');

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browserBin = fs.existsSync(edgePath) ? edgePath : chromePath;

const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
execFileSync(
  browserBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    `--print-to-pdf=${pdfPath}`,
    fileUrl,
  ],
  { stdio: 'inherit' }
);

const stats = fs.statSync(pdfPath);
console.log(`Generated PDF: ${pdfPath} (${stats.size} bytes)`);
