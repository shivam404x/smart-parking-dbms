# Project 6: Smart Parking Management & Allocation System
**Course:** Database Management Systems (ETCCMS304) — B.Tech. CSE / Cyber Security / Data Science (Semester III)

---

## Phase 1 — Requirement Analysis & Business Rules

### 1.1 Problem Statement
Universities, business parks, and residential complexes face simultaneous parking shortages in high-demand zones alongside underutilized slots in peripheral zones. Static slot assignment causes wasted capacity, manual gate logs fail to prevent double-booking, and violation/payment tracking becomes fragmented. This system centralizes authorized users, vehicles, zones, slots, reservations, dynamic slot allocation, entry/exit logs, visitor passes, violations, payments, and audit trails—augmented by a MongoDB telemetry store and a Star Schema analytics warehouse.

### 1.2 Stakeholders
- **Students / Employees / Residents:** Register vehicles, reserve slots, pay parking fees/fines.
- **Visitors:** Obtain temporary host-sponsored parking passes at visitor zones.
- **Security Officers:** Record gate entry/exit, issue visitor passes, and cite violations.
- **Parking Administrators:** Configure zones/slots, manage account status, run warehouse ETL, and review audit logs.
- **Facility Management:** Analyze utilization, peak demand hours, revenue, and repeat violators.

### 1.3 Core Business Rules
1. **Unique Identity & Assets:** Every user has a unique `email` and `phone`; every registered vehicle has a unique `plate_number`; every `(zone_id, slot_code)` pair is unique.
2. **No Overlapping Reservations:** A single `slot_id` cannot hold two `CONFIRMED` or `CHECKED_IN` reservations whose `[start_time, end_time]` intervals overlap.
3. **Concurrency-Safe Dynamic Allocation:** Competing concurrent requests for a zone's last available slot must serialize via row-level locking (`FOR UPDATE SKIP LOCKED` in PostgreSQL / `BEGIN IMMEDIATE` in SQLite) so a slot is never assigned twice.
4. **Eligibility Check:** Users with `account_status <> 'ACTIVE'` (e.g., `SUSPENDED`) cannot book slots.
5. **Fee & EV Incentive Policy:** Parking duration $\le 15$ minutes is free; otherwise billed per commenced hour at `parking_zone.hourly_rate`, with a 20% discount for registered EVs (`is_ev = TRUE`).
6. **Payment XOR Rule:** Each `payment` record must settle **either** one `exit_id` **or** one `violation_id` (never both, never neither).
7. **Automated State Synchronization & Audit:** Gate check-in automatically sets `parking_slot.current_status = 'OCCUPIED'` and writes to `audit_log`; gate check-out releases the slot to `'AVAILABLE'` and completes any linked reservation.

---

## Phase 2 — Conceptual Design (ER / EER Model)

### 2.1 Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ VEHICLE : owns
    USERS ||--o{ RESERVATION : books
    USERS ||--o{ VISITOR : hosts
    PARKING_ZONE ||--|{ PARKING_SLOT : contains
    PARKING_SLOT ||--o{ RESERVATION : assigned_to
    VEHICLE ||--o{ RESERVATION : reserved_for
    VISITOR ||--o{ VISITOR_PASS : receives
    PARKING_SLOT ||--o{ VISITOR_PASS : allocates
    PARKING_SLOT ||--o{ ENTRY_LOG : occupied_at
    VEHICLE ||--o{ ENTRY_LOG : enters_via
    RESERVATION ||--o| ENTRY_LOG : fulfills
    VISITOR_PASS ||--o| ENTRY_LOG : grants
    ENTRY_LOG ||--o| EXIT_LOG : closes
    VIOLATION_TYPE ||--o{ VIOLATION : categorizes
    VEHICLE ||--o{ VIOLATION : cited_in
    VISITOR_PASS ||--o{ VIOLATION : cited_in
    VIOLATION ||--o| PAYMENT : settled_by
    EXIT_LOG ||--o| PAYMENT : settled_by
```

### 2.2 Cardinality & Participation Summary
- `USERS` (1, partial) — `VEHICLE` (N, total): Each vehicle belongs to exactly one user; a user may own 0 or more vehicles.
- `PARKING_ZONE` (1, total) — `PARKING_SLOT` (N, total): Every zone contains 1+ slots; every slot belongs to exactly one zone (`ON DELETE CASCADE`).
- `ENTRY_LOG` (1, partial) — `EXIT_LOG` (1, total): Currently parked vehicles have an `entry_log` without an `exit_log` yet (0..1 participation); every `exit_log` references exactly one `entry_log`.
- **EER Generalization/Specialization:**
  - `USERS` specializes cleanly via `user_role` into `STUDENT`, `EMPLOYEE`, `RESIDENT`, `SECURITY`, and `ADMIN` (disjoint, total).
  - Gate Entry Actors generalize **Registered Vehicles** (`vehicle_id`) and **Temporary Visitors** (`pass_id`) under `ENTRY_LOG` and `VIOLATION` with mutually inclusive actor checks (`vehicle_id IS NOT NULL OR pass_id IS NOT NULL`).

---

## Phase 3 — Relational Design, FDs & Normalization (1NF $\rightarrow$ 3NF / BCNF)

### 3.1 Relational Tables (13 Operational Tables)
1. `users(user_id PK, full_name, email UQ, phone UQ, user_role, department_or_unit, account_status, created_at)`
2. `vehicle(vehicle_id PK, user_id FK, plate_number UQ, vehicle_type, make_model, color, is_ev, created_at)`
3. `parking_zone(zone_id PK, zone_code UQ, zone_name, location_desc, total_capacity, hourly_rate, allows_visitors, is_active)`
4. `parking_slot(slot_id PK, zone_id FK, slot_code, slot_type, floor_level, current_status, is_covered)` — Candidate Keys: `{slot_id}`, `{zone_id, slot_code}`
5. `reservation(reservation_id PK, user_id FK, vehicle_id FK, slot_id FK, start_time, end_time, status, created_at)`
6. `visitor(visitor_id PK, full_name, phone, id_proof_type, id_proof_number UQ, host_user_id FK)`
7. `visitor_pass(pass_id PK, visitor_id FK, slot_id FK, vehicle_plate, valid_from, valid_until, pass_status, issued_by FK)`
8. `entry_log(entry_id PK, slot_id FK, vehicle_id FK, reservation_id FK, pass_id FK, gate_code, entry_time, recorded_by FK)`
9. `exit_log(exit_id PK, entry_id UQ FK, gate_code, exit_time, duration_minutes, computed_fee, recorded_by FK)`
10. `violation_type(violation_type_id PK, code UQ, description, base_penalty)`
11. `violation(violation_id PK, vehicle_id FK, pass_id FK, slot_id FK, violation_type_id FK, reported_by FK, violation_time, notes, status)`
12. `payment(payment_id PK, violation_id FK, exit_id FK, payer_user_id FK, amount, payment_method, payment_status, paid_at, receipt_no UQ)`
13. `audit_log(audit_id PK, table_name, record_pk, action_type, changed_by, old_summary, new_summary, changed_at)`

### 3.2 Functional Dependencies & Normalization Proof
- **1NF:** All attributes are atomic (no multi-valued phone numbers or comma-separated vehicle lists).
- **2NF:** Every table uses a single-attribute surrogate primary key (`*_id`), eliminating partial dependencies on composite keys; composite uniqueness (e.g., `{zone_id, slot_code}`) is enforced via `UNIQUE` constraints.
- **3NF & Transitive Dependency Elimination:**
  - **Example 1 (`RESERVATION` & `PARKING_SLOT`):** `slot_id -> zone_id -> {zone_name, hourly_rate}`. Storing `zone_id` or `hourly_rate` inside `reservation` would create a transitive dependency (`reservation_id -> slot_id -> zone_id`). Omitting `zone_id` from `reservation` preserves 3NF/BCNF.
  - **Example 2 (`VIOLATION` & `VIOLATION_TYPE`):** `violation_type_id -> {code, description, base_penalty}`. Separating `violation_type` removes update anomalies when a penalty schedule changes.
  - **Example 3 (`ENTRY_LOG` & `EXIT_LOG`):** Separating `exit_log` prevents nullable exit columns for currently parked vehicles and keeps `entry_id -> exit_attributes` cleanly isolated.
- **BCNF Check:** In every relation above, all non-trivial functional dependencies $X \rightarrow Y$ have a superkey $X$ on the left-hand side (e.g., `{email}`, `{plate_number}`, `{zone_id, slot_code}`, `{entry_id}`, `{receipt_no}`). Therefore, all 13 relations satisfy **BCNF**.

---

## Phase 4 — SQL Implementation (CO2)

All PostgreSQL scripts reside in [sql/](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql):
- [01_schema.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/01_schema.sql) — 13 normalized tables with PK, FK, `UNIQUE`, and `CHECK` constraints.
- [02_seed_data.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/02_seed_data.sql) — 441 deterministic seed records across 12 operational tables.
- [03_views_indexes_plpgsql.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/03_views_indexes_plpgsql.sql) — 3 views (`v_current_slot_availability`, `v_active_parked_vehicles`, `v_unpaid_violations`), 4 indexes, 2 functions (`fn_calculate_parking_fee`, `fn_zone_utilization_pct`), 3 triggers, and 2 stored procedures.
- [04_complex_queries.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/04_complex_queries.sql) — All Project 6 analytical queries:
  - Current slot availability by zone
  - Average parking duration & fee by zone and vehicle type
  - Zone ranking via `RANK()` and `DENSE_RANK()`
  - Peak parking hours via CTE + window percentage share
  - Repeated violators via correlated subquery + `HAVING`
  - Users who reserved but did not enter via `EXCEPT` and `NO_SHOW` grouping
  - Cumulative hourly demand CTE + `SELF JOIN` + `INTERSECT` + `EXPLAIN ANALYZE`

---

## Phase 5 — Transactions, Concurrency, Triggers & Security (CO3)

- **Transactions (`05_transactions_concurrency.sql`):**
  1. **COMMIT:** `sp_allocate_dynamic_slot` atomically reserves a slot, updates `parking_slot`, and writes `audit_log`.
  2. **ROLLBACK:** Suspended user (`user_id = 7`) or negative payment amount rolls back the entire transaction cleanly.
  3. **SAVEPOINT:** `checkOutVehicle` commits `exit_log` and exit fee `payment`, creates `SAVEPOINT sp_optional_fine`, safely rolls back only a failing optional fine settlement, and still commits the valid exit.
- **Two-Session Concurrency Control:**
  - PostgreSQL: `SELECT ... FOR UPDATE OF ps SKIP LOCKED` under `READ COMMITTED` ensures two concurrent sessions never lock or reserve the same slot.
  - SQLite Parity App: `BEGIN IMMEDIATE` acquires an exclusive write lock before slot lookup, guaranteeing sequential serialization across concurrent requests.
- **RBAC & SQL Injection (`06_security_rbac.sql`):**
  - Four least-privilege roles: `parking_user_role`, `security_officer_role`, `analytics_reader_role`, `parking_admin_role`.
  - Parameterized queries (`PREPARE`/`EXECUTE` in PostgreSQL; `?` placeholders in `node:sqlite`) treat payloads like `' OR '1'='1` and `'; DROP TABLE violation; --` as literal strings.

---

## Phase 6 — CO4 Extension: MongoDB NoSQL & Star Schema Warehouse

### 6.1 Why Hybrid SQL + NoSQL?
- **Relational (PostgreSQL / SQLite)** handles high-integrity OLTP transactions: slot locking, payments, foreign-key integrity, and strict ACID invariants.
- **MongoDB (`nosql/parking_events_mongo.js`)** stores high-volume, semi-structured **ANPR camera scans, IoT ultrasonic sensor heartbeats, tailgate alerts, and polymorphic visitor incident documents** where attributes vary per hardware vendor or incident category.
- Includes JSON schema validation, sparse/compound indexes, CRUD operations, and two `$group`/`$unwind` aggregation pipelines.

### 6.2 Star Schema & ETL (`07_star_schema_etl.sql`)
- Dimensions: `dim_zone`, `dim_time`, `dim_vehicle_category`, `dim_user_role`.
- Facts: `fact_parking_session`, `fact_violation`.
- SQL ETL extracts from `smart_parking` operational tables and supports OLAP `ROLLUP` queries by zone and user role.

---

## Phase 7 — Verification & Automated Test Results

All 9 automated test suites in [run_tests.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/tests/run_tests.mjs) passed (`9 passed, 0 failed`):
1. Schema & 441-record seed load verified.
2. Negative integrity checks (`UNIQUE` plate, `CHECK` reservation window, `FOREIGN KEY`, `PAYMENT` XOR `CHECK`) verified.
3. Suspended user rejection verified.
4. Overlap prevention trigger (`trg_reservation_prevent_overlap`) verified.
5. Full lifecycle (dynamic allocation $\rightarrow$ check-in trigger $\rightarrow$ `SAVEPOINT` checkout) verified.
6. Two-session concurrency race verified: 1 allocated, 1 safely rejected (`0` double allocations).
7. RBAC enforcement (`403 RBAC_FORBIDDEN` for unauthorized roles) verified.
8. SQL injection neutralization (`' OR '1'='1` and `DROP TABLE` payloads) verified.
9. CO2 analytics queries, Star Schema warehouse rollup, and CO4 NoSQL event aggregations verified.


---

## Project 6 Brief — Sections 8, 9, 10 & 11 (Complete Coverage)

### Section 8 — Mandatory Advanced DBMS Challenge (Dynamic Allocation, Two-Session Concurrency & Failure ROLLBACK)

#### 8.1 Dynamic Slot Allocation Algorithm
Implemented in PostgreSQL via `sp_allocate_dynamic_slot` ([03_views_indexes_plpgsql.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/03_views_indexes_plpgsql.sql)) and in Node/SQLite via `allocateDynamicSlot` ([db.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/app/server/db.mjs)):
1. Validate user eligibility (`account_status = 'ACTIVE'`) and vehicle ownership (`vehicle.user_id = p_user_id`).
2. Inside an explicit transaction, select the first slot matching `zone_id`, `slot_type`, `current_status = 'AVAILABLE'`, and having **no overlapping** `CONFIRMED`/`CHECKED_IN` reservation for `[start_time, end_time]`.
3. Acquire a row/write lock (`FOR UPDATE OF ps SKIP LOCKED` in PostgreSQL; `BEGIN IMMEDIATE` in SQLite).
4. Insert the `reservation`, update `parking_slot.current_status = 'RESERVED'`, record an `audit_log` entry, and `COMMIT`.

#### 8.2 Two-Session Concurrency Timeline (Preventing Double Allocation)
When Zone 6 has only **one** remaining available slot (`T-02`, `slot_id = 42`) and two users request it concurrently:

| Step | Session A (`User 1`) | Session B (`User 19`) | Lock / Isolation State |
| :--- | :--- | :--- | :--- |
| $t_1$ | `BEGIN;` | `BEGIN;` | Both transactions start under `READ COMMITTED` |
| $t_2$ | Locks `slot_id = 42` (`FOR UPDATE`) | Attempts to lock `slot_id = 42` | **Session A holds X-lock**; Session B waits (or skips with `SKIP LOCKED`) |
| $t_3$ | Inserts reservation, sets `T-02` to `'RESERVED'` | Still blocked / sees no other available slot | Lost update & dirty read prevented |
| $t_4$ | `COMMIT;` | Re-evaluates `WHERE current_status = 'AVAILABLE'` | `T-02` is now `'RESERVED'`; Session B gets `0` rows |
| $t_5$ | Done (`ALLOCATED`) | Raises `NO_AVAILABLE_SLOTS` & `ROLLBACK;` | **Zero double allocation** |

Under `SERIALIZABLE` isolation, if two transactions read the same snapshot before updating the same slot, PostgreSQL aborts the second transaction with `SQLSTATE 40001` (`serialization_failure`) so it rolls back and retries safely.

#### 8.3 Failure Case & Full ROLLBACK + SAVEPOINT
- **Full `ROLLBACK` (`demo_advanced_dbms.mjs` Demo 3 & `05_transactions_concurrency.sql`):** A transaction inserts a valid reservation and then attempts a downstream payment insert that violates `chk_payment_xor_target` and `amount > 0`. Catching the error triggers `ROLLBACK;`, reverting the reservation insert as well—leaving zero partial records.
- **Partial `SAVEPOINT` Rollback (`demo_advanced_dbms.mjs` Demo 4):** During gate exit, `exit_log` and the exit fee `payment` are recorded, `SAVEPOINT sp_optional_fine` is created, an invalid fine settlement fails and rolls back **only** to `sp_optional_fine`, and the valid exit + fee payment still `COMMIT`.

---

### Section 9 — NoSQL / Modern Database & Cloud Extension (CO4)

#### 9.1 Document Store Design (`nosql/parking_events_mongo.js`)
Two MongoDB collections capture high-velocity, variable-schema telemetry that does not fit rigid relational tables:
1. `gate_telemetry_events` — Polymorphic documents for `ANPR_SCAN` (camera ID, OCR plate, confidence score, lighting, snapshot URL), `TAILGATE_ALERT` (ultrasonic distance, loop-coil trigger, EV charger state), `BARRIER_OPEN` (QR kiosk latency), and `SENSOR_HEARTBEAT`.
2. `visitor_incident_docs` — Flexible visitor incident records with nested `metadata` and dynamic `attachments` arrays.

#### 9.2 Relational Transaction Processing vs. NoSQL Event Log Comparison

| Dimension | Relational OLTP (PostgreSQL / SQLite) | NoSQL Document Store (MongoDB) |
| :--- | :--- | :--- |
| **Primary Use Case** | Slot reservations, dynamic allocation, entry/exit, violations, payments | Real-time ANPR camera telemetry, IoT sensor heartbeats, visitor incident logs |
| **Schema** | Strict 3NF/BCNF schema with PK/FK, `UNIQUE`, `CHECK` constraints | Flexible JSON/BSON documents with optional `$jsonSchema` validation |
| **Transactions & Locking** | Multi-table ACID transactions, `FOR UPDATE SKIP LOCKED`, `SAVEPOINT` | Single-document atomicity (or multi-doc only when needed); optimized for append-heavy writes |
| **Query Pattern** | Joins across normalized tables, window functions, `EXCEPT`, Star Schema ETL | Nested field queries (`anpr.confidence < 0.85`), `$unwind` on tag arrays, aggregation pipelines |
| **Why Both Together?** | Prevents double-booking and guarantees financial/audit integrity | Absorbs heterogeneous hardware payloads without `ALTER TABLE` migrations |

#### 9.3 Cloud & Container Deployment Option
- **Containerized Stack:** [docker-compose.yml](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docker-compose.yml) provisions PostgreSQL 16 (auto-initializing `01_schema.sql`, `02_seed_data.sql`, `03_views_indexes_plpgsql.sql`, and `07_star_schema_etl.sql`) alongside MongoDB 8 (`parking_events_mongo.js`).
- **Managed Cloud Options:** [.env.example](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/.env.example) provides connection string templates for **Neon / Supabase PostgreSQL** (`DATABASE_URL`) and **MongoDB Atlas** (`MONGO_URI`).

---

### Section 10 — Prerequisites Checklist

| Prerequisite Area | How Verified / Applied in This Project |
| :--- | :--- |
| Basic SQL & relational concepts | 13-table DDL, multi-table DML, views, aggregate & analytical queries |
| ER / EER modeling & schema mapping | Full Mermaid ER diagram, participation/cardinality rules, EER role & actor specialization |
| Keys, constraints & normalization | Surrogate PKs, composite candidate keys, FKs with `ON DELETE` policies, `CHECK` constraints, BCNF proof |
| Application development | Express REST API (`index.mjs`), `node:sqlite` data layer (`db.mjs`), React + Tailwind interactive console (`App.jsx`) |
| Transactions & concurrency | `COMMIT`, `ROLLBACK`, `SAVEPOINT`, `BEGIN IMMEDIATE` / `FOR UPDATE SKIP LOCKED`, two-session race demo |

---

### Section 11 — Expected Deliverables Matrix & Presentation Outline

| # | Required Deliverable | Artifact / Location |
| :--- | :--- | :--- |
| 1 | Requirements & business rules | [CAPSTONE_REPORT.md](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docs/CAPSTONE_REPORT.md) (Phase 1) |
| 2 | ER/EER & relational schema | [CAPSTONE_REPORT.md](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docs/CAPSTONE_REPORT.md) (Phases 2–3) & [01_schema.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/01_schema.sql) |
| 3 | Normalization & FDs | [CAPSTONE_REPORT.md](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docs/CAPSTONE_REPORT.md) (Phase 3.2: 1NF $\rightarrow$ 3NF/BCNF proof) |
| 4 | SQL & realistic data (200+ rows) | [02_seed_data.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/02_seed_data.sql) (**441 rows**) |
| 5 | Dynamic allocation procedure | `sp_allocate_dynamic_slot` in [03_views_indexes_plpgsql.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/03_views_indexes_plpgsql.sql) & `allocateDynamicSlot` in [db.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/app/server/db.mjs) |
| 6 | Complex queries / views / indexes | [03_views_indexes_plpgsql.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/03_views_indexes_plpgsql.sql) & [04_complex_queries.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/04_complex_queries.sql) |
| 7 | Triggers / procedures / functions | 3 triggers, 2 procedures, 2 functions in [03_views_indexes_plpgsql.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/03_views_indexes_plpgsql.sql) |
| 8 | Transaction / concurrency demo | [05_transactions_concurrency.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/05_transactions_concurrency.sql) & [demo_advanced_dbms.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/scripts/demo_advanced_dbms.mjs) |
| 9 | RBAC / security & SQLi prevention | [06_security_rbac.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/06_security_rbac.sql) & RBAC/SQLi endpoints in [index.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/app/server/index.mjs) |
| 10 | NoSQL / cloud / DW extension | [parking_events_mongo.js](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/nosql/parking_events_mongo.js), [07_star_schema_etl.sql](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/sql/07_star_schema_etl.sql), [demo_nosql_comparison.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/scripts/demo_nosql_comparison.mjs), [docker-compose.yml](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docker-compose.yml) |
| 11 | Testing & final report | [run_tests.mjs](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/tests/run_tests.mjs) (**9/9 passing**) & [CAPSTONE_REPORT.md](file:///c:/Users/82986/Documents/antigravity/amazing-rutherford/smart-parking-dbms/docs/CAPSTONE_REPORT.md) |

#### Recommended 8-Slide Viva / Presentation Outline
1. **Slide 1:** Problem Statement, Stakeholders & Core Business Rules
2. **Slide 2:** Conceptual ER/EER Model & Cardinality Decisions
3. **Slide 3:** 13-Table BCNF Relational Schema & Transitive Dependency Elimination
4. **Slide 4:** Complex SQL Analytics (`RANK()`, Peak-Hour CTEs, `EXCEPT` No-Shows, `EXPLAIN`)
5. **Slide 5:** Dynamic Allocation & Two-Session Concurrency Control (`FOR UPDATE SKIP LOCKED`)
6. **Slide 6:** ACID, Failure `ROLLBACK`, `SAVEPOINT`, Triggers & RBAC / SQLi Prevention
7. **Slide 7:** CO4 Hybrid Architecture — MongoDB Telemetry + Star Schema ETL
8. **Slide 8:** Live App Demo & Automated Test Results (9/9 Passing)


---

### Live Production Deployment (Verified)
- **Live Vercel Production URL:** https://smart-parking-dbms.vercel.app
- **Verified Endpoints (`200 OK`):** `/`, `/api/health`, `/api/overview`, `/api/analytics/queries`
- **Runtime:** Vercel Node.js 24 Serverless Function (`api/index.js`) + Vite/React Static CDN (`app/dist/`)
