-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 01_schema.sql
-- Target DBMS: PostgreSQL 15+
-- Purpose: Normalized 3NF/BCNF Relational Schema (13 Tables) with PK, FK,
--          UNIQUE, CHECK, and Referential Integrity Constraints.
-- ============================================================================

DROP SCHEMA IF EXISTS smart_parking CASCADE;
CREATE SCHEMA smart_parking;
SET search_path TO smart_parking, public;

-- 1. USERS: Authorized students, employees, residents, security & admins
CREATE TABLE users (
    user_id            SERIAL PRIMARY KEY,
    full_name          VARCHAR(100) NOT NULL,
    email              VARCHAR(120) NOT NULL UNIQUE,
    phone              VARCHAR(20)  NOT NULL UNIQUE,
    user_role          VARCHAR(20)  NOT NULL
                       CHECK (user_role IN ('STUDENT', 'EMPLOYEE', 'RESIDENT', 'SECURITY', 'ADMIN')),
    department_or_unit VARCHAR(80)  NOT NULL,
    account_status     VARCHAR(15)  NOT NULL DEFAULT 'ACTIVE'
                       CHECK (account_status IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')),
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. VEHICLE: Registered vehicles owned/operated by authorized users
CREATE TABLE vehicle (
    vehicle_id    SERIAL PRIMARY KEY,
    user_id       INTEGER     NOT NULL REFERENCES users(user_id) ON DELETE CASCADE ON UPDATE CASCADE,
    plate_number  VARCHAR(20) NOT NULL UNIQUE,
    vehicle_type  VARCHAR(20) NOT NULL
                  CHECK (vehicle_type IN ('TWO_WHEELER', 'CAR', 'SUV', 'EV', 'VAN')),
    make_model    VARCHAR(80) NOT NULL,
    color         VARCHAR(30) NOT NULL,
    is_ev         BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. PARKING_ZONE: Logical parking zones/lots across the campus/complex
CREATE TABLE parking_zone (
    zone_id         SERIAL PRIMARY KEY,
    zone_code       VARCHAR(16)   NOT NULL UNIQUE,
    zone_name       VARCHAR(80)   NOT NULL,
    location_desc   VARCHAR(150)  NOT NULL,
    total_capacity  INTEGER       NOT NULL CHECK (total_capacity > 0),
    hourly_rate     NUMERIC(8, 2) NOT NULL CHECK (hourly_rate >= 0),
    allows_visitors BOOLEAN       NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN       NOT NULL DEFAULT TRUE
);

-- 4. PARKING_SLOT: Individual physical slots inside each zone
CREATE TABLE parking_slot (
    slot_id        SERIAL PRIMARY KEY,
    zone_id        INTEGER     NOT NULL REFERENCES parking_zone(zone_id) ON DELETE CASCADE ON UPDATE CASCADE,
    slot_code      VARCHAR(20) NOT NULL,
    slot_type      VARCHAR(20) NOT NULL
                   CHECK (slot_type IN ('COMPACT', 'STANDARD', 'EV_CHARGING', 'HANDICAPPED', 'VISITOR', 'TWO_WHEELER')),
    floor_level    VARCHAR(16) NOT NULL DEFAULT 'G',
    current_status VARCHAR(15) NOT NULL DEFAULT 'AVAILABLE'
                   CHECK (current_status IN ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE')),
    is_covered     BOOLEAN     NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_zone_slot_code UNIQUE (zone_id, slot_code)
);

-- 5. RESERVATION: Time-bounded slot reservations
-- Note (3NF): zone_id is intentionally omitted because slot_id -> zone_id in parking_slot.
CREATE TABLE reservation (
    reservation_id SERIAL PRIMARY KEY,
    user_id        INTEGER     NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    vehicle_id     INTEGER     NOT NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    slot_id        INTEGER     NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    start_time     TIMESTAMP   NOT NULL,
    end_time       TIMESTAMP   NOT NULL,
    status         VARCHAR(15) NOT NULL DEFAULT 'CONFIRMED'
                   CHECK (status IN ('CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_reservation_window CHECK (end_time > start_time)
);

-- 6. VISITOR: External guests visiting a host user
CREATE TABLE visitor (
    visitor_id      SERIAL PRIMARY KEY,
    full_name       VARCHAR(100) NOT NULL,
    phone           VARCHAR(20)  NOT NULL,
    id_proof_type   VARCHAR(25)  NOT NULL
                    CHECK (id_proof_type IN ('AADHAAR', 'DRIVING_LICENSE', 'PASSPORT', 'COLLEGE_ID')),
    id_proof_number VARCHAR(50)  NOT NULL UNIQUE,
    host_user_id    INTEGER      NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 7. VISITOR_PASS: Temporary time-limited parking passes for visitors
CREATE TABLE visitor_pass (
    pass_id       SERIAL PRIMARY KEY,
    visitor_id    INTEGER     NOT NULL REFERENCES visitor(visitor_id) ON DELETE CASCADE ON UPDATE CASCADE,
    slot_id       INTEGER     NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    vehicle_plate VARCHAR(20) NOT NULL,
    valid_from    TIMESTAMP   NOT NULL,
    valid_until   TIMESTAMP   NOT NULL,
    pass_status   VARCHAR(15) NOT NULL DEFAULT 'ACTIVE'
                  CHECK (pass_status IN ('ACTIVE', 'USED', 'EXPIRED', 'REVOKED')),
    issued_by     INTEGER     NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_pass_window CHECK (valid_until > valid_from)
);

-- 8. ENTRY_LOG: Gate check-in events (registered vehicle OR visitor pass)
CREATE TABLE entry_log (
    entry_id       SERIAL PRIMARY KEY,
    slot_id        INTEGER     NOT NULL REFERENCES parking_slot(slot_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    vehicle_id     INTEGER     NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    reservation_id INTEGER     NULL REFERENCES reservation(reservation_id) ON DELETE SET NULL ON UPDATE CASCADE,
    pass_id        INTEGER     NULL REFERENCES visitor_pass(pass_id) ON DELETE SET NULL ON UPDATE CASCADE,
    gate_code      VARCHAR(16) NOT NULL,
    entry_time     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by    INTEGER     NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT chk_entry_actor CHECK (vehicle_id IS NOT NULL OR pass_id IS NOT NULL)
);

-- 9. EXIT_LOG: Gate check-out events (1:1 optional side of entry_log)
CREATE TABLE exit_log (
    exit_id          SERIAL PRIMARY KEY,
    entry_id         INTEGER       NOT NULL UNIQUE REFERENCES entry_log(entry_id) ON DELETE CASCADE ON UPDATE CASCADE,
    gate_code        VARCHAR(16)   NOT NULL,
    exit_time        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    duration_minutes INTEGER       NOT NULL CHECK (duration_minutes >= 0),
    computed_fee     NUMERIC(8, 2) NOT NULL CHECK (computed_fee >= 0),
    recorded_by      INTEGER       NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- 10. VIOLATION_TYPE: Normalized catalog of violations & penalties (3NF separation)
CREATE TABLE violation_type (
    violation_type_id SERIAL PRIMARY KEY,
    code              VARCHAR(24)   NOT NULL UNIQUE,
    description       VARCHAR(160)  NOT NULL,
    base_penalty      NUMERIC(8, 2) NOT NULL CHECK (base_penalty > 0)
);

-- 11. VIOLATION: Recorded parking infractions
CREATE TABLE violation (
    violation_id      SERIAL PRIMARY KEY,
    vehicle_id        INTEGER     NULL REFERENCES vehicle(vehicle_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    pass_id           INTEGER     NULL REFERENCES visitor_pass(pass_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    slot_id           INTEGER     NULL REFERENCES parking_slot(slot_id) ON DELETE SET NULL ON UPDATE CASCADE,
    violation_type_id INTEGER     NOT NULL REFERENCES violation_type(violation_type_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    reported_by       INTEGER     NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    violation_time    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes             TEXT,
    status            VARCHAR(15) NOT NULL DEFAULT 'OPEN'
                      CHECK (status IN ('OPEN', 'PAID', 'WAIVED', 'DISPUTED')),
    CONSTRAINT chk_violation_target CHECK (vehicle_id IS NOT NULL OR pass_id IS NOT NULL)
);

-- 12. PAYMENT: Settlements for either an exit fee OR a violation penalty
CREATE TABLE payment (
    payment_id     SERIAL PRIMARY KEY,
    violation_id   INTEGER       NULL REFERENCES violation(violation_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    exit_id        INTEGER       NULL REFERENCES exit_log(exit_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    payer_user_id  INTEGER       NULL REFERENCES users(user_id) ON DELETE SET NULL ON UPDATE CASCADE,
    amount         NUMERIC(8, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(20)   NOT NULL
                   CHECK (payment_method IN ('UPI', 'CARD', 'WALLET', 'CASH', 'PAYROLL_DEDUCT')),
    payment_status VARCHAR(15)   NOT NULL DEFAULT 'SUCCESS'
                   CHECK (payment_status IN ('SUCCESS', 'FAILED', 'REFUNDED')),
    paid_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    receipt_no     VARCHAR(40)   NOT NULL UNIQUE,
    CONSTRAINT chk_payment_xor_target CHECK (
        (violation_id IS NOT NULL AND exit_id IS NULL) OR
        (violation_id IS NULL AND exit_id IS NOT NULL)
    )
);

-- 13. AUDIT_LOG: Automatic system trail populated by database triggers
CREATE TABLE audit_log (
    audit_id    SERIAL PRIMARY KEY,
    table_name  VARCHAR(40) NOT NULL,
    record_pk   VARCHAR(40) NOT NULL,
    action_type VARCHAR(10) NOT NULL CHECK (action_type IN ('INSERT', 'UPDATE', 'DELETE')),
    changed_by  VARCHAR(60) NOT NULL DEFAULT CURRENT_USER,
    old_summary TEXT,
    new_summary TEXT,
    changed_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);
