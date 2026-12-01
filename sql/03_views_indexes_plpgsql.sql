-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 03_views_indexes_plpgsql.sql
-- Purpose: Views, Indexes, PL/pgSQL Functions, Triggers, and Stored Procedures
-- ============================================================================

SET search_path TO smart_parking, public;

-- ============================================================================
-- 1. VIEWS
-- ============================================================================

-- View 1: Current slot availability by zone (required by Project 6)
CREATE OR REPLACE VIEW v_current_slot_availability AS
SELECT
    pz.zone_id,
    pz.zone_code,
    pz.zone_name,
    pz.hourly_rate,
    COUNT(ps.slot_id)                                               AS total_slots,
    COUNT(ps.slot_id) FILTER (WHERE ps.current_status = 'AVAILABLE')   AS available_slots,
    COUNT(ps.slot_id) FILTER (WHERE ps.current_status = 'RESERVED')    AS reserved_slots,
    COUNT(ps.slot_id) FILTER (WHERE ps.current_status = 'OCCUPIED')    AS occupied_slots,
    COUNT(ps.slot_id) FILTER (WHERE ps.current_status = 'MAINTENANCE') AS maintenance_slots,
    ROUND(
        (COUNT(ps.slot_id) FILTER (WHERE ps.current_status IN ('OCCUPIED', 'RESERVED'))::NUMERIC
         / NULLIF(COUNT(ps.slot_id), 0)) * 100, 2
    ) AS current_utilization_pct
FROM parking_zone pz
JOIN parking_slot ps ON ps.zone_id = pz.zone_id
GROUP BY pz.zone_id, pz.zone_code, pz.zone_name, pz.hourly_rate;

-- View 2: Currently parked vehicles (entries with no exit record yet)
CREATE OR REPLACE VIEW v_active_parked_vehicles AS
SELECT
    el.entry_id,
    pz.zone_code,
    ps.slot_code,
    COALESCE(v.plate_number, vp.vehicle_plate) AS plate_number,
    COALESCE(u.full_name, vis.full_name)       AS driver_name,
    CASE WHEN el.vehicle_id IS NOT NULL THEN 'REGISTERED' ELSE 'VISITOR' END AS driver_category,
    el.gate_code,
    el.entry_time,
    ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - el.entry_time)) / 60.0)::INTEGER AS elapsed_minutes
FROM entry_log el
LEFT JOIN exit_log ex     ON ex.entry_id = el.entry_id
JOIN parking_slot ps      ON ps.slot_id = el.slot_id
JOIN parking_zone pz      ON pz.zone_id = ps.zone_id
LEFT JOIN vehicle v       ON v.vehicle_id = el.vehicle_id
LEFT JOIN users u         ON u.user_id = v.user_id
LEFT JOIN visitor_pass vp ON vp.pass_id = el.pass_id
LEFT JOIN visitor vis     ON vis.visitor_id = vp.visitor_id
WHERE ex.exit_id IS NULL;

-- View 3: Unpaid / open violations summary
CREATE OR REPLACE VIEW v_unpaid_violations AS
SELECT
    vl.violation_id,
    vt.code AS violation_code,
    vt.description,
    vt.base_penalty,
    COALESCE(v.plate_number, vp.vehicle_plate) AS plate_number,
    COALESCE(u.full_name, vis.full_name)       AS responsible_person,
    ps.slot_code,
    vl.violation_time,
    vl.status
FROM violation vl
JOIN violation_type vt    ON vt.violation_type_id = vl.violation_type_id
LEFT JOIN vehicle v       ON v.vehicle_id = vl.vehicle_id
LEFT JOIN users u         ON u.user_id = v.user_id
LEFT JOIN visitor_pass vp ON vp.pass_id = vl.pass_id
LEFT JOIN visitor vis     ON vis.visitor_id = vp.visitor_id
LEFT JOIN parking_slot ps ON ps.slot_id = vl.slot_id
WHERE vl.status IN ('OPEN', 'DISPUTED');

-- ============================================================================
-- 2. INDEXES (With Query Optimization Justification)
-- ============================================================================

-- Index 1: Composite index for fast dynamic slot availability & status lookups
CREATE INDEX idx_parking_slot_zone_status
    ON parking_slot (zone_id, current_status, slot_type);

-- Index 2: Composite index for reservation conflict detection & no-show queries
CREATE INDEX idx_reservation_slot_window
    ON reservation (slot_id, start_time, end_time)
    WHERE status IN ('CONFIRMED', 'CHECKED_IN');

-- Index 3: Index on entry_time for peak-hour & hourly demand aggregations
CREATE INDEX idx_entry_log_entry_time
    ON entry_log (entry_time);

-- Index 4: Index on violation(vehicle_id, status) for repeat-offender & unpaid lookups
CREATE INDEX idx_violation_vehicle_status
    ON violation (vehicle_id, status);

-- ============================================================================
-- 3. PL/pgSQL FUNCTIONS
-- ============================================================================

-- Function 1: Compute parking fee based on zone hourly rate, duration, and EV discount
CREATE OR REPLACE FUNCTION fn_calculate_parking_fee(
    p_zone_id       INTEGER,
    p_entry_time    TIMESTAMP,
    p_exit_time     TIMESTAMP,
    p_is_ev         BOOLEAN DEFAULT FALSE
) RETURNS NUMERIC(8, 2)
LANGUAGE plpgsql
AS $$
DECLARE
    v_rate      NUMERIC(8, 2);
    v_minutes   NUMERIC;
    v_hours     INTEGER;
    v_fee       NUMERIC(8, 2);
BEGIN
    IF p_exit_time < p_entry_time THEN
        RAISE EXCEPTION 'Exit time (%) cannot precede entry time (%)', p_exit_time, p_entry_time;
    END IF;

    SELECT hourly_rate INTO v_rate
    FROM parking_zone
    WHERE zone_id = p_zone_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid zone_id: %', p_zone_id;
    END IF;

    v_minutes := EXTRACT(EPOCH FROM (p_exit_time - p_entry_time)) / 60.0;
    -- Grace period: <= 15 minutes is free; otherwise billed per commenced hour
    IF v_minutes <= 15 THEN
        RETURN 0.00;
    END IF;

    v_hours := CEIL(v_minutes / 60.0)::INTEGER;
    v_fee := v_hours * v_rate;

    -- 20% green incentive discount for registered EVs
    IF p_is_ev THEN
        v_fee := ROUND(v_fee * 0.80, 2);
    END IF;

    RETURN v_fee;
END;
$$;

-- Function 2: Calculate historical utilization percentage for a given zone
CREATE OR REPLACE FUNCTION fn_zone_utilization_pct(p_zone_id INTEGER)
RETURNS NUMERIC(5, 2)
LANGUAGE plpgsql
AS $$
DECLARE
    v_total    INTEGER;
    v_engaged  INTEGER;
BEGIN
    SELECT COUNT(*),
           COUNT(*) FILTER (WHERE current_status IN ('OCCUPIED', 'RESERVED'))
    INTO v_total, v_engaged
    FROM parking_slot
    WHERE zone_id = p_zone_id;

    IF v_total = 0 THEN
        RETURN 0.00;
    END IF;

    RETURN ROUND((v_engaged::NUMERIC / v_total) * 100, 2);
END;
$$;

-- ============================================================================
-- 4. TRIGGERS
-- ============================================================================

-- Trigger 1: Prevent overlapping reservations on the same slot
CREATE OR REPLACE FUNCTION fn_trg_prevent_overlapping_reservation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_conflict_id INTEGER;
BEGIN
    IF NEW.status IN ('CONFIRMED', 'CHECKED_IN') THEN
        SELECT reservation_id INTO v_conflict_id
        FROM reservation
        WHERE slot_id = NEW.slot_id
          AND reservation_id <> COALESCE(NEW.reservation_id, -1)
          AND status IN ('CONFIRMED', 'CHECKED_IN')
          AND NEW.start_time < end_time
          AND NEW.end_time > start_time
        LIMIT 1;

        IF FOUND THEN
            RAISE EXCEPTION 'Slot % already has an overlapping active reservation (id=%)',
                NEW.slot_id, v_conflict_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_reservation_prevent_overlap
BEFORE INSERT OR UPDATE ON reservation
FOR EACH ROW
EXECUTE FUNCTION fn_trg_prevent_overlapping_reservation();

-- Trigger 2: Synchronize slot status & audit log on gate entry
CREATE OR REPLACE FUNCTION fn_trg_entry_sync_and_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_slot_status VARCHAR(15);
BEGIN
    SELECT current_status INTO v_slot_status
    FROM parking_slot
    WHERE slot_id = NEW.slot_id
    FOR UPDATE;

    IF v_slot_status IN ('OCCUPIED', 'MAINTENANCE') THEN
        RAISE EXCEPTION 'Cannot check in to slot %: current status is %', NEW.slot_id, v_slot_status;
    END IF;

    UPDATE parking_slot
    SET current_status = 'OCCUPIED'
    WHERE slot_id = NEW.slot_id;

    IF NEW.reservation_id IS NOT NULL THEN
        UPDATE reservation
        SET status = 'CHECKED_IN'
        WHERE reservation_id = NEW.reservation_id;
    END IF;

    INSERT INTO audit_log (table_name, record_pk, action_type, new_summary)
    VALUES (
        'entry_log',
        NEW.entry_id::TEXT,
        'INSERT',
        format('Vehicle/Pass checked into slot_id=%s at gate=%s', NEW.slot_id, NEW.gate_code)
    );

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_entry_sync_slot_and_audit
AFTER INSERT ON entry_log
FOR EACH ROW
EXECUTE FUNCTION fn_trg_entry_sync_and_audit();

-- Trigger 3: Release slot back to AVAILABLE, complete reservation & audit on exit
CREATE OR REPLACE FUNCTION fn_trg_exit_release_and_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_slot_id        INTEGER;
    v_reservation_id INTEGER;
BEGIN
    SELECT slot_id, reservation_id INTO v_slot_id, v_reservation_id
    FROM entry_log
    WHERE entry_id = NEW.entry_id;

    UPDATE parking_slot
    SET current_status = 'AVAILABLE'
    WHERE slot_id = v_slot_id;

    IF v_reservation_id IS NOT NULL THEN
        UPDATE reservation
        SET status = 'COMPLETED'
        WHERE reservation_id = v_reservation_id;
    END IF;

    INSERT INTO audit_log (table_name, record_pk, action_type, new_summary)
    VALUES (
        'exit_log',
        NEW.exit_id::TEXT,
        'INSERT',
        format('Exited entry_id=%s slot_id=%s fee=%s', NEW.entry_id, v_slot_id, NEW.computed_fee)
    );

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_exit_release_slot_and_audit
AFTER INSERT ON exit_log
FOR EACH ROW
EXECUTE FUNCTION fn_trg_exit_release_and_audit();

-- ============================================================================
-- 5. STORED PROCEDURES
-- ============================================================================

-- Procedure 1: Dynamic concurrency-safe slot allocation
-- Uses FOR UPDATE SKIP LOCKED so two concurrent requests never receive the same slot.
CREATE OR REPLACE PROCEDURE sp_allocate_dynamic_slot(
    IN  p_user_id        INTEGER,
    IN  p_vehicle_id     INTEGER,
    IN  p_zone_id        INTEGER,
    IN  p_slot_type      VARCHAR(20),
    IN  p_start_time     TIMESTAMP,
    IN  p_end_time       TIMESTAMP,
    OUT out_slot_id      INTEGER,
    OUT out_reservation_id INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_status VARCHAR(15);
BEGIN
    SELECT account_status INTO v_user_status
    FROM users
    WHERE user_id = p_user_id;

    IF NOT FOUND OR v_user_status <> 'ACTIVE' THEN
        RAISE EXCEPTION 'User % is not eligible for slot allocation (status=%)', p_user_id, v_user_status;
    END IF;

    -- Lock the first genuinely available & non-overlapping slot in the requested zone
    SELECT ps.slot_id INTO out_slot_id
    FROM parking_slot ps
    WHERE ps.zone_id = p_zone_id
      AND ps.slot_type = p_slot_type
      AND ps.current_status = 'AVAILABLE'
      AND NOT EXISTS (
          SELECT 1
          FROM reservation r
          WHERE r.slot_id = ps.slot_id
            AND r.status IN ('CONFIRMED', 'CHECKED_IN')
            AND p_start_time < r.end_time
            AND p_end_time > r.start_time
      )
    ORDER BY ps.slot_id
    FOR UPDATE OF ps SKIP LOCKED
    LIMIT 1;

    IF out_slot_id IS NULL THEN
        RAISE EXCEPTION 'No available % slots in zone % for the requested interval', p_slot_type, p_zone_id;
    END IF;

    INSERT INTO reservation (user_id, vehicle_id, slot_id, start_time, end_time, status)
    VALUES (p_user_id, p_vehicle_id, out_slot_id, p_start_time, p_end_time, 'CONFIRMED')
    RETURNING reservation_id INTO out_reservation_id;

    UPDATE parking_slot
    SET current_status = 'RESERVED'
    WHERE slot_id = out_slot_id;

    INSERT INTO audit_log (table_name, record_pk, action_type, new_summary)
    VALUES (
        'reservation',
        out_reservation_id::TEXT,
        'INSERT',
        format('Dynamic allocation: slot_id=%s assigned to user_id=%s', out_slot_id, p_user_id)
    );
END;
$$;

-- Procedure 2: Process vehicle exit, compute fee, and record payment atomically
CREATE OR REPLACE PROCEDURE sp_process_exit_and_payment(
    IN  p_entry_id       INTEGER,
    IN  p_gate_code      VARCHAR(16),
    IN  p_recorded_by    INTEGER,
    IN  p_payment_method VARCHAR(20),
    IN  p_receipt_no     VARCHAR(40),
    OUT out_exit_id      INTEGER,
    OUT out_fee          NUMERIC(8, 2)
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_slot_id     INTEGER;
    v_zone_id     INTEGER;
    v_entry_time  TIMESTAMP;
    v_vehicle_id  INTEGER;
    v_user_id     INTEGER;
    v_is_ev       BOOLEAN := FALSE;
    v_exit_time   TIMESTAMP := CURRENT_TIMESTAMP;
    v_minutes     INTEGER;
BEGIN
    SELECT el.slot_id, ps.zone_id, el.entry_time, el.vehicle_id
    INTO v_slot_id, v_zone_id, v_entry_time, v_vehicle_id
    FROM entry_log el
    JOIN parking_slot ps ON ps.slot_id = el.slot_id
    WHERE el.entry_id = p_entry_id
    FOR UPDATE OF el;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Entry log % not found', p_entry_id;
    END IF;

    IF v_vehicle_id IS NOT NULL THEN
        SELECT user_id, is_ev INTO v_user_id, v_is_ev
        FROM vehicle
        WHERE vehicle_id = v_vehicle_id;
    END IF;

    v_minutes := GREATEST(0, ROUND(EXTRACT(EPOCH FROM (v_exit_time - v_entry_time)) / 60.0)::INTEGER);
    out_fee := fn_calculate_parking_fee(v_zone_id, v_entry_time, v_exit_time, v_is_ev);

    INSERT INTO exit_log (entry_id, gate_code, exit_time, duration_minutes, computed_fee, recorded_by)
    VALUES (p_entry_id, p_gate_code, v_exit_time, v_minutes, out_fee, p_recorded_by)
    RETURNING exit_id INTO out_exit_id;

    IF out_fee > 0 THEN
        INSERT INTO payment (exit_id, payer_user_id, amount, payment_method, payment_status, receipt_no)
        VALUES (out_exit_id, v_user_id, out_fee, p_payment_method, 'SUCCESS', p_receipt_no);
    END IF;
END;
$$;
