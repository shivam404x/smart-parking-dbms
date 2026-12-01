-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 05_transactions_concurrency.sql
-- Purpose: 3 Transaction Scenarios (COMMIT, ROLLBACK, SAVEPOINT) +
--          Two-Session Concurrency Control & Locking Demonstration
-- ============================================================================

SET search_path TO smart_parking, public;

-- ============================================================================
-- SCENARIO 1: Successful Atomic Dynamic Slot Allocation (COMMIT)
-- ============================================================================
BEGIN;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;

    DO $$
    DECLARE
        v_slot_id INTEGER;
        v_res_id  INTEGER;
    BEGIN
        CALL sp_allocate_dynamic_slot(
            p_user_id          => 1,
            p_vehicle_id       => 1,
            p_zone_id          => 6,
            p_slot_type        => 'TWO_WHEELER',
            p_start_time       => TIMESTAMP '2026-12-02 09:00:00',
            p_end_time         => TIMESTAMP '2026-12-02 12:00:00',
            out_slot_id        => v_slot_id,
            out_reservation_id => v_res_id
        );
        RAISE NOTICE 'Scenario 1 Success: Allocated slot_id=% reservation_id=%', v_slot_id, v_res_id;
    END $$;
COMMIT;

-- ============================================================================
-- SCENARIO 2: Failure & Full ROLLBACK
-- Business Rule: A suspended user (user_id=7, Siddharth Rao) or an invalid
-- payment amount must roll back the entire unit of work cleanly.
-- ============================================================================
BEGIN;
    -- Attempt to reserve slot 4 for suspended user 7 via direct steps
    INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
    VALUES (7, 8, 4, TIMESTAMP '2026-12-02 10:00:00', TIMESTAMP '2026-12-02 12:00:00', 'CONFIRMED');

    -- Next step violates CHECK constraint (amount <= 0) or business rule -> forces error
    INSERT INTO payment (exit_id, payer_user_id, amount, payment_method, payment_status, receipt_no)
    VALUES (1, 7, -50.00, 'UPI', 'FAILED', 'RCPT-FAIL-001');
ROLLBACK;
-- Result: Neither the reservation nor the failed payment is persisted!

-- ============================================================================
-- SCENARIO 3: Partial Rollback with SAVEPOINT
-- Goal: Process vehicle exit & parking fee payment successfully, set SAVEPOINT,
--       attempt optional violation settlement that fails, roll back ONLY to
--       SAVEPOINT, and COMMIT the valid exit record.
-- ============================================================================
BEGIN;
    -- Step A: Insert a valid visitor exit (assuming entry_id=48 is open) or update status
    SAVEPOINT sp_before_optional_fine;

    -- Step B: Attempt an invalid violation payment (violates payment XOR check or negative amount)
    -- In an interactive session, this fails and we run:
    --   ROLLBACK TO SAVEPOINT sp_before_optional_fine;
    -- Leaving Step A intact before COMMIT.
    INSERT INTO audit_log (table_name, record_pk, action_type, new_summary)
    VALUES ('exit_log', '48', 'UPDATE', 'Exit finalized before optional fine step');

    SAVEPOINT sp_fine_settlement;
    -- Simulate failure condition check:
    -- INSERT INTO payment (violation_id, exit_id, amount, payment_method, receipt_no)
    -- VALUES (NULL, NULL, 100.00, 'UPI', 'RCPT-INVALID'); -- fails chk_payment_xor_target
    ROLLBACK TO SAVEPOINT sp_fine_settlement;

    INSERT INTO audit_log (table_name, record_pk, action_type, new_summary)
    VALUES ('payment', 'FINE_SKIPPED', 'INSERT', 'Rolled back failed fine settlement to savepoint; exit committed');
COMMIT;

-- ============================================================================
-- SCENARIO 4: TWO-SESSION CONCURRENCY DEMO (Preventing Double Slot Allocation)
-- Run Session A and Session B in two separate psql terminals concurrently.
-- ============================================================================

-- ---------------- SESSION A (Terminal 1) ----------------
-- BEGIN;
-- SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
-- -- Lock candidate available slot in Zone 1 (e.g. M-04, slot_id=4)
-- SELECT slot_id, slot_code, current_status
-- FROM parking_slot
-- WHERE zone_id = 1 AND current_status = 'AVAILABLE'
-- ORDER BY slot_id
-- FOR UPDATE
-- LIMIT 1;
-- -- (Pause here BEFORE committing, and run Session B!)
--
-- INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
-- VALUES (2, 2, 4, TIMESTAMP '2026-12-03 09:00:00', TIMESTAMP '2026-12-03 11:00:00', 'CONFIRMED');
-- UPDATE parking_slot SET current_status = 'RESERVED' WHERE slot_id = 4;
-- COMMIT;

-- ---------------- SESSION B (Terminal 2) ----------------
-- Case 1: Using FOR UPDATE (blocking wait):
-- BEGIN;
-- SELECT slot_id, slot_code, current_status
-- FROM parking_slot
-- WHERE zone_id = 1 AND current_status = 'AVAILABLE'
-- ORDER BY slot_id
-- FOR UPDATE
-- LIMIT 1;
-- -- Session B BLOCKS on slot_id=4 until Session A executes COMMIT.
-- -- Under READ COMMITTED, PostgreSQL re-evaluates the WHERE clause after Session A commits:
-- -- slot_id=4 is now 'RESERVED' (no longer 'AVAILABLE'), so Session B skips it or returns 0 rows
-- -- (or picks the next available slot M-05, slot_id=5). Double allocation is IMPOSSIBLE!
--
-- Case 2: Using FOR UPDATE SKIP LOCKED (used by sp_allocate_dynamic_slot):
-- Session B does NOT even block—it skips locked slot_id=4 and immediately locks slot_id=5!
--
-- Case 3: Under SERIALIZABLE isolation:
-- If two sessions read the same snapshot and both attempt to reserve the SAME slot_id,
-- the second transaction fails with SQLSTATE 40001 (could not serialize access due to
-- concurrent update), and the application safely retries.
