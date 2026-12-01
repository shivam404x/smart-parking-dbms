-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 07_star_schema_etl.sql
-- Purpose: CO4 Analytics Extension — Star Schema Data Warehouse & SQL ETL
-- ============================================================================

DROP SCHEMA IF EXISTS parking_dw CASCADE;
CREATE SCHEMA parking_dw;

-- ============================================================================
-- 1. DIMENSION TABLES
-- ============================================================================

CREATE TABLE parking_dw.dim_zone (
    zone_key       SERIAL PRIMARY KEY,
    zone_id        INTEGER      NOT NULL UNIQUE,
    zone_code      VARCHAR(16)  NOT NULL,
    zone_name      VARCHAR(80)  NOT NULL,
    total_capacity INTEGER      NOT NULL,
    hourly_rate    NUMERIC(8,2) NOT NULL
);

CREATE TABLE parking_dw.dim_time (
    time_key     INTEGER PRIMARY KEY, -- YYYYMMDDHH
    full_date    DATE    NOT NULL,
    year_num     INTEGER NOT NULL,
    month_num    INTEGER NOT NULL,
    day_of_month INTEGER NOT NULL,
    day_name     VARCHAR(12) NOT NULL,
    hour_of_day  INTEGER NOT NULL,
    is_weekend   BOOLEAN NOT NULL
);

CREATE TABLE parking_dw.dim_vehicle_category (
    vehicle_cat_key SERIAL PRIMARY KEY,
    vehicle_type    VARCHAR(20) NOT NULL UNIQUE,
    is_ev_category  BOOLEAN     NOT NULL
);

CREATE TABLE parking_dw.dim_user_role (
    role_key  SERIAL PRIMARY KEY,
    user_role VARCHAR(20) NOT NULL UNIQUE
);

-- ============================================================================
-- 2. FACT TABLES
-- ============================================================================

CREATE TABLE parking_dw.fact_parking_session (
    session_fact_id  SERIAL PRIMARY KEY,
    entry_id         INTEGER       NOT NULL UNIQUE,
    zone_key         INTEGER       NOT NULL REFERENCES parking_dw.dim_zone(zone_key),
    time_key         INTEGER       NOT NULL REFERENCES parking_dw.dim_time(time_key),
    vehicle_cat_key  INTEGER       NOT NULL REFERENCES parking_dw.dim_vehicle_category(vehicle_cat_key),
    role_key         INTEGER       NOT NULL REFERENCES parking_dw.dim_user_role(role_key),
    was_reserved     BOOLEAN       NOT NULL,
    duration_minutes INTEGER       NOT NULL,
    revenue_inr      NUMERIC(8,2)  NOT NULL
);

CREATE TABLE parking_dw.fact_violation (
    violation_fact_id SERIAL PRIMARY KEY,
    violation_id      INTEGER       NOT NULL UNIQUE,
    zone_key          INTEGER       NULL REFERENCES parking_dw.dim_zone(zone_key),
    time_key          INTEGER       NOT NULL REFERENCES parking_dw.dim_time(time_key),
    violation_code    VARCHAR(24)   NOT NULL,
    penalty_amount    NUMERIC(8,2)  NOT NULL,
    is_paid           BOOLEAN       NOT NULL
);

-- ============================================================================
-- 3. ETL PIPELINE (Extract from smart_parking -> Transform -> Load parking_dw)
-- ============================================================================

-- Load dim_zone
INSERT INTO parking_dw.dim_zone (zone_id, zone_code, zone_name, total_capacity, hourly_rate)
SELECT zone_id, zone_code, zone_name, total_capacity, hourly_rate
FROM smart_parking.parking_zone
ON CONFLICT (zone_id) DO UPDATE
SET zone_name = EXCLUDED.zone_name,
    total_capacity = EXCLUDED.total_capacity,
    hourly_rate = EXCLUDED.hourly_rate;

-- Load dim_vehicle_category
INSERT INTO parking_dw.dim_vehicle_category (vehicle_type, is_ev_category)
VALUES
    ('TWO_WHEELER', FALSE),
    ('CAR', FALSE),
    ('SUV', FALSE),
    ('EV', TRUE),
    ('VAN', FALSE),
    ('VISITOR', FALSE)
ON CONFLICT (vehicle_type) DO NOTHING;

-- Load dim_user_role
INSERT INTO parking_dw.dim_user_role (user_role)
VALUES ('STUDENT'), ('EMPLOYEE'), ('RESIDENT'), ('SECURITY'), ('ADMIN'), ('VISITOR')
ON CONFLICT (user_role) DO NOTHING;

-- Load dim_time from all entry & violation timestamps
INSERT INTO parking_dw.dim_time (time_key, full_date, year_num, month_num, day_of_month, day_name, hour_of_day, is_weekend)
SELECT DISTINCT
    TO_CHAR(ts, 'YYYYMMDDHH24')::INTEGER AS time_key,
    ts::DATE,
    EXTRACT(YEAR FROM ts)::INTEGER,
    EXTRACT(MONTH FROM ts)::INTEGER,
    EXTRACT(DAY FROM ts)::INTEGER,
    TRIM(TO_CHAR(ts, 'Day')),
    EXTRACT(HOUR FROM ts)::INTEGER,
    EXTRACT(ISODOW FROM ts) IN (6, 7)
FROM (
    SELECT entry_time AS ts FROM smart_parking.entry_log
    UNION
    SELECT violation_time AS ts FROM smart_parking.violation
) all_ts
ON CONFLICT (time_key) DO NOTHING;

-- Load fact_parking_session
INSERT INTO parking_dw.fact_parking_session (
    entry_id, zone_key, time_key, vehicle_cat_key, role_key,
    was_reserved, duration_minutes, revenue_inr
)
SELECT
    el.entry_id,
    dz.zone_key,
    TO_CHAR(el.entry_time, 'YYYYMMDDHH24')::INTEGER,
    dvc.vehicle_cat_key,
    dr.role_key,
    (el.reservation_id IS NOT NULL),
    COALESCE(ex.duration_minutes, 0),
    COALESCE(ex.computed_fee, 0.00)
FROM smart_parking.entry_log el
JOIN smart_parking.parking_slot ps  ON ps.slot_id = el.slot_id
JOIN parking_dw.dim_zone dz         ON dz.zone_id = ps.zone_id
LEFT JOIN smart_parking.exit_log ex ON ex.entry_id = el.entry_id
LEFT JOIN smart_parking.vehicle v   ON v.vehicle_id = el.vehicle_id
LEFT JOIN smart_parking.users u     ON u.user_id = v.user_id
JOIN parking_dw.dim_vehicle_category dvc
    ON dvc.vehicle_type = COALESCE(v.vehicle_type, 'VISITOR')
JOIN parking_dw.dim_user_role dr
    ON dr.user_role = COALESCE(u.user_role, 'VISITOR')
ON CONFLICT (entry_id) DO NOTHING;

-- Load fact_violation
INSERT INTO parking_dw.fact_violation (
    violation_id, zone_key, time_key, violation_code, penalty_amount, is_paid
)
SELECT
    vl.violation_id,
    dz.zone_key,
    TO_CHAR(vl.violation_time, 'YYYYMMDDHH24')::INTEGER,
    vt.code,
    vt.base_penalty,
    (vl.status = 'PAID')
FROM smart_parking.violation vl
JOIN smart_parking.violation_type vt ON vt.violation_type_id = vl.violation_type_id
LEFT JOIN smart_parking.parking_slot ps ON ps.slot_id = vl.slot_id
LEFT JOIN parking_dw.dim_zone dz ON dz.zone_id = ps.zone_id
ON CONFLICT (violation_id) DO NOTHING;

-- ============================================================================
-- 4. OLAP WAREHOUSE QUERIES (ROLLUP / SLICE / DICE)
-- ============================================================================

-- Revenue & Session Rollup by Zone and User Role
SELECT
    COALESCE(dz.zone_code, 'ALL_ZONES') AS zone_code,
    COALESCE(dr.user_role, 'ALL_ROLES') AS user_role,
    COUNT(*)                            AS total_sessions,
    ROUND(AVG(fps.duration_minutes), 1) AS avg_minutes,
    SUM(fps.revenue_inr)                AS total_revenue_inr
FROM parking_dw.fact_parking_session fps
JOIN parking_dw.dim_zone dz      ON dz.zone_key = fps.zone_key
JOIN parking_dw.dim_user_role dr ON dr.role_key = fps.role_key
GROUP BY ROLLUP (dz.zone_code, dr.user_role)
ORDER BY dz.zone_code NULLS LAST, dr.user_role NULLS LAST;
