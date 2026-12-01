import React, { useEffect, useState, useCallback } from 'react';
import {
  Car,
  ShieldCheck,
  Database,
  BarChart3,
  AlertTriangle,
  Zap,
  CheckCircle2,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  FileJson,
  Users,
} from 'lucide-react';

const STATUS_STYLES = {
  AVAILABLE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  RESERVED: 'bg-amber-50 text-amber-800 border-amber-200',
  OCCUPIED: 'bg-rose-50 text-rose-800 border-rose-200',
  MAINTENANCE: 'bg-slate-100 text-slate-500 border-slate-300',
};

const ROLE_ACTORS = {
  ADMIN: { role: 'ADMIN', userId: 29, label: 'Admin (Dr. S. Krishnan)' },
  SECURITY: { role: 'SECURITY', userId: 25, label: 'Security (Inspector R. Kumar)' },
  STUDENT: { role: 'STUDENT', userId: 2, label: 'Student (Diya Patel)' },
};

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [actorKey, setActorKey] = useState('ADMIN');
  const [overview, setOverview] = useState(null);
  const [slotsData, setSlotsData] = useState({ zones: [], slots: [] });
  const [selectedZone, setSelectedZone] = useState('');
  const [refData, setRefData] = useState({ users: [], vehicles: [], violationTypes: [], reservations: [], visitorPasses: [] });
  const [analytics, setAnalytics] = useState(null);
  const [nosql, setNosql] = useState(null);
  const [banner, setBanner] = useState(null);

  const [allocForm, setAllocForm] = useState({
    userId: '2',
    vehicleId: '2',
    zoneId: '1',
    slotType: '',
    startTime: '2026-12-06 09:00:00',
    endTime: '2026-12-06 12:00:00',
  });
  const [concurrencyZone, setConcurrencyZone] = useState('4');
  const [concurrencyResult, setConcurrencyResult] = useState(null);

  const [checkinForm, setCheckinForm] = useState({ slotId: '', vehicleId: '2', gateCode: 'G1-IN' });
  const [savepointSim, setSavepointSim] = useState(true);
  const [visitorForm, setVisitorForm] = useState({
    fullName: 'Vikramaditya Sen',
    phone: '9899001122',
    idProofType: 'DRIVING_LICENSE',
    idProofNumber: 'DL-2026-8891',
    hostUserId: '9',
    slotId: '',
    vehiclePlate: 'DL09VIS99',
    validFrom: '2026-12-01 15:00:00',
    validUntil: '2026-12-01 20:00:00',
  });
  const [violationForm, setViolationForm] = useState({ vehicleId: '8', slotId: '1', violationTypeId: '1', notes: 'Overstayed peak slot' });
  const [sqliInput, setSqliInput] = useState("' OR '1'='1");
  const [sqliResult, setSqliResult] = useState(null);
  const [nosqlForm, setNosqlForm] = useState({ zone_code: 'Z-MAIN', event_type: 'ANPR_SCAN', plate: 'DL01AB1002', confidence: '0.96' });

  const apiFetch = useCallback(
    async (url, options = {}) => {
      const actor = ROLE_ACTORS[actorKey];
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'x-user-role': actor.role,
          'x-actor-id': String(actor.userId),
          ...(options.headers || {}),
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || data.error || 'Request failed');
      }
      return data;
    },
    [actorKey]
  );

  const loadAll = useCallback(async () => {
    try {
      const [ov, sl, rf, an, nq] = await Promise.all([
        apiFetch('/api/overview'),
        apiFetch(`/api/slots${selectedZone ? `?zoneId=${selectedZone}` : ''}`),
        apiFetch('/api/reference'),
        apiFetch('/api/analytics/queries'),
        apiFetch('/api/nosql/events'),
      ]);
      setOverview(ov);
      setSlotsData(sl);
      setRefData(rf);
      setAnalytics(an);
      setNosql(nq);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  }, [apiFetch, selectedZone]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function notify(type, text) {
    setBanner({ type, text });
  }

  async function handleAllocate(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/reservations/allocate', {
        method: 'POST',
        body: JSON.stringify(allocForm),
      });
      notify('success', `Allocated slot ${res.slot_code} (${res.zone_code}) to ${res.user_name} [Reservation #${res.reservation_id}]`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleConcurrencyTest() {
    try {
      const res = await apiFetch('/api/concurrency/simulate', {
        method: 'POST',
        body: JSON.stringify({ zoneId: Number(concurrencyZone), simulateLastSlotContention: true }),
      });
      setConcurrencyResult(res);
      notify('success', `Concurrency test finished on slot ${res.targetSlot.slot_code}: 1 allocated, 1 safely rejected.`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleCheckIn(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/gate/checkin', {
        method: 'POST',
        body: JSON.stringify(checkinForm),
      });
      notify('success', `Gate Check-In #${res.entry_id} recorded. Trigger set slot_id=${res.slot_id} to OCCUPIED.`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleCheckOut(entryId) {
    try {
      const res = await apiFetch('/api/gate/checkout', {
        method: 'POST',
        body: JSON.stringify({ entryId, simulateSavepointFailure: savepointSim }),
      });
      notify(
        'success',
        `Checked out Entry #${entryId}. Duration: ${res.duration_minutes}m, Fee: ₹${res.computed_fee}.${
          res.savepoint_rolled_back ? ' (SAVEPOINT rolled back simulated fine failure while keeping Exit committed!)' : ''
        }`
      );
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleIssueVisitorPass(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/visitors/pass', {
        method: 'POST',
        body: JSON.stringify(visitorForm),
      });
      notify('success', `Issued Visitor Pass #${res.pass_id} on slot ${res.slot_code}.`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleReportViolation(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/violations', {
        method: 'POST',
        body: JSON.stringify(violationForm),
      });
      notify('success', `Recorded Violation #${res.violation_id} (OPEN).`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handlePayViolation(violationId) {
    try {
      const res = await apiFetch(`/api/violations/${violationId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: 'UPI' }),
      });
      notify('success', `Violation #${violationId} paid (₹${res.amount}, Receipt: ${res.receipt_no}).`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleSqliTest(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/security/sqli-test', {
        method: 'POST',
        body: JSON.stringify({ plateInput: sqliInput }),
      });
      setSqliResult(res);
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleNosqlInsert(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/nosql/events', {
        method: 'POST',
        body: JSON.stringify(nosqlForm),
      });
      notify('success', `Ingested NoSQL telemetry document ${res.doc_id}.`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleRefreshEtl() {
    try {
      const res = await apiFetch('/api/analytics/etl', { method: 'POST' });
      notify('success', `Star Schema ETL completed (${res.fact_rows} rows in fact_parking_session).`);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  async function handleResetDemo() {
    try {
      const res = await apiFetch('/api/admin/reset', { method: 'POST' });
      setConcurrencyResult(null);
      notify('success', res.message);
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    }
  }

  const availableSlots = slotsData.slots.filter((s) => s.current_status === 'AVAILABLE');
  const visitorAvailableSlots = availableSlots.filter((s) => s.slot_type === 'VISITOR' || s.zone_code === 'Z-VIS');

  const tabs = [
    { id: 'overview', label: 'Zones & Live Slots', icon: Car },
    { id: 'allocation', label: 'Dynamic Allocation & Concurrency', icon: Zap },
    { id: 'gate', label: 'Gate Ops, Visitors & Violations', icon: LogIn },
    { id: 'analytics', label: 'SQL & Star Schema Analytics', icon: BarChart3 },
    { id: 'security_nosql', label: 'RBAC, SQLi & NoSQL (CO4)', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">Smart Parking Management & Allocation DBMS</h1>
              <p className="text-xs text-slate-500">Project 6 Capstone • 13 Normalized Tables • ACID, Concurrency, RBAC & CO4 NoSQL/DW</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5">
              <Users className="w-4 h-4 text-indigo-600" />
              <span className="text-xs text-slate-600">Active Role (RBAC):</span>
              <select
                value={actorKey}
                onChange={(e) => setActorKey(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none"
              >
                {Object.entries(ROLE_ACTORS).map(([k, v]) => (
                  <option key={k} value={k} className="bg-white text-slate-900">
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={loadAll}
              className="flex items-center gap-1.5 text-xs bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-3 py-1.5 text-slate-700 font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            <button
              onClick={handleResetDemo}
              className="flex items-center gap-1.5 text-xs bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg px-3 py-1.5 text-indigo-700 font-medium"
            >
              Reset Demo
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto pb-2.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 flex items-center justify-between text-sm ${
              banner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{banner.text}</span>
            </div>
            <button onClick={() => setBanner(null)} className="text-xs underline ml-4 font-medium">
              Dismiss
            </button>
          </div>
        )}

        {overview && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <KpiCard label="Total Slots" value={overview.totals.total_slots} />
            <KpiCard label="Available" value={overview.totals.available_slots} accent="text-emerald-600" />
            <KpiCard label="Reserved" value={overview.totals.reserved_slots} accent="text-amber-600" />
            <KpiCard label="Occupied" value={overview.totals.occupied_slots} accent="text-rose-600" />
            <KpiCard label="Open Violations" value={overview.totals.open_violations} accent="text-orange-600" />
            <KpiCard label="Collected Revenue" value={`₹${Number(overview.totals.total_revenue).toFixed(0)}`} accent="text-indigo-600" />
          </div>
        )}

        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Current Availability View (v_current_slot_availability)</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 bg-slate-50">
                    <tr>
                      <th className="py-2.5 px-3">Zone</th>
                      <th className="py-2.5 px-3">Rate/hr</th>
                      <th className="py-2.5 px-3">Total</th>
                      <th className="py-2.5 px-3">Available</th>
                      <th className="py-2.5 px-3">Reserved</th>
                      <th className="py-2.5 px-3">Occupied</th>
                      <th className="py-2.5 px-3">Maint.</th>
                      <th className="py-2.5 px-3">Live Utilization</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {overview.zones.map((z) => (
                      <tr key={z.zone_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          <span className="text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded font-mono text-xs mr-2">{z.zone_code}</span>
                          {z.zone_name}
                        </td>
                        <td className="py-2.5 px-3">₹{z.hourly_rate}</td>
                        <td className="py-2.5 px-3">{z.total_slots}</td>
                        <td className="py-2.5 px-3 text-emerald-700 font-semibold">{z.available_slots}</td>
                        <td className="py-2.5 px-3 text-amber-700 font-medium">{z.reserved_slots}</td>
                        <td className="py-2.5 px-3 text-rose-700 font-medium">{z.occupied_slots}</td>
                        <td className="py-2.5 px-3 text-slate-500">{z.maintenance_slots}</td>
                        <td className="py-2.5 px-3 font-medium">{z.current_utilization_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-base font-semibold text-slate-900">Live Slot Matrix ({slotsData.slots.length} slots)</h2>
                <select
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800"
                >
                  <option value="">All Zones</option>
                  {slotsData.zones.map((z) => (
                    <option key={z.zone_id} value={z.zone_id}>
                      {z.zone_code} — {z.zone_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                {slotsData.slots.map((s) => (
                  <div key={s.slot_id} className={`rounded-xl border p-2.5 text-xs ${STATUS_STYLES[s.current_status]}`}>
                    <div className="flex items-center justify-between font-mono font-bold">
                      <span>{s.slot_code}</span>
                      <span className="text-[10px] opacity-80">{s.zone_code}</span>
                    </div>
                    <div className="mt-1 text-[10px] uppercase tracking-wide">{s.slot_type}</div>
                    <div className="mt-1 font-semibold">{s.current_status}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Recent Trigger Audit Trail (audit_log)</h2>
              <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                {overview.recentAudit.length === 0 ? (
                  <div className="text-slate-500 py-2">No runtime trigger events recorded yet. Perform an allocation, check-in, or checkout to inspect live trigger logs.</div>
                ) : (
                  overview.recentAudit.map((a) => (
                    <div key={a.audit_id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <div>
                        <span className="font-mono text-indigo-700 font-semibold">[{a.table_name}#{a.record_pk}]</span>{' '}
                        <span className="text-slate-800">{a.new_summary}</span>
                      </div>
                      <span className="text-slate-500">
                        {a.changed_by} • {a.changed_at}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'allocation' && (
          <div className="grid md:grid-cols-2 gap-6">
            <form onSubmit={handleAllocate} className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Dynamic Slot Allocation (Atomic Transaction)</h2>
              <p className="text-xs text-slate-600">
                Picks the first non-overlapping AVAILABLE slot in the target zone inside a write-locked transaction, inserts the reservation, updates slot status, and logs an audit row. Suspended users (e.g., Siddharth Rao) are rejected and rolled back.
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">User</span>
                  <select
                    value={allocForm.userId}
                    onChange={(e) => {
                      const uid = e.target.value;
                      const firstVeh = refData.vehicles.find((v) => String(v.user_id) === uid);
                      setAllocForm({ ...allocForm, userId: uid, vehicleId: firstVeh ? String(firstVeh.vehicle_id) : '' });
                    }}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    {refData.users.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name} ({u.account_status})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">Vehicle</span>
                  <select
                    value={allocForm.vehicleId}
                    onChange={(e) => setAllocForm({ ...allocForm, vehicleId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    {refData.vehicles
                      .filter((v) => String(v.user_id) === allocForm.userId)
                      .map((v) => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>
                          {v.plate_number} ({v.vehicle_type})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">Zone</span>
                  <select
                    value={allocForm.zoneId}
                    onChange={(e) => setAllocForm({ ...allocForm, zoneId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    {slotsData.zones.map((z) => (
                      <option key={z.zone_id} value={z.zone_id}>
                        {z.zone_code} — {z.zone_name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">Slot Type (Optional)</span>
                  <select
                    value={allocForm.slotType}
                    onChange={(e) => setAllocForm({ ...allocForm, slotType: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    <option value="">Any Matching</option>
                    <option value="STANDARD">STANDARD</option>
                    <option value="COMPACT">COMPACT</option>
                    <option value="EV_CHARGING">EV_CHARGING</option>
                    <option value="TWO_WHEELER">TWO_WHEELER</option>
                    <option value="VISITOR">VISITOR</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">Start Time</span>
                  <input
                    value={allocForm.startTime}
                    onChange={(e) => setAllocForm({ ...allocForm, startTime: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-600 font-medium">End Time</span>
                  <input
                    value={allocForm.endTime}
                    onChange={(e) => setAllocForm({ ...allocForm, endTime: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                </label>
              </div>
              <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm">
                Allocate Dynamic Slot
              </button>
            </form>

            <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">Two-Session Concurrency Contention Demo</h2>
              <p className="text-xs text-slate-600">
                Dispatches <strong>Session A</strong> and <strong>Session B</strong> concurrently against the exact same AVAILABLE slot using <code className="text-indigo-700 bg-indigo-50 px-1 rounded">Promise.all</code> + transactional write locking (<code className="text-indigo-700 bg-indigo-50 px-1 rounded">BEGIN IMMEDIATE</code> / <code className="text-indigo-700 bg-indigo-50 px-1 rounded">FOR UPDATE</code>). Verifies that the same slot is never allocated twice.
              </p>
              <div className="flex items-center gap-3">
                <select
                  value={concurrencyZone}
                  onChange={(e) => setConcurrencyZone(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs flex-1 text-slate-900"
                >
                  {slotsData.zones.map((z) => (
                    <option key={z.zone_id} value={z.zone_id}>
                      {z.zone_code} — {z.zone_name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleConcurrencyTest}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-4 py-2 rounded-xl text-xs shadow-sm"
                >
                  Run Race Test
                </button>
              </div>

              {concurrencyResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                  <div className="text-slate-600">
                    Target Slot: <span className="text-slate-900 font-mono font-semibold">{concurrencyResult.targetSlot.slot_code}</span> • Mechanism:{' '}
                    <span className="text-indigo-700 font-medium">{concurrencyResult.isolationMechanism}</span>
                  </div>
                  {concurrencyResult.results.map((r) => (
                    <div
                      key={r.session}
                      className={`p-2.5 rounded-lg border ${
                        r.outcome === 'ALLOCATED'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <span className="font-bold">{r.session}:</span> {r.outcome} —{' '}
                      {r.outcome === 'ALLOCATED' ? `Assigned ${r.slot_code} (Reservation #${r.reservation_id})` : r.reason}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2">
                <h3 className="text-xs font-semibold uppercase text-slate-500 mb-2">Recent Reservations</h3>
                <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
                  {refData.reservations.slice(0, 8).map((r) => (
                    <div key={r.reservation_id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                      <span>
                        #{r.reservation_id} <strong>{r.slot_code}</strong> • {r.full_name} ({r.plate_number})
                      </span>
                      <span className="font-mono text-[11px] text-indigo-700 font-semibold">{r.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'gate' && overview && (
          <div className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-slate-900">Currently Parked Vehicles ({overview.activeVehicles.length})</h2>
                  <label className="flex items-center gap-2 text-xs text-amber-700 font-medium">
                    <input
                      type="checkbox"
                      checked={savepointSim}
                      onChange={(e) => setSavepointSim(e.target.checked)}
                    />
                    Test SAVEPOINT rollback on checkout
                  </label>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {overview.activeVehicles.map((v) => (
                    <div key={v.entry_id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {v.plate_number} <span className="text-indigo-700 font-mono">[{v.zone_code} / {v.slot_code}]</span>
                        </div>
                        <div className="text-slate-500">
                          {v.driver_name} ({v.driver_category}) • Entered {v.entry_time}
                        </div>
                      </div>
                      <button
                        onClick={() => handleCheckOut(v.entry_id)}
                        className="flex items-center gap-1 bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg font-medium"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Exit
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCheckIn} className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Gate Check-In (SECURITY / ADMIN Only)</h2>
                <p className="text-xs text-slate-600">
                  Inserting into <code className="text-indigo-700 bg-indigo-50 px-1 rounded">entry_log</code> fires trigger <code className="text-indigo-700 bg-indigo-50 px-1 rounded">trg_entry_sync_slot_and_audit</code> to lock the slot as OCCUPIED and log an audit trail.
                </p>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Available Slot</span>
                    <select
                      required
                      value={checkinForm.slotId}
                      onChange={(e) => setCheckinForm({ ...checkinForm, slotId: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                    >
                      <option value="">Select available slot</option>
                      {availableSlots.map((s) => (
                        <option key={s.slot_id} value={s.slot_id}>
                          {s.zone_code} — {s.slot_code} ({s.slot_type})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 font-medium">Registered Vehicle</span>
                    <select
                      value={checkinForm.vehicleId}
                      onChange={(e) => setCheckinForm({ ...checkinForm, vehicleId: e.target.value })}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                    >
                      {refData.vehicles.map((v) => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>
                          {v.plate_number} — {v.owner_name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2 rounded-xl text-xs shadow-sm">
                  Record Gate Entry
                </button>
              </form>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <form onSubmit={handleIssueVisitorPass} className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Issue Visitor Pass</h2>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <input
                    placeholder="Visitor Full Name"
                    value={visitorForm.fullName}
                    onChange={(e) => setVisitorForm({ ...visitorForm, fullName: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                  <input
                    placeholder="Phone"
                    value={visitorForm.phone}
                    onChange={(e) => setVisitorForm({ ...visitorForm, phone: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                  <input
                    placeholder="ID Proof Number"
                    value={visitorForm.idProofNumber}
                    onChange={(e) => setVisitorForm({ ...visitorForm, idProofNumber: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                  <input
                    placeholder="Vehicle Plate"
                    value={visitorForm.vehiclePlate}
                    onChange={(e) => setVisitorForm({ ...visitorForm, vehiclePlate: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                  <select
                    required
                    value={visitorForm.slotId}
                    onChange={(e) => setVisitorForm({ ...visitorForm, slotId: e.target.value })}
                    className="col-span-2 bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    <option value="">Select Visitor Slot</option>
                    {visitorAvailableSlots.map((s) => (
                      <option key={s.slot_id} value={s.slot_id}>
                        {s.zone_code} — {s.slot_code}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 rounded-xl text-xs shadow-sm">
                  Issue Temporary Pass
                </button>
              </form>

              <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Unpaid Violations ({overview.unpaidViolations.length})</h2>
                <form onSubmit={handleReportViolation} className="flex flex-wrap gap-2 text-xs">
                  <select
                    value={violationForm.vehicleId}
                    onChange={(e) => setViolationForm({ ...violationForm, vehicleId: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 flex-1 text-slate-900"
                  >
                    {refData.vehicles.map((v) => (
                      <option key={v.vehicle_id} value={v.vehicle_id}>
                        {v.plate_number}
                      </option>
                    ))}
                  </select>
                  <select
                    value={violationForm.violationTypeId}
                    onChange={(e) => setViolationForm({ ...violationForm, violationTypeId: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 flex-1 text-slate-900"
                  >
                    {refData.violationTypes.map((vt) => (
                      <option key={vt.violation_type_id} value={vt.violation_type_id}>
                        {vt.code} (₹{vt.base_penalty})
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="bg-orange-600 hover:bg-orange-700 text-white px-3 py-1.5 rounded-lg font-medium">
                    Cite
                  </button>
                </form>

                <div className="max-h-48 overflow-y-auto space-y-2 text-xs">
                  {overview.unpaidViolations.map((vl) => (
                    <div key={vl.violation_id} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <div>
                        <span className="font-mono text-orange-700 font-semibold">{vl.violation_code}</span> • <strong>{vl.plate_number}</strong> ({vl.responsible_person})
                        <div className="text-slate-500">₹{vl.base_penalty} • {vl.status}</div>
                      </div>
                      <button
                        onClick={() => handlePayViolation(vl.violation_id)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg font-medium"
                      >
                        Pay ₹{vl.base_penalty}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'analytics' && analytics && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3 flex-wrap bg-white border border-slate-200 shadow-sm rounded-2xl p-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Project 6 Analytical SQL & CO4 Star Schema Warehouse</h2>
                <p className="text-xs text-slate-600">Live execution of Window Functions (RANK/DENSE_RANK), CTEs, Correlated Subqueries, Set Operations, and Star Schema ETL.</p>
              </div>
              <button
                onClick={handleRefreshEtl}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm"
              >
                Run Star Schema ETL
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <AnalyticsTable
                title="Zone Utilization Ranking (RANK / DENSE_RANK)"
                columns={['Zone', 'Capacity', 'Entries', 'Entries/Slot', 'Rank']}
                rows={analytics.zoneUtilizationRanking.map((r) => [r.zone_code, r.total_capacity, r.total_entries, r.entries_per_slot, `#${r.utilization_rank}`])}
              />
              <AnalyticsTable
                title="Peak Parking Hours (CTE + Window Share %)"
                columns={['Hour Window', 'Entries', 'Share %', 'Peak Rank']}
                rows={analytics.peakHours.slice(0, 8).map((r) => [r.hour_window, r.total_entries, `${r.share_pct}%`, `#${r.peak_rank}`])}
              />
              <AnalyticsTable
                title="Repeated Violators (2+ Citations)"
                columns={['User', 'Plate', 'Violations', 'Assessed', 'Unpaid']}
                rows={analytics.repeatViolators.map((r) => [r.full_name, r.plate_number, r.total_violations, `₹${r.total_fines_assessed}`, `₹${r.unpaid_fines}`])}
              />
              <AnalyticsTable
                title="Reserved But Did Not Enter (NO_SHOW Users)"
                columns={['User', 'Email', 'Role', 'No-Shows']}
                rows={analytics.noShowUsers.map((r) => [r.full_name, r.email, r.user_role, r.no_show_count])}
              />
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <AnalyticsTable
                title="Average Parking Duration by Zone & Vehicle"
                columns={['Zone', 'Category', 'Sessions', 'Avg Mins', 'Avg Fee']}
                rows={analytics.avgDurationByZone.slice(0, 10).map((r) => [r.zone_code, r.vehicle_category, r.completed_sessions, `${r.avg_duration_minutes}m`, `₹${r.avg_fee_inr}`])}
              />
              <AnalyticsTable
                title="CO4 Star Schema Rollup (fact_parking_session × dim_zone)"
                columns={['Zone', 'User Role', 'Sessions', 'Avg Mins', 'Revenue']}
                rows={analytics.warehouseRollup.slice(0, 10).map((r) => [r.zone_code, r.user_role, r.sessions, `${r.avg_minutes}m`, `₹${r.total_revenue_inr}`])}
              />
            </div>
          </div>
        )}

        {activeTab === 'security_nosql' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-semibold text-slate-900">SQL Injection Prevention & RBAC Lab</h2>
              </div>
              <p className="text-xs text-slate-600">
                Try switching your <strong>Active Role</strong> in the top-right header to <code className="text-amber-800 bg-amber-50 px-1 rounded">STUDENT</code> and then attempt Gate Check-In or ETL—the server enforces RBAC and returns <code className="text-rose-700 bg-rose-50 px-1 rounded">403 RBAC_FORBIDDEN</code>. Below, test SQL injection payloads against our parameterized lookup:
              </p>
              <form onSubmit={handleSqliTest} className="flex gap-2">
                <input
                  value={sqliInput}
                  onChange={(e) => setSqliInput(e.target.value)}
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-900"
                  placeholder="Enter plate or SQLi payload..."
                />
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2 rounded-lg">
                  Test Query
                </button>
              </form>
              <div className="flex flex-wrap gap-2 text-[11px]">
                <button type="button" onClick={() => setSqliInput('DL01AB1002')} className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded border border-slate-300">
                  Valid: DL01AB1002
                </button>
                <button type="button" onClick={() => setSqliInput("' OR '1'='1")} className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded border border-slate-300">
                  Attack: ' OR '1'='1
                </button>
                <button type="button" onClick={() => setSqliInput("'; DROP TABLE violation; --")} className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded border border-slate-300">
                  Attack: DROP TABLE
                </button>
              </div>
              {sqliResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-2">
                  <div className="text-emerald-700 font-semibold">{sqliResult.protectionStatus}</div>
                  <div className="text-slate-600">
                    Bound SQL: <code className="text-indigo-700 bg-indigo-50 px-1 rounded">{sqliResult.queryExecuted}</code>
                  </div>
                  <div className="text-slate-600">
                    Rows Returned: <strong className="text-slate-900">{sqliResult.matchedCount}</strong>
                  </div>
                  {sqliResult.matchedRows.length > 0 && (
                    <pre className="bg-white border border-slate-200 p-2 rounded overflow-x-auto text-[11px] text-slate-800">{JSON.stringify(sqliResult.matchedRows, null, 2)}</pre>
                  )}
                </div>
              )}
            </div>

            {nosql && (
              <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <FileJson className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-base font-semibold text-slate-900">CO4 NoSQL Gate Telemetry & Aggregation</h2>
                </div>
                <form onSubmit={handleNosqlInsert} className="grid grid-cols-2 gap-2 text-xs">
                  <select
                    value={nosqlForm.zone_code}
                    onChange={(e) => setNosqlForm({ ...nosqlForm, zone_code: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    {slotsData.zones.map((z) => (
                      <option key={z.zone_id} value={z.zone_code}>
                        {z.zone_code}
                      </option>
                    ))}
                  </select>
                  <select
                    value={nosqlForm.event_type}
                    onChange={(e) => setNosqlForm({ ...nosqlForm, event_type: e.target.value })}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    <option value="ANPR_SCAN">ANPR_SCAN</option>
                    <option value="TAILGATE_ALERT">TAILGATE_ALERT</option>
                    <option value="BARRIER_OPEN">BARRIER_OPEN</option>
                  </select>
                  <input
                    value={nosqlForm.plate}
                    onChange={(e) => setNosqlForm({ ...nosqlForm, plate: e.target.value })}
                    placeholder="ANPR Plate"
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                  <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg px-3 py-2">
                    Ingest Event Doc
                  </button>
                </form>

                <div>
                  <h3 className="text-xs font-semibold uppercase text-slate-500 mb-2">Aggregation Pipeline: Events & Confidence by Zone</h3>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {nosql.aggregationByZone.map((a) => (
                      <div key={a.zone_code} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                        <div className="font-mono text-indigo-700 font-semibold">{a.zone_code}</div>
                        <div className="text-slate-700">
                          Events: {a.total_events} • Alerts: {a.alerts} • Avg Conf: {a.avg_anpr_confidence ?? 'N/A'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto space-y-2 text-[11px]">
                  {nosql.documents.map((d) => (
                    <pre key={d.doc_id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 overflow-x-auto text-slate-800">
                      {JSON.stringify(d.payload, null, 2)}
                    </pre>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function KpiCard({ label, value, accent = 'text-slate-900' }) {
  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-4">
      <div className="text-xs text-slate-500 font-medium">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${accent}`}>{value}</div>
    </div>
  );
}

function AnalyticsTable({ title, columns, rows }) {
  return (
    <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3">{title}</h3>
      <div className="overflow-x-auto max-h-64 overflow-y-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-slate-500 border-b border-slate-200 bg-slate-50 uppercase">
            <tr>
              {columns.map((c) => (
                <th key={c} className="py-2 px-2.5">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-slate-50">
                {r.map((cell, j) => (
                  <td key={j} className="py-2 px-2.5 text-slate-800">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
