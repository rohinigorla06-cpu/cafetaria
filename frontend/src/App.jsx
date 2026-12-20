import { useState, useEffect } from 'react';

const API_BASE = '/api';

function App() {
  const [view, setView] = useState('student'); // 'student' | 'staff'
  const [studentData, setStudentData] = useState(null);
  const [staffData, setStaffData] = useState(null);
  const [staffError, setStaffError] = useState(null);
  const [staffSuccess, setStaffSuccess] = useState(null);
  const [refreshInterval, setRefreshInterval] = useState(null);

  useEffect(() => {
    if (view === 'student') {
      fetchStudentSignals();
    } else {
      fetchStaffSignals();
    }
    const id = setInterval(() => {
      if (view === 'student') {
        fetchStudentSignals();
      } else {
        fetchStaffSignals();
      }
    }, 30000);
    setRefreshInterval(id);
    return () => clearInterval(id);
  }, [view]);

  // ---------- Student ----------
  async function fetchStudentSignals() {
    try {
      const res = await fetch(`${API_BASE}/signals`);
      if (!res.ok) throw new Error('Failed to load signals');
      const json = await res.json();
      setStudentData(json);
    } catch (err) {
      console.error(err);
    }
  }

  // ---------- Staff ----------
  async function fetchStaffSignals() {
    try {
      const res = await fetch(`${API_BASE}/staff/signals`);
      if (!res.ok) throw new Error('Failed to load staff signals');
      const json = await res.json();
      setStaffData(json);
      setStaffError(null);
    } catch (err) {
      setStaffError(err.message);
    }
  }

  async function updateSeating(seating) {
    try {
      const res = await fetch(`${API_BASE}/staff/seating`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seating }),
      });
      if (!res.ok) throw new Error('Failed to update seating');
      const json = await res.json();
      setStaffSuccess(json.message);
      setStaffError(null);
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err.message);
      setTimeout(() => setStaffError(null), 5000);
    }
  }

  async function updateItem(itemId, status) {
    try {
      const res = await fetch(`${API_BASE}/staff/item/${itemId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Failed to update item');
      const json = await res.json();
      setStaffSuccess(json.message);
      setStaffError(null);
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err.message);
      setTimeout(() => setStaffError(null), 5000);
    }
  }

  async function updateCounter(stateVal) {
    try {
      const res = await fetch(`${API_BASE}/staff/counter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: stateVal }),
      });
      if (!res.ok) throw new Error('Failed to update counter');
      const json = await res.json();
      setStaffSuccess(json.message);
      setStaffError(null);
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err.message);
      setTimeout(() => setStaffError(null), 5000);
    }
  }

  const toggleView = (next) => {
    setView(next);
    setStaffError(null);
    setStaffSuccess(null);
  };

  return (
    <div className="app">
      <header className={view === 'staff' ? 'header-staff' : ''}>
        <div className="header-content">
          <h1>Smart Campus Cafeteria</h1>
          <div className="view-switch">
            <button
              onClick={() => toggleView('student')}
              className={view === 'student' ? 'active' : ''}
            >
              Student View
            </button>
            <button
              onClick={() => toggleView('staff')}
              className={view === 'staff' ? 'active' : ''}
            >
              Staff View
            </button>
          </div>
        </div>
        <p>
          {view === 'staff'
            ? 'Authorized staff dashboard'
            : studentData?.counter_state === 'closed'
              ? 'Counter closed'
              : 'Lunch counter status'}
        </p>
      </header>

      {view === 'student' ? (
        <StudentView data={studentData} />
      ) : (
        <StaffView
          data={staffData}
          error={staffError}
          success={staffSuccess}
          onUpdateSeating={updateSeating}
          onUpdateItem={updateItem}
          onUpdateCounter={updateCounter}
        />
      )}

      <footer>
        Status updated manually by cafeteria staff. Not a guarantee of seat or item availability.
      </footer>
    </div>
  );
}

// ========================================================================
// Student View
// ========================================================================

function StudentView({ data }) {
  if (!data) {
    return (
      <div className="card">
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>Loading status&hellip;</p>
      </div>
    );
  }

  return (
    <>
      {data.counter_state === 'closed' && (
        <div className="closed-banner">
          <h2>\u26a0 Counter Closed</h2>
          <p>The cafeteria counter is currently closed. Please check back during lunch hours.</p>
        </div>
      )}

      <div className="card">
        <h2>Time to Order</h2>
        <div className="value">{formatWait(data.order_wait)}</div>
        {data.order_wait.status === 'fresh' && (
          <div className="meta">Updated {timeAgo(data.order_wait.updated_at)}</div>
        )}
      </div>

      <div className="card">
        <h2>Pickup After Ordering</h2>
        <div className="value">{formatWait(data.pickup_wait)}</div>
        {data.pickup_wait.status === 'fresh' && (
          <div className="meta">Updated {timeAgo(data.pickup_wait.updated_at)}</div>
        )}
      </div>

      <div className="card">
        <h2>Seating</h2>
        <div className="value">{data.seating.display || '\u2014'}</div>
        {data.seating.status === 'fresh' && (
          <div className="meta">Updated {timeAgo(data.seating.updated_at)}</div>
        )}
      </div>

      <div className="card">
        <h2>Today\u2019s Menu</h2>
        {data.menu.length === 0 ? (
          <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>No menu items listed.</p>
        ) : (
          data.menu.map((item) => (
            <div key={item.item_id} className="menu-item">
              <span className="name">{item.name}</span>
              <span className={`status ${item.status}`}>{labelFor(item.status)}</span>
            </div>
          ))
        )}
      </div>
    </>
  );
}

// ========================================================================
// Staff View
// ========================================================================

function StaffView({ data, error, success, onUpdateSeating, onUpdateItem, onUpdateCounter }) {
  if (!data) {
    return (
      <div className="card">
        <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>Loading staff dashboard&hellip;</p>
      </div>
    );
  }

  const seating = data.seating || {};
  const orderWait = data.order_wait || {};
  const pickupWait = data.pickup_wait || {};
  const counterState = data.counter_state || 'open';
  const menu = data.menu || [];

  return (
    <>
      <div className="card staff-panel">
        <h2>Counter State</h2>
        <div className="counter-controls">
          <button
            onClick={() => onUpdateCounter('open')}
            className={`btn ${counterState === 'open' ? 'btn-active' : ''}`}
          >
            Open
          </button>
          <button
            onClick={() => onUpdateCounter('closed')}
            className={`btn ${counterState === 'closed' ? 'btn-active' : ''}`}
          >
            Closed
          </button>
          <div className="meta">Current: {counterState.charAt(0).toUpperCase() + counterState.slice(1)}</div>
        </div>
      </div>

      <div className="card staff-panel">
        <h2>Seating Status</h2>
        <div className="seating-controls">
          <button
            onClick={() => onUpdateSeating('not_busy')}
            className={`btn ${seating.display === 'not_busy' ? 'btn-active' : ''}`}
          >
            Not Busy
          </button>
          <button
            onClick={() => onUpdateSeating('busy')}
            className={`btn ${seating.display === 'busy' ? 'btn-active' : ''}`}
          >
            Busy
          </button>
          <div className="meta">
            {seating.status === 'fresh'
              ? `Updated ${timeAgo(seating.updated_at)}`
              : seating.status === 'stale'
                ? 'Seating not recently checked.'
                : '\u2014'}
          </div>
        </div>
      </div>

      <div className="card staff-panel">
        <h2>Today\u2019s Menu</h2>
        {menu.length === 0 ? (
          <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>No menu items listed.</p>
        ) : (
          menu.map((item) => (
            <div key={item.item_id} className="menu-item-staff">
              <span className="name">{item.name}</span>
              <select
                value={item.status}
                onChange={(e) => onUpdateItem(item.item_id, e.target.value)}
                className="status-select"
              >
                <option value="available">Available</option>
                <option value="running_low">Running low</option>
                <option value="sold_out">Sold out</option>
                <option value="not_recently_confirmed">Not recently confirmed</option>
              </select>
              <span className={`badge ${item.status}`}>{labelFor(item.status)}</span>
              <div className="meta">
                {item.updated_at ? `Updated ${timeAgo(item.updated_at)}` : 'Not yet confirmed'}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card staff-panel wait-info">
        <h2>Wait Estimates (reference)</h2>
        <div className="wait-row">
          <span className="wait-label">Order wait:</span>
          <span className={`wait-value ${orderWait.status}`}>
            {orderWait.display || 'Unavailable'}
          </span>
        </div>
        <div className="wait-row">
          <span className="wait-label">Pickup wait:</span>
          <span className={`wait-value ${pickupWait.status}`}>
            {pickupWait.display || 'Unavailable'}
          </span>
        </div>
      </div>

      {success && (
        <div className="alert alert-success">{success}</div>
      )}
      {error && (
        <div className="alert alert-error">{error}</div>
      )}
    </>
  );
}

// ========================================================================
// Shared helpers
// ========================================================================

function formatWait(signal) {
  if (signal.status === 'closed') return '\u2014';
  if (!signal.display) return (
    <span className="unavailable">
      {signal.status === 'stale' ? 'Order wait unavailable.' : 'Pickup wait unavailable.'}
    </span>
  );
  return signal.display;
}

function timeAgo(iso) {
  if (!iso) return '\u2014';
  try {
    const d = new Date(iso);
    const now = new Date();
    const seconds = Math.floor((now - d) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours} hr ago`;
  } catch {
    return '\u2014';
  }
}

function labelFor(status) {
  const labels = {
    available: 'Available',
    running_low: 'Running low',
    sold_out: 'Sold out',
    not_recently_confirmed: 'Not recently confirmed',
  };
  return labels[status] || status;
}

export default App;
