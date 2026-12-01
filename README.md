# Smart Parking Management & Allocation System (DBMS Project 6)

A complete, syllabus-aligned DBMS Capstone Project covering **ER/EER & BCNF Relational Design (CO1)**, **Complex SQL, Views, Indexes & Window/CTE Analytics (CO2)**, **ACID Transactions, SAVEPOINT, Two-Session Concurrency, Triggers, RBAC & SQLi Prevention (CO3)**, and **MongoDB NoSQL Event Logs + Star Schema ETL (CO4)**—paired with a live **Express + SQLite + React** web application and automated test suite.

## Directory Structure

- `sql/01_schema.sql` — PostgreSQL 15+ DDL (13 normalized tables with PK, FK, UNIQUE, CHECK constraints)
- `sql/02_seed_data.sql` — 441 realistic records across 12 tables
- `sql/03_views_indexes_plpgsql.sql` — Views, indexes, PL/pgSQL functions, triggers, and stored procedures (`FOR UPDATE SKIP LOCKED`)
- `sql/04_complex_queries.sql` — All Project 6 analytical SQL queries + `EXPLAIN ANALYZE`
- `sql/05_transactions_concurrency.sql` — `COMMIT`, `ROLLBACK`, `SAVEPOINT`, and two-session concurrency demos
- `sql/06_security_rbac.sql` — Least-privilege roles (`GRANT`/`REVOKE`) and prepared-statement SQLi prevention
- `sql/07_star_schema_etl.sql` — CO4 Star Schema warehouse (`dim_*`, `fact_*`) + ETL + `ROLLUP`
- `nosql/parking_events_mongo.js` — MongoDB CO4 semi-structured ANPR/IoT telemetry & visitor incident pipelines
- `app/` — Runnable Express + `node:sqlite` + React + Tailwind interactive console
- `tests/run_tests.mjs` — Automated test suite (positive, negative, integrity, `SAVEPOINT`, concurrency, RBAC, SQLi)
- `docs/CAPSTONE_REPORT.md` — Complete 7-phase capstone submission report

## Quick Start

From `smart-parking-dbms/`:

```bash
# 1. Run automated DBMS, concurrency & security tests
npm test

# 2. Build frontend & launch live web app (http://localhost:4100)
npm run build
npm start
```

### Running PostgreSQL Scripts (if PostgreSQL is installed)
```bash
psql -U postgres -d smart_parking -f sql/01_schema.sql
psql -U postgres -d smart_parking -f sql/02_seed_data.sql
psql -U postgres -d smart_parking -f sql/03_views_indexes_plpgsql.sql
psql -U postgres -d smart_parking -f sql/04_complex_queries.sql
psql -U postgres -d smart_parking -f sql/07_star_schema_etl.sql
```

### Running MongoDB CO4 Script (with mongod running)
```bash
mongosh < nosql/parking_events_mongo.js
```
