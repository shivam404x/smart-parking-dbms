-- ============================================================================
-- PROJECT 6: SMART PARKING MANAGEMENT & ALLOCATION SYSTEM
-- File: 04_complex_queries.sql
-- Purpose: All Project 6 Required Queries + CO2 SQL Coverage
--          (Joins, Subqueries, Set Operations, Views, Window Functions, CTEs,
--           and EXPLAIN ANALYZE Optimization)
-- ============================================================================

SET search_path TO smart_parking, public;

-- ----------------------------------------------------------------------------
-- Q1. Find currently available slots by zone (using View + Detail breakdown)
-- ----------------------------------------------------------------------------
SELECT * FROM v_current_slot_availability
ORDER BY available_slots DESC, zone_code;

SELECT
    pz.zone_code,
    pz.zone_name,
    ps.slot_code,
    ps.slot_type,
    ps.floor_level,
    ps.is_covered,
    pz.hourly_rate
FROM parking_slot ps
INNER JOIN parking_zone pz ON pz.zone_id = ps.zone_id
WHERE ps.current_status = 'AVAILABLE'
  AND pz.is_active = TRUE
ORDER BY pz.zone_code, ps.slot_code;

-- ----------------------------------------------------------------------------
-- Q2. Calculate average parking duration (overall, by zone, and by vehicle type)
-- ----------------------------------------------------------------------------
SELECT
    pz.zone_code,
    pz.zone_name,
    COALESCE(v.vehicle_type, 'VISITOR') AS vehicle_category,
    COUNT(ex.exit_id)                   AS completed_sessions,
    ROUND(AVG(ex.duration_minutes), 2)  AS avg_duration_minutes,
    ROUND(AVG(ex.computed_fee), 2)      AS avg_fee_inr
FROM exit_log ex
JOIN entry_log el    ON el.entry_id = ex.entry_id
JOIN parking_slot ps ON ps.slot_id = el.slot_id
JOIN parking_zone pz ON pz.zone_id = ps.zone_id
LEFT JOIN vehicle v  ON v.vehicle_id = el.vehicle_id
GROUP BY pz.zone_code, pz.zone_name, COALESCE(v.vehicle_type, 'VISITOR')
ORDER BY avg_duration_minutes DESC;

-- ----------------------------------------------------------------------------
-- Q3. Rank zones by utilization using Window Functions (RANK & DENSE_RANK)
-- ----------------------------------------------------------------------------
WITH zone_sessions AS (
    SELECT
        pz.zone_id,
        pz.zone_code,
        pz.zone_name,
        pz.total_capacity,
        COUNT(el.entry_id) AS total_entries,
        ROUND(COUNT(el.entry_id)::NUMERIC / pz.total_capacity, 2) AS entries_per_slot
    FROM parking_zone pz
    LEFT JOIN parking_slot ps ON ps.zone_id = pz.zone_id
    LEFT JOIN entry_log el    ON el.slot_id = ps.slot_id
    GROUP BY pz.zone_id, pz.zone_code, pz.zone_name, pz.total_capacity
)
SELECT
    zone_code,
    zone_name,
    total_capacity,
    total_entries,
    entries_per_slot,
    RANK()       OVER (ORDER BY entries_per_slot DESC) AS utilization_rank,
    DENSE_RANK() OVER (ORDER BY entries_per_slot DESC) AS utilization_dense_rank
FROM zone_sessions
ORDER BY utilization_rank, zone_code;

-- ----------------------------------------------------------------------------
-- Q4. Find peak parking hours (Hourly demand & window ranking)
-- ----------------------------------------------------------------------------
WITH hourly_counts AS (
    SELECT
        EXTRACT(HOUR FROM entry_time)::INTEGER AS entry_hour,
        COUNT(*) AS total_entries
    FROM entry_log
    GROUP BY EXTRACT(HOUR FROM entry_time)::INTEGER
)
SELECT
    LPAD(entry_hour::TEXT, 2, '0') || ':00 - ' || LPAD(((entry_hour + 1) % 24)::TEXT, 2, '0') || ':00' AS hour_window,
    total_entries,
    ROUND((total_entries * 100.0) / SUM(total_entries) OVER (), 2) AS share_pct,
    DENSE_RANK() OVER (ORDER BY total_entries DESC) AS peak_rank
FROM hourly_counts
ORDER BY total_entries DESC, entry_hour;

-- ----------------------------------------------------------------------------
-- Q5. Find repeated violators (Correlated subquery + Aggregation)
-- ----------------------------------------------------------------------------
SELECT
    u.user_id,
    u.full_name,
    u.user_role,
    u.account_status,
    v.plate_number,
    COUNT(vl.violation_id) AS total_violations,
    SUM(vt.base_penalty)   AS total_fines_assessed,
    SUM(vt.base_penalty) FILTER (WHERE vl.status = 'OPEN') AS unpaid_fines
FROM users u
JOIN vehicle v         ON v.user_id = u.user_id
JOIN violation vl      ON vl.vehicle_id = v.vehicle_id
JOIN violation_type vt ON vt.violation_type_id = vl.violation_type_id
GROUP BY u.user_id, u.full_name, u.user_role, u.account_status, v.plate_number
HAVING COUNT(vl.violation_id) >= (
    SELECT ROUND(AVG(cnt), 0)
    FROM (
        SELECT COUNT(*) AS cnt
        FROM violation
        WHERE vehicle_id IS NOT NULL
        GROUP BY vehicle_id
    ) sub
)
AND COUNT(vl.violation_id) >= 2
ORDER BY total_violations DESC, unpaid_fines DESC;

-- ----------------------------------------------------------------------------
-- Q6. Find users who reserve but do not enter (Set Operation: EXCEPT + Status check)
-- ----------------------------------------------------------------------------
-- Approach A: Set operation EXCEPT between users who made reservations and users who actually entered
SELECT u.user_id, u.full_name, u.email, u.user_role
FROM users u
WHERE u.user_id IN (
    SELECT DISTINCT r.user_id
    FROM reservation r
    WHERE r.status = 'NO_SHOW'
    EXCEPT
    SELECT DISTINCT v.user_id
    FROM entry_log el
    JOIN vehicle v ON v.vehicle_id = el.vehicle_id
    WHERE el.reservation_id IS NOT NULL
      AND el.entry_time >= CURRENT_DATE - INTERVAL '1 day'
)
ORDER BY u.user_id;

-- Approach B: Exact NO_SHOW reservation count per user
SELECT
    u.user_id,
    u.full_name,
    u.user_role,
    COUNT(r.reservation_id) AS no_show_count
FROM users u
JOIN reservation r ON r.user_id = u.user_id
WHERE r.status = 'NO_SHOW'
GROUP BY u.user_id, u.full_name, u.user_role
ORDER BY no_show_count DESC, u.full_name;

-- ----------------------------------------------------------------------------
-- Q7. CTE to calculate hourly demand & cumulative daily entries (CO2 CTE + Window)
-- ----------------------------------------------------------------------------
WITH daily_hourly AS (
    SELECT
        DATE(el.entry_time)                    AS park_date,
        EXTRACT(HOUR FROM el.entry_time)::INT  AS park_hour,
        COUNT(*)                               AS entries_in_hour
    FROM entry_log el
    GROUP BY DATE(el.entry_time), EXTRACT(HOUR FROM el.entry_time)::INT
)
SELECT
    park_date,
    park_hour,
    entries_in_hour,
    SUM(entries_in_hour) OVER (
        PARTITION BY park_date
        ORDER BY park_hour
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_daily_entries
FROM daily_hourly
ORDER BY park_date DESC, park_hour ASC;

-- ----------------------------------------------------------------------------
-- Q8. Additional CO2 Join & Set Operation Showcase
--     (SELF JOIN: co-owners/shared-department users; UNION: all parking actors)
-- ----------------------------------------------------------------------------
-- SELF JOIN: Pairs of users in the same department who both own EVs
SELECT
    u1.department_or_unit,
    u1.full_name AS user_a,
    u2.full_name AS user_b
FROM users u1
JOIN users u2 ON u1.department_or_unit = u2.department_or_unit AND u1.user_id < u2.user_id
WHERE EXISTS (SELECT 1 FROM vehicle v1 WHERE v1.user_id = u1.user_id AND v1.is_ev = TRUE)
  AND EXISTS (SELECT 1 FROM vehicle v2 WHERE v2.user_id = u2.user_id AND v2.is_ev = TRUE);

-- UNION / INTERSECT: Users who both booked reservations AND received at least one violation
SELECT user_id, full_name FROM users WHERE user_id IN (
    SELECT user_id FROM reservation
    INTERSECT
    SELECT v.user_id FROM violation vl JOIN vehicle v ON v.vehicle_id = vl.vehicle_id
)
ORDER BY user_id;

-- ----------------------------------------------------------------------------
-- Q9. EXPLAIN ANALYZE Query Plan Verification
-- ----------------------------------------------------------------------------
EXPLAIN ANALYZE
SELECT ps.slot_id, ps.slot_code
FROM parking_slot ps
WHERE ps.zone_id = 1
  AND ps.current_status = 'AVAILABLE'
  AND NOT EXISTS (
      SELECT 1 FROM reservation r
      WHERE r.slot_id = ps.slot_id
        AND r.status IN ('CONFIRMED', 'CHECKED_IN')
        AND TIMESTAMP '2026-12-01 16:30:00' < r.end_time
        AND TIMESTAMP '2026-12-01 18:30:00' > r.start_time
  );
