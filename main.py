
import os
import sqlite3
import hashlib
import hmac
import base64
import json
import time

from pathlib import Path
from typing import Optional
from contextlib import contextmanager

from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


# ==========================================
# 1. CONFIGURATION
# ==========================================

DB = Path(__file__).with_name("visitors.db")

ADMIN_USER = os.getenv("SVMS_ADMIN_USER", "admin")
ADMIN_PASSWORD = os.getenv("SVMS_ADMIN_PASSWORD", "Admin@123")
SECRET = os.getenv("SVMS_SECRET_KEY", "change-this-development-secret")

app = FastAPI(
    title="Smart Visitor Management System",
    version="7.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ==========================================
# 2. DATABASE CONNECTION
# ==========================================

@contextmanager
def db():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")

    try:
        yield con
        con.commit()

    except Exception:
        con.rollback()
        raise

    finally:
        con.close()


def init_db():
    with db() as c:

        # Existing tables are not overwritten.
        c.execute("""
            CREATE TABLE IF NOT EXISTS watchlist (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                phone TEXT DEFAULT '',
                reason TEXT DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)

        c.execute("""
            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                visitor_id INTEGER,
                name TEXT,
                phone TEXT,
                risk TEXT,
                reason TEXT,
                resolved INTEGER DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
        """)


init_db()


# ==========================================
# 3. PASSWORD SECURITY
# ==========================================

def hash_password(password):
    return hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        b"svms-salt-v1",
        120000
    ).hex()


def verify_password(password, stored_hash):
    return hmac.compare_digest(
        hash_password(password),
        stored_hash
    )


# ==========================================
# 4. TOKEN GENERATION
# ==========================================

def token_for(role, identity):

    payload = base64.urlsafe_b64encode(
        json.dumps({
            "role": role,
            "id": identity,
            "exp": int(time.time()) + 28800
        }).encode()
    ).decode().rstrip("=")

    signature = hmac.new(
        SECRET.encode(),
        payload.encode(),
        hashlib.sha256
    ).hexdigest()

    return payload + "." + signature


# ==========================================
# 5. AUTHENTICATION
# ==========================================

def current_user(authorization: Optional[str] = Header(None)):

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please log in")

    try:
        payload, signature = authorization[7:].split(".", 1)

        expected = hmac.new(
            SECRET.encode(),
            payload.encode(),
            hashlib.sha256
        ).hexdigest()

        if not hmac.compare_digest(signature, expected):
            raise ValueError("Invalid signature")

        data = json.loads(
            base64.urlsafe_b64decode(
                payload + "=" * ((4 - len(payload) % 4) % 4)
            )
        )

        if data["exp"] < time.time():
            raise ValueError("Expired token")

        if data.get("role") not in ("admin", "host"):
            raise ValueError("Invalid role")

        if "id" not in data:
            raise ValueError("Missing identity")

        return data

    except Exception:
        raise HTTPException(
            401,
            "Session expired. Please log in again."
        )


def admin(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access required")
    return user


def host(user=Depends(current_user)):
    if user["role"] != "host":
        raise HTTPException(403, "Host access required")
    return user


# ==========================================
# 6. REQUEST MODELS
# ==========================================

class AdminLogin(BaseModel):
    username: str
    password: str


class HostLogin(BaseModel):
    email: str
    password: str


class HostCreate(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    email: str
    password: str = Field(min_length=6)
    department: str = ""


class VisitorCreate(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    phone: str
    email: str = ""
    purpose: str
    host_email: Optional[str] = None
    host_id: Optional[int] = None
    person_to_visit: Optional[str] = None


class RejectBody(BaseModel):
    reason: str = "Not approved"


class WatchCreate(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    phone: str = ""
    reason: str = ""


# ==========================================
# 7. DATABASE HELPERS
# ==========================================

def get_host_by_id(c, host_id):
    return c.execute(
        "SELECT * FROM hosts WHERE id=?",
        (host_id,)
    ).fetchone()


def get_host_by_email(c, email):
    return c.execute(
        "SELECT * FROM hosts WHERE lower(trim(email))=lower(trim(?))",
        (email,)
    ).fetchone()


def visitor_status(row):
    return row["approval_status"] or "Pending"


def visitor_output(row):

    data = dict(row)

    data["name"] = data.get("full_name", "")
    data["full_name"] = data.get("full_name", "")
    data["status"] = data.get("approval_status") or "Pending"
    data["approval_status"] = data.get("approval_status") or "Pending"
    data["email"] = data.get("email", "")
    data["host_name"] = data.get("host_name", "")
    data["person_to_visit"] = data.get("person_to_visit", "")

    return data


def get_visitors_query(c, where="", params=()):

    sql = """
        SELECT
            v.*,
            h.full_name AS host_name
        FROM visitors v
        LEFT JOIN hosts h ON v.host_id = h.id
    """

    if where:
        sql += " WHERE " + where

    sql += " ORDER BY v.id DESC"

    rows = c.execute(sql, params).fetchall()

    return [visitor_output(row) for row in rows]


# ==========================================
# 8. HOME ROUTE
# ==========================================

@app.get("/")
def root():

    return {
        "message": "Smart Visitor Management System API is running"
    }


# ==========================================
# 9. ADMIN LOGIN
# ==========================================

@app.post("/auth/admin/login")
def admin_login(data: AdminLogin):

    if (
        data.username != ADMIN_USER
        or data.password != ADMIN_PASSWORD
    ):
        raise HTTPException(
            401,
            "Invalid administrator credentials"
        )

    return {
        "access_token": token_for("admin", data.username),
        "role": "admin",
        "name": "Administrator"
    }


# ==========================================
# 10. HOST LOGIN
# ==========================================

@app.post("/auth/host/login")
def host_login(data: HostLogin):

    with db() as c:
        user = get_host_by_email(
            c,
            data.email.strip().lower()
        )

    if not user or not user["active"]:
        raise HTTPException(
            401,
            "Invalid host email or password"
        )

    if not verify_password(data.password, user["password_hash"]):
        raise HTTPException(
            401,
            "Invalid host email or password"
        )

    return {
        "access_token": token_for("host", user["id"]),
        "role": "host",
        "name": user["full_name"],
        "full_name": user["full_name"],
        "email": user["email"]
    }


# ==========================================
# 11. CURRENT USER PROFILE
# ==========================================

@app.get("/auth/me")
def me(user=Depends(current_user)):

    if user["role"] == "admin":
        return {
            "role": "admin",
            "name": "Administrator"
        }

    with db() as c:
        result = get_host_by_id(c, user["id"])

    if not result:
        raise HTTPException(404, "Host not found")

    return {
        "role": "host",
        "name": result["full_name"],
        "full_name": result["full_name"],
        "email": result["email"],
        "department": result["department"]
    }


# ==========================================
# 12. CREATE HOST
# ==========================================

@app.post("/hosts")
def create_host(data: HostCreate, user=Depends(admin)):

    name = (data.name or data.full_name or "").strip()
    email = data.email.strip().lower()

    if not name:
        raise HTTPException(400, "Host name is required")

    if not email:
        raise HTTPException(400, "Host email is required")

    with db() as c:

        # Check duplicate email first.
        existing = c.execute(
            """
            SELECT id, full_name, email
            FROM hosts
            WHERE lower(trim(email)) = ?
            """,
            (email,)
        ).fetchone()

        if existing:
            raise HTTPException(
                409,
                "A host with this email already exists"
            )

        try:
            # IMPORTANT:
            # The existing hosts table requires created_at.
            c.execute(
                """
                INSERT INTO hosts
                (
                    full_name,
                    email,
                    password_hash,
                    department,
                    created_at
                )
                VALUES (?, ?, ?, ?, datetime('now', 'localtime'))
                """,
                (
                    name,
                    email,
                    hash_password(data.password),
                    data.department.strip()
                )
            )

        except sqlite3.IntegrityError as e:

            print("HOST DATABASE ERROR:", str(e))

            # Check whether a duplicate email caused the error.
            existing = c.execute(
                """
                SELECT id FROM hosts
                WHERE lower(trim(email)) = ?
                """,
                (email,)
            ).fetchone()

            if existing:
                raise HTTPException(
                    409,
                    "A host with this email already exists"
                )

            raise HTTPException(
                500,
                "Host account could not be created. Check backend terminal."
            )

    return {
        "message": "Host account created successfully"
    }


# ==========================================
# 13. GET ALL HOSTS
# ==========================================

@app.get("/hosts")
def get_hosts(user=Depends(admin)):

    with db() as c:
        rows = c.execute(
            """
            SELECT id, full_name, email, department, active
            FROM hosts
            ORDER BY id DESC
            """
        ).fetchall()

    result = []

    for row in rows:
        item = dict(row)
        item["name"] = item["full_name"]
        result.append(item)

    return result


# ==========================================
# 14. DEACTIVATE HOST
# ==========================================

@app.post("/hosts/{hid}/deactivate")
def deactivate_host(hid: int, user=Depends(admin)):

    with db() as c:

        cursor = c.execute(
            "UPDATE hosts SET active=0 WHERE id=?",
            (hid,)
        )

        if not cursor.rowcount:
            raise HTTPException(404, "Host not found")

    return {
        "message": "Host deactivated"
    }


# ==========================================
# 15. SECURITY ALERT DETECTION
# ==========================================

def make_alert(c, visitor):

    phone_count = c.execute(
        """
        SELECT COUNT(*)
        FROM visitors
        WHERE phone=?
        """,
        (visitor["phone"],)
    ).fetchone()[0]

    watch = c.execute(
        """
        SELECT id
        FROM watchlist
        WHERE (phone <> '' AND phone = ?)
        OR lower(full_name) = lower(?)
        """,
        (
            visitor["phone"],
            visitor["full_name"]
        )
    ).fetchone()

    reasons = []

    if phone_count >= 2:
        reasons.append(
            "Phone number used by multiple registrations"
        )

    if watch:
        reasons.append(
            "Visitor matches the security watchlist"
        )

    if reasons:

        risk = "High" if watch else "Medium"

        c.execute(
            """
            INSERT INTO alerts
            (visitor_id, name, phone, risk, reason)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                visitor["id"],
                visitor["full_name"],
                visitor["phone"],
                risk,
                "; ".join(reasons)
            )
        )


# ==========================================
# 16. REGISTER VISITOR
# ==========================================

@app.post("/visitors")
def register_visitor(data: VisitorCreate, user=Depends(admin)):

    name = (data.name or data.full_name or "").strip()

    if not name:
        raise HTTPException(400, "Visitor name is required")

    phone = data.phone.strip()
    purpose = data.purpose.strip()

    if not phone:
        raise HTTPException(400, "Visitor phone number is required")

    if not purpose:
        raise HTTPException(400, "Visitor purpose is required")

    with db() as c:

        selected_host = None

        if data.host_id is not None:
            selected_host = get_host_by_id(c, data.host_id)

        elif data.host_email:
            selected_host = get_host_by_email(
                c,
                data.host_email.strip().lower()
            )

        elif data.person_to_visit:

            person = data.person_to_visit.strip()

            selected_host = get_host_by_email(c, person)

            if not selected_host:
                selected_host = c.execute(
                    """
                    SELECT *
                    FROM hosts
                    WHERE lower(trim(full_name)) = lower(trim(?))
                    """,
                    (person,)
                ).fetchone()

        if not selected_host or not selected_host["active"]:
            raise HTTPException(
                400,
                "Select a valid active host"
            )

        cursor = c.execute(
            """
            INSERT INTO visitors
            (
                full_name,
                phone,
                purpose,
                person_to_visit,
                created_at,
                host_id,
                host_email,
                approval_status
            )
            VALUES (
                ?, ?, ?, ?,
                datetime('now', 'localtime'),
                ?, ?,
                'Pending'
            )
            """,
            (
                name,
                phone,
                purpose,
                selected_host["full_name"],
                selected_host["id"],
                selected_host["email"]
            )
        )

        visitor_id = cursor.lastrowid

        visitor = c.execute(
            "SELECT * FROM visitors WHERE id=?",
            (visitor_id,)
        ).fetchone()

        make_alert(c, visitor)

    return {
        "message": "Visitor registered and sent for host approval",
        "id": visitor_id,
        "visitor_id": visitor_id
    }


# ==========================================
# 17. GET ALL VISITORS
# ==========================================

@app.get("/visitors")
def get_visitors(user=Depends(admin)):

    with db() as c:
        return get_visitors_query(c)


# ==========================================
# 18. ADMIN DASHBOARD STATISTICS
# ==========================================

@app.get("/dashboard/stats")
def stats(user=Depends(admin)):

    with db() as c:

        def count(sql):
            return c.execute(sql).fetchone()[0]

        return {
            "total": count(
                "SELECT COUNT(*) FROM visitors"
            ),

            "pending": count(
                """
                SELECT COUNT(*) FROM visitors
                WHERE approval_status='Pending'
                """
            ),

            "inside": count(
                """
                SELECT COUNT(*) FROM visitors
                WHERE approval_status='Checked In'
                """
            ),

            "checked_out": count(
                """
                SELECT COUNT(*) FROM visitors
                WHERE approval_status='Checked Out'
                """
            ),

            "hosts": count(
                "SELECT COUNT(*) FROM hosts WHERE active=1"
            ),

            "alerts": count(
                "SELECT COUNT(*) FROM alerts WHERE resolved=0"
            )
        }


# ==========================================
# 19. HOST DASHBOARD STATISTICS
# ==========================================

@app.get("/host/dashboard/stats")
def host_stats(user=Depends(host)):

    with db() as c:

        host_row = get_host_by_id(c, user["id"])

        if not host_row:
            raise HTTPException(404, "Host not found")

        email = host_row["email"]

        return {
            "pending": c.execute(
                """
                SELECT COUNT(*)
                FROM visitors
                WHERE host_email=?
                AND approval_status='Pending'
                """,
                (email,)
            ).fetchone()[0],

            "approved": c.execute(
                """
                SELECT COUNT(*)
                FROM visitors
                WHERE host_email=?
                AND approval_status='Approved'
                """,
                (email,)
            ).fetchone()[0],

            "total": c.execute(
                """
                SELECT COUNT(*)
                FROM visitors
                WHERE host_email=?
                """,
                (email,)
            ).fetchone()[0]
        }


# ==========================================
# 20. HOST PENDING APPROVALS
# ==========================================

@app.get("/host/approvals/pending")
def pending(user=Depends(host)):

    with db() as c:

        host_row = get_host_by_id(c, user["id"])

        if not host_row:
            raise HTTPException(404, "Host not found")

        return get_visitors_query(
            c,
            """
            v.host_email=?
            AND v.approval_status='Pending'
            """,
            (host_row["email"],)
        )


# ==========================================
# 21. HOST APPROVAL HISTORY
# ==========================================

@app.get("/host/approvals/history")
def history(user=Depends(host)):

    with db() as c:

        host_row = get_host_by_id(c, user["id"])

        if not host_row:
            raise HTTPException(404, "Host not found")

        return get_visitors_query(
            c,
            """
            v.host_email=?
            AND v.approval_status<>'Pending'
            """,
            (host_row["email"],)
        )


# ==========================================
# 22. APPROVE VISITOR
# ==========================================

@app.post("/host/approvals/{vid}/approve")
def approve(vid: int, user=Depends(host)):

    with db() as c:

        host_row = get_host_by_id(c, user["id"])

        if not host_row:
            raise HTTPException(404, "Host not found")

        cursor = c.execute(
            """
            UPDATE visitors
            SET approval_status='Approved',
                approved_at=CURRENT_TIMESTAMP
            WHERE id=?
            AND host_email=?
            AND approval_status='Pending'
            """,
            (
                vid,
                host_row["email"]
            )
        )

        if not cursor.rowcount:
            raise HTTPException(
                404,
                "Pending visitor not found"
            )

    return {
        "message": "Visitor approved"
    }


# ==========================================
# 23. REJECT VISITOR
# ==========================================

@app.post("/host/approvals/{vid}/reject")
def reject(vid: int, data: RejectBody, user=Depends(host)):

    with db() as c:

        host_row = get_host_by_id(c, user["id"])

        if not host_row:
            raise HTTPException(404, "Host not found")

        cursor = c.execute(
            """
            UPDATE visitors
            SET approval_status='Rejected',
                rejection_reason=?
            WHERE id=?
            AND host_email=?
            AND approval_status='Pending'
            """,
            (
                data.reason,
                vid,
                host_row["email"]
            )
        )

        if not cursor.rowcount:
            raise HTTPException(
                404,
                "Pending visitor not found"
            )

    return {
        "message": "Visitor rejected",
        "reason": data.reason
    }


# ==========================================
# 24. VISITOR CHECK-IN
# ==========================================

@app.post("/visitors/{vid}/check-in")
def checkin(vid: int, user=Depends(admin)):

    with db() as c:

        cursor = c.execute(
            """
            UPDATE visitors
            SET approval_status='Checked In',
                check_in=CURRENT_TIMESTAMP
            WHERE id=?
            AND approval_status='Approved'
            """,
            (vid,)
        )

        if not cursor.rowcount:
            raise HTTPException(
                400,
                "Only approved visitors can check in"
            )

    return {
        "message": "Visitor checked in"
    }


# ==========================================
# 25. VISITOR CHECK-OUT
# ==========================================

@app.post("/visitors/{vid}/check-out")
def checkout(vid: int, user=Depends(admin)):

    with db() as c:

        cursor = c.execute(
            """
            UPDATE visitors
            SET approval_status='Checked Out',
                check_out=CURRENT_TIMESTAMP
            WHERE id=?
            AND approval_status='Checked In'
            """,
            (vid,)
        )

        if not cursor.rowcount:
            raise HTTPException(
                400,
                "Visitor is not currently checked in"
            )

    return {
        "message": "Visitor checked out"
    }


# ==========================================
# 26. GET WATCHLIST
# ==========================================

@app.get("/watchlist")
def watchlist(user=Depends(admin)):

    with db() as c:

        rows = c.execute(
            """
            SELECT *
            FROM watchlist
            ORDER BY id DESC
            """
        ).fetchall()

    result = []

    for row in rows:

        item = dict(row)

        item["name"] = item.get("full_name", "")
        item["full_name"] = item.get("full_name", "")

        result.append(item)

    return result


# ==========================================
# 27. ADD TO WATCHLIST
# ==========================================

@app.post("/watchlist")
def add_watch(data: WatchCreate, user=Depends(admin)):

    name = (data.full_name or data.name or "").strip()

    if not name:
        raise HTTPException(
            400,
            "Watchlist name is required"
        )

    with db() as c:

        c.execute(
            """
            INSERT INTO watchlist
            (
                full_name,
                phone,
                reason,
                created_at
            )
            VALUES (
                ?, ?, ?,
                datetime('now', 'localtime')
            )
            """,
            (
                name,
                data.phone.strip(),
                data.reason.strip()
            )
        )

    return {
        "message": "Watchlist entry added"
    }


# ==========================================
# 28. DELETE WATCHLIST ENTRY
# ==========================================

@app.delete("/watchlist/{wid}")
def del_watch(wid: int, user=Depends(admin)):

    with db() as c:

        cursor = c.execute(
            "DELETE FROM watchlist WHERE id=?",
            (wid,)
        )

        if not cursor.rowcount:
            raise HTTPException(
                404,
                "Watchlist entry not found"
            )

    return {
        "message": "Entry deleted"
    }


# ==========================================
# 29. SECURITY ALERTS
# ==========================================

@app.get("/security/alerts")
def alerts(user=Depends(admin)):

    with db() as c:

        rows = c.execute(
            """
            SELECT *
            FROM alerts
            ORDER BY resolved ASC, id DESC
            """
        ).fetchall()

    return [
        dict(row)
        for row in rows
    ]


# ==========================================
# 30. SECURITY ANALYSIS
# ==========================================

@app.get("/security/analysis")
def analysis(user=Depends(admin)):

    with db() as c:

        rows = c.execute(
            """
            SELECT risk, COUNT(*) AS count
            FROM alerts
            WHERE resolved=0
            GROUP BY risk
            """
        ).fetchall()

    return {
        "unresolved": sum(
            row["count"] for row in rows
        ),

        "by_risk": {
            row["risk"]: row["count"]
            for row in rows
        }
    }


# ==========================================
# 31. RESOLVE SECURITY ALERT
# ==========================================

@app.post("/security/alerts/{aid}/resolve")
def resolve(aid: int, user=Depends(admin)):

    with db() as c:

        cursor = c.execute(
            """
            UPDATE alerts
            SET resolved=1
            WHERE id=?
            """,
            (aid,)
        )

        if not cursor.rowcount:
            raise HTTPException(
                404,
                "Alert not found"
            )

    return {
        "message": "Alert marked as resolved"
    }
