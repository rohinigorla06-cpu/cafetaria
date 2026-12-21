import { useState, useEffect } from 'react';

const API_BASE = '/api';

function App() {
  const [view, setView] = useState('student');
  const [studentData, setStudentData] = useState(null);
  const [staffData, setStaffData] = useState(null);
  const [staffError, setStaffError] = useState(null);
  const [staffSuccess, setStaffSuccess] = useState(null);
  const [refreshInterval, setRefreshInterval] = useState(null);

  useEffect(() => {
    // Initial fetch
    if (view === 'student') {
      fetchStudentSignals();
    } else {
      fetchStaffSignals();
    }

    // Poll every 20 seconds with visual pulse on interval change
    const id = setInterval(() => {
      if (view === 'student') {
        fetchStudentSignals();
      } else {
        fetchStaffSignals();
      }
    }, 20000);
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
      setStaffError(err instanceof Error ? err.message : 'Failed to load student data');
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
      setStaffError(err instanceof Error ? err.message : 'Failed to load staff signals');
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
      setStaffSuccess(json.message || 'Seating updated');
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to update seating');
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
      setStaffSuccess(json.message || 'Item updated');
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to update item');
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
      setStaffSuccess(json.message || 'Counter updated');
      setTimeout(() => setStaffSuccess(null), 3000);
      await fetchStaffSignals();
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to update counter');
      setTimeout(() => setStaffError(null), 5000);
    }
  }

  const toggleView = (next) => {
    setView(next);
    setStaffError(null);
    setStaffSuccess(null);
  };

  // Helper functions used in JSX return
  function formatWait(signal, waitType) {
    // waitType: 'order' or 'pickup' - determines which unavailable message to show
    if (signal && signal.status === 'closed') return '—';
    if (!signal || !signal.display) {
      return waitType === 'order'
        ? <span className="unavailable">Order wait unavailable.</span>
        : <span className="unavailable">Pickup wait unavailable.</span>;
    }
    return signal ? signal.display : '—';
  }

  function timeAgo(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      const now = new Date();
      const seconds = Math.floor((now - d) / 1000);
      if (seconds < 60) return 'just now';
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return minutes + ' min ago';
      const hours = Math.floor(minutes / 60);
      return hours + ' hr ago';
    } catch {
      return '—';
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

  // Student view component
  function StudentView({ data }) {
    if (!data) {
      return (
        <div className="card loading">
          <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>Loading status&hellip;</p>
        </div>
      );
    }

    // Check if counter is closed - per TRD §6, closed counter suppresses all waits
    const isCounterClosed = data.counter_state === 'closed';

    return (
      <>
        {isCounterClosed && (
          <div className="closed-banner">
            <h2>☠ Counter Closed</h2>
            <p>The cafeteria counter is currently closed. Please check back during lunch hours.</p>
          </div>
        )}

        <div className="student-content">
          {/* Order Wait Card - red accent */}
          <div className="card order">
            <h2>Time to Order</h2>
            <div className="value">{formatWait(data.order_wait, 'order')}</div>
            {data.order_wait.status === 'fresh' && (
              <div className="meta">Updated {timeAgo(data.order_wait.updated_at)}</div>
            )}
          </div>

          {/* Pickup Wait Card - orange accent */}
          <div className="card pickup">
            <h2>Pickup After Ordering</h2>
            <div className="value">{formatWait(data.pickup_wait, 'pickup')}</div>
            {data.pickup_wait.status === 'fresh' && (
              <div className="meta">Updated {timeAgo(data.pickup_wait.updated_at)}</div>
            )}
          </div>

          {/* Seating Card - green accent */}
          <div className="card seating">
            <h2>Seating</h2>
            <div className="value">{data.seating.display || '—'}</div>
            {data.seating.status === 'fresh' && (
              <div className="meta">Updated {timeAgo(data.seating.updated_at)}</div>
            )}
          </div>

          {/* Today's Menu Card - red accents */}
          <div className="card menu">
            <h2>Today's Menu</h2>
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
        </div>
      </>
    );
  }

  // Staff view component
  function StaffView({ data, error, success, onUpdateSeating, onUpdateItem, onUpdateCounter }) {
    if (!data) {
      return (
        <div className="card loading">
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
        <div className="staff-header">
          <h2>Staff Controls</h2>
          <p>Real-time cafeteria status</p>
        </div>

        {/* Counter Panel */}
        <div className="staff-panel counter-panel">
          <h3>Counter State</h3>
          <div className="counter-controls">
            <button
              onClick={() => onUpdateCounter('open')}
              className={counterState === 'open' ? 'btn-primary' : 'btn-secondary'}
              title="Open counter"
            >
              Open
            </button>
            <button
              onClick={() => onUpdateCounter('closed')}
              className={counterState === 'closed' ? 'btn-primary' : 'btn-secondary'}
              title="Close counter"
            >
              Closed
            </button>
          </div>
          <div className="meta">
            Current: {counterState.charAt(0).toUpperCase() + counterState.slice(1)}
          </div>
        </div>

        {/* Seating Panel */}
        <div className="staff-panel seating-panel">
          <h3>Seating Status</h3>
          <div className="seating-controls">
            <button
              onClick={() => onUpdateSeating('not_busy')}
              className={seating.display === 'not_busy' ? 'btn-busy' : 'btn-not-busy'}
              title="Not busy"
            >
              Not Busy
            </button>
            <button
              onClick={() => onUpdateSeating('busy')}
              className={seating.display === 'busy' ? 'btn-busy' : 'btn-not-busy'}
              title="Busy"
            >
              Busy
            </button>
          </div>
          <div className="meta">
            {seating.status === 'fresh'
              ? 'Updated ' + timeAgo(seating.updated_at)
              : seating.status === 'stale'
                ? 'Seating not recently checked.'
                : '—'}
          </div>
        </div>

        {/* Menu Panel */}
        <div className="staff-panel menu-panel">
          <h3>Today's Menu</h3>
          {menu.length === 0 ? (
            <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>No menu items listed.</p>
          ) : (
            menu.map((item) => (
              <div key={item.item_id} className="menu-row">
                <span className="cell item-name">{item.name}</span>
                <select
                  value={item.status}
                  onChange={(e) => onUpdateItem(item.item_id, e.target.value)}
                  className="select-status"
                >
                  <option value="available">Available</option>
                  <option value="running_low">Running low</option>
                  <option value="sold_out">Sold out</option>
                  <option value="not_recently_confirmed">Not recently confirmed</option>
                </select>
                <span className={`badge ${item.status}`}>{labelFor(item.status)}</span>
                <span className="cell update-time">
                  {item.updated_at ? 'Updated ' + timeAgo(item.updated_at) : 'Not yet confirmed'}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Wait Estimates Summary */}
        <div className="staff-panel wait-info">
          <h3>Wait Estimates</h3>
          <div className="wait-summary">
            <span className="wait-item">
              Order wait:
              <span className={`wait-val ${orderWait.status}`}>
                {orderWait.display || 'Unavailable'}
              </span>
            </span>
            <span className="wait-item">
              Pickup wait:
              <span className={`wait-val ${pickupWait.status}`}>
                {pickupWait.display || 'Unavailable'}
              </span>
            </span>
          </div>
        </div>

        {staffSuccess && (
          <div className="alert success">{staffSuccess}</div>
        )}
        {staffError && (
          <div className="alert error">{staffError}</div>
        )}
      </>
    );
  }

  return (
    <div className="app">
      {/* Warm header with gradient and active tab indicator */}
      <header className="header">
        <div className="header-logo">Smart Campus Cafeteria</div>
        <div className="header-content">
          <h1>Cafeteria Status Dashboard</h1>
          <div className="view-switch">
            {/* Student Tab */}
            <button
              onClick={() => toggleView('student')}
              className={view === 'student' ? 'tab-btn active' : 'tab-btn'}
              style={{ background: view === 'student' ? 'rgba(220, 38, 38, 0.15)' : 'transparent', color: view === 'student' ? '#dc2626' : '#6b7280' }}
            >
              Student View
            </button>
            {/* Staff Tab */}
            <button
              onClick={() => toggleView('staff')}
              className={view === 'staff' ? 'tab-btn active' : 'tab-btn'}
              style={{ background: view === 'staff' ? 'rgba(59, 130, 246, 0.15)' : 'transparent', color: view === 'staff' ? '#3b82f6' : '#6b7280' }}
            >
              Staff View
            </button>
          </div>
          <div className="header-badge">
            {view === 'student' ? 'Student' : 'Staff'}
          </div>
        </div>
      </header>

      {/* Dynamic content based on view */}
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

      {/* Footer with auto-refresh indicator */}
      <footer>
        Status updated manually by cafeteria staff.{' '}
        {view === 'student'
          ? 'Student page refreshes automatically every 20 seconds.'
          : 'Staff dashboard refreshes automatically every 20 seconds.'}
      </footer>
    </div>
  );
}

export default App;