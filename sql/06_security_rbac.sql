-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 06_security_rbac.sql
-- Purpose: Role-Based Access Control (DCL: CREATE ROLE, GRANT, REVOKE) &
--          SQL Injection Prevention Demonstration
-- ============================================================================

SET search_path TO smart_parking, public;

-- ============================================================================
-- 1. ROLE DEFINITIONS (Least-Privilege RBAC)
-- ============================================================================

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'parking_user_role') THEN
        CREATE ROLE parking_user_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'security_officer_role') THEN
        CREATE ROLE security_officer_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'parking_admin_role') THEN
        CREATE ROLE parking_admin_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'analytics_reader_role') THEN
        CREATE ROLE analytics_reader_role NOLOGIN;
    END IF;
END $$;

GRANT USAGE ON SCHEMA smart_parking TO parking_user_role, security_officer_role, parking_admin_role, analytics_reader_role;

-- A) End User (Student / Employee / Resident):
--    Can view zones/availability, view own vehicles/reservations, create reservations, pay fees.
--    CANNOT modify slot capacity, waive violations, or read audit_log.
GRANT SELECT ON parking_zone, parking_slot, v_current_slot_availability TO parking_user_role;
GRANT SELECT, INSERT, UPDATE ON reservation TO parking_user_role;
GRANT SELECT, INSERT ON payment TO parking_user_role;
GRANT USAGE, SELECT ON SEQUENCE reservation_reservation_id_seq, payment_payment_id_seq TO parking_user_role;
REVOKE ALL ON audit_log, violation_type FROM parking_user_role;

-- B) Security Officer:
--    Can view slots, issue visitor passes, record gate entry/exit, file violations.
--    CANNOT delete users, drop tables, or alter zone pricing.
GRANT SELECT ON users, vehicle, parking_zone, parking_slot, reservation, violation_type,
                v_current_slot_availability, v_active_parked_vehicles, v_unpaid_violations
    TO security_officer_role;
GRANT SELECT, INSERT, UPDATE ON visitor, visitor_pass, entry_log, exit_log, violation TO security_officer_role;
GRANT USAGE, SELECT ON SEQUENCE visitor_visitor_id_seq, visitor_pass_pass_id_seq,
    entry_log_entry_id_seq, exit_log_exit_id_seq, violation_violation_id_seq TO security_officer_role;
REVOKE DELETE ON users, vehicle, parking_zone, audit_log FROM security_officer_role;

-- C) Analytics / Management Reader:
--    Read-only access to views and warehouse/operational reporting tables.
GRANT SELECT ON v_current_slot_availability, v_active_parked_vehicles, v_unpaid_violations,
                parking_zone, parking_slot, reservation, entry_log, exit_log, violation, payment
    TO analytics_reader_role;

-- D) Parking Administrator:
--    Full operational DML + procedure execution across the schema.
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA smart_parking TO parking_admin_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA smart_parking TO parking_admin_role;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA smart_parking TO parking_admin_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA smart_parking TO parking_admin_role;

-- ============================================================================
-- 2. SQL INJECTION PREVENTION (Parameterized / Prepared Statements)
-- ============================================================================

-- VULNERABLE PATTERN (NEVER USE):
--   "SELECT * FROM vehicle WHERE plate_number = '" + userInput + "';"
--   If userInput = "' OR '1'='1", query returns ALL vehicles in the database!
--   If userInput = "'; DROP TABLE violation; --", destructive injection!

-- SAFE PATTERN 1: PostgreSQL PREPARE / EXECUTE
PREPARE find_vehicle_by_plate (VARCHAR) AS
    SELECT v.vehicle_id, v.plate_number, v.vehicle_type, u.full_name, u.account_status
    FROM vehicle v
    JOIN users u ON u.user_id = v.user_id
    WHERE v.plate_number = $1;

-- Benign call:
EXECUTE find_vehicle_by_plate('DL01AB1002');

-- Attack payload call (treated strictly as literal string, returns 0 rows safely):
EXECUTE find_vehicle_by_plate(''' OR ''1''=''1');

DEALLOCATE find_vehicle_by_plate;

-- SAFE PATTERN 2: Application-layer bound parameters (Node.js pg / sqlite)
--   db.prepare('SELECT * FROM vehicle WHERE plate_number = ?').all(userInput);
-- Verified in automated test suite (tests/run_tests.mjs).
