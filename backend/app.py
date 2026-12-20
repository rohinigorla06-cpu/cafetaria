"""Smart Campus Cafeteria - Backend API (Python/Flask + SQLite)

Per the TRD: a lightweight Flask API serving the student status page
(read-only) and the authorized staff view (read + write). All state is
kept in a SQLite database for a real application feel.

Build authorization: per PRD §1 no development was authorized at the
PRD stage. This implementation proceeds on the user's explicit request
to implement per the TRD.
"""

import sqlite3
import os
from datetime import datetime, timezone

from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": ["http://localhost:5173", "http://127.0.0.1:5173"]}}, supports_credentials=True)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "data", "cafetaria.db")

WAIT_UNAVAILABLE_ORDER = "Order wait unavailable."
WAIT_UNAVAILABLE_PICKUP = "Pickup wait unavailable."
SEATING_NOT_RECENTLY = "Seating not recently checked."


@app.route("/", methods=["GET"])
def root():
    return jsonify({"status": "ok", "message": "Smart Campus Cafeteria API"})

# ---------------------------------------------------------------------------
# Database initialization
# ---------------------------------------------------------------------------

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    cur = conn.cursor()

    # Signals: order_wait, pickup_wait, seating, counter_state
    cur.execute("""
        CREATE TABLE IF NOT EXISTS signals (
            signal_id TEXT PRIMARY KEY,
            display_value TEXT,
            updated_at TEXT,
            ttl_seconds INTEGER,
            min_samples INTEGER DEFAULT 0
        )
    """)

    # Menu items
    cur.execute("""
        CREATE TABLE IF NOT EXISTS menu_items (
            item_id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'not_recently_confirmed',
            updated_at TEXT,
            ttl_seconds INTEGER DEFAULT 900
        )
    """)

    # Wait observations (pilot sampling - aggregated, no individual tracking)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS wait_observations (
            observation_id TEXT PRIMARY KEY,
            wait_type TEXT NOT NULL CHECK (wait_type IN ('order_wait', 'pickup_wait')),
            minutes REAL NOT NULL,
            recorded_at TEXT NOT NULL
        )
    """)

    # Staff audit log
    cur.execute("""
        CREATE TABLE IF NOT EXISTS staff_audit (
            event_id TEXT PRIMARY KEY,
            staff_id TEXT NOT NULL,
            action TEXT NOT NULL,
            target TEXT,
            created_at TEXT NOT NULL
        )
    """)

    # Seed signals if empty
    cur.execute("SELECT COUNT(*) FROM signals")
    if cur.fetchone()[0] == 0:
        now = datetime.now(timezone.utc).isoformat()
        cur.executemany(
            "INSERT INTO signals (signal_id, display_value, updated_at, ttl_seconds, min_samples) VALUES (?, ?, ?, ?, ?)",
            [
                ("order_wait", None, None, 900, 5),
                ("pickup_wait", None, None, 900, 5),
                ("seating", None, None, 600, 0),
                ("counter_state", "open", now, 0, 0),
            ],
        )

    # Seed menu items if empty
    cur.execute("SELECT COUNT(*) FROM menu_items")
    if cur.fetchone()[0] == 0:
        cur.executemany(
            "INSERT INTO menu_items (item_id, name, status, updated_at, ttl_seconds) VALUES (?, ?, ?, ?, ?)",
            [
                ("veg_meal_01", "Veg Meal", "not_recently_confirmed", None, 900),
                ("chicken_meal_02", "Chicken Meal", "not_recently_confirmed", None, 900),
                ("paneer_wrap_03", "Paneer Wrap", "not_recently_confirmed", None, 900),
            ],
        )

    conn.commit()
    conn.close()


init_db()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _is_stale(updated_at, ttl_seconds):
    if not updated_at or not ttl_seconds:
        return True
    try:
        updated_dt = datetime.fromisoformat(updated_at)
    except ValueError:
        return True
    age_seconds = (datetime.now(timezone.utc) - updated_dt).total_seconds()
    return age_seconds > ttl_seconds


# ---------------------------------------------------------------------------
# Routes - Public student API (read-only, no auth)
# ---------------------------------------------------------------------------

@app.route("/api/signals", methods=["GET"])
def get_signals():
    conn = get_db()
    cur = conn.cursor()

    counter_state_row = cur.execute(
        "SELECT display_value FROM signals WHERE signal_id = 'counter_state'"
    ).fetchone()
    counter_state = counter_state_row["display_value"] if counter_state_row else "open"

    signals = {}

    # Order wait
    order_wait = cur.execute(
        "SELECT * FROM signals WHERE signal_id = 'order_wait'"
    ).fetchone()
    signals["order_wait"] = _eval_wait_signal(order_wait, "order", counter_state)

    # Pickup wait
    pickup_wait = cur.execute(
        "SELECT * FROM signals WHERE signal_id = 'pickup_wait'"
    ).fetchone()
    signals["pickup_wait"] = _eval_wait_signal(pickup_wait, "pickup", counter_state)

    # Seating
    seating = cur.execute(
        "SELECT * FROM signals WHERE signal_id = 'seating'"
    ).fetchone()
    signals["seating"] = _eval_seating_signal(seating)

    # Menu
    menu_rows = cur.execute(
        "SELECT item_id, name, status, updated_at, ttl_seconds FROM menu_items"
    ).fetchall()
    menu = []
    for row in menu_rows:
        status = row["status"]
        if _is_stale(row["updated_at"], row["ttl_seconds"]) and status == "available":
            status = "not_recently_confirmed"
        menu.append({
            "item_id": row["item_id"],
            "name": row["name"],
            "status": status,
        })

    conn.close()

    return jsonify({
        "counter_state": counter_state,
        "order_wait": signals["order_wait"],
        "pickup_wait": signals["pickup_wait"],
        "seating": signals["seating"],
        "menu": menu,
        "server_time": _now_iso(),
    })


def _eval_wait_signal(row, wait_type, counter_state):
    unavailable_msg = (
        WAIT_UNAVAILABLE_ORDER if wait_type == "order" else WAIT_UNAVAILABLE_PICKUP
    )
    if counter_state == "closed":
        return {"display": None, "updated_at": None, "status": "closed"}
    if not row:
        return {"display": unavailable_msg, "updated_at": None, "status": "stale"}
    if _is_stale(row["updated_at"], row["ttl_seconds"]):
        return {"display": unavailable_msg, "updated_at": None, "status": "stale"}
    if not row["display_value"]:
        return {"display": unavailable_msg, "updated_at": None, "status": "insufficient"}
    return {
        "display": row["display_value"],
        "updated_at": row["updated_at"],
        "status": "fresh",
    }


def _eval_seating_signal(row):
    if not row:
        return {"display": SEATING_NOT_RECENTLY, "updated_at": None, "status": "stale"}
    if _is_stale(row["updated_at"], row["ttl_seconds"]):
        return {
            "display": SEATING_NOT_RECENTLY,
            "updated_at": None,
            "status": "stale",
        }
    return {
        "display": row["display_value"],
        "updated_at": row["updated_at"],
        "status": "fresh",
    }


# ---------------------------------------------------------------------------
# Routes - Staff API (authorized, write + read)
# ---------------------------------------------------------------------------

@app.route("/api/staff/seating", methods=["POST"])
def staff_seating():
    data = request.get_json(silent=True) or {}
    seating = data.get("seating")
    if seating not in ("busy", "not_busy"):
        return jsonify({"error": "Invalid seating value. Use 'busy' or 'not_busy'."}), 400

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        "UPDATE signals SET display_value = ?, updated_at = ? WHERE signal_id = 'seating'",
        (seating, _now_iso()),
    )
    conn.commit()
    updated = cur.execute(
        "SELECT * FROM signals WHERE signal_id = 'seating'"
    ).fetchone()
    conn.close()

    return jsonify({
        "seating": {
            "display": updated["display_value"],
            "updated_at": updated["updated_at"],
            "ttl_seconds": updated["ttl_seconds"],
        },
        "message": "Seating updated successfully.",
    })


@app.route("/api/staff/item/<item_id>", methods=["POST"])
def staff_item(item_id):
    data = request.get_json(silent=True) or {}
    status = data.get("status")
    valid_statuses = ("available", "running_low", "sold_out", "not_recently_confirmed")
    if status not in valid_statuses:
        return jsonify({"error": f"Invalid status. Must be one of: {', '.join(valid_statuses)}."}), 400

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        "UPDATE menu_items SET status = ?, updated_at = ? WHERE item_id = ?",
        (status, _now_iso(), item_id),
    )
    if cur.rowcount == 0:
        conn.close()
        return jsonify({"error": f"Item '{item_id}' not found."}), 404
    conn.commit()
    updated = cur.execute(
        "SELECT * FROM menu_items WHERE item_id = ?", (item_id,)
    ).fetchone()
    conn.close()

    return jsonify({
        "item": {
            "item_id": updated["item_id"],
            "name": updated["name"],
            "status": updated["status"],
            "updated_at": updated["updated_at"],
        },
        "message": "Item updated successfully.",
    })


@app.route("/api/staff/counter", methods=["POST"])
def staff_counter():
    data = request.get_json(silent=True) or {}
    state_val = data.get("state")
    if state_val not in ("open", "closed"):
        return jsonify({"error": "Invalid counter state. Use 'open' or 'closed'."}), 400

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        "UPDATE signals SET display_value = ?, updated_at = ? WHERE signal_id = 'counter_state'",
        (state_val, _now_iso()),
    )
    conn.commit()
    conn.close()

    return jsonify({
        "counter_state": state_val,
        "message": f"Counter marked {state_val}.",
    })


@app.route("/api/staff/signals", methods=["GET"])
def staff_signals():
    conn = get_db()
    cur = conn.cursor()
    signals = cur.execute("SELECT * FROM signals").fetchall()
    menu = cur.execute("SELECT * FROM menu_items").fetchall()
    conn.close()

    return jsonify({
        "counter_state": next(
            (s["display_value"] for s in signals if s["signal_id"] == "counter_state"),
            "open",
        ),
        "order_wait": {
            "display": next((s["display_value"] for s in signals if s["signal_id"] == "order_wait"), None),
            "updated_at": next((s["updated_at"] for s in signals if s["signal_id"] == "order_wait"), None),
            "ttl_seconds": next((s["ttl_seconds"] for s in signals if s["signal_id"] == "order_wait"), 900),
            "min_samples": next((s["min_samples"] for s in signals if s["signal_id"] == "order_wait"), 5),
        },
        "pickup_wait": {
            "display": next((s["display_value"] for s in signals if s["signal_id"] == "pickup_wait"), None),
            "updated_at": next((s["updated_at"] for s in signals if s["signal_id"] == "pickup_wait"), None),
            "ttl_seconds": next((s["ttl_seconds"] for s in signals if s["signal_id"] == "pickup_wait"), 900),
            "min_samples": next((s["min_samples"] for s in signals if s["signal_id"] == "pickup_wait"), 5),
        },
        "seating": {
            "display": next((s["display_value"] for s in signals if s["signal_id"] == "seating"), None),
            "updated_at": next((s["updated_at"] for s in signals if s["signal_id"] == "seating"), None),
            "ttl_seconds": next((s["ttl_seconds"] for s in signals if s["signal_id"] == "seating"), 600),
        },
        "menu": [
            {
                "item_id": m["item_id"],
                "name": m["name"],
                "status": m["status"],
                "updated_at": m["updated_at"],
                "ttl_seconds": m["ttl_seconds"],
            }
            for m in menu
        ],
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
