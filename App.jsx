import React, { useState, useEffect, useCallback } from "react";
import "./App.css";

// =====================================================
// 1. CONFIGURATION
// =====================================================

const API = "/api";

const getSavedToken = () => localStorage.getItem("token") || "";
const getSavedRole = () => localStorage.getItem("role") || "";

const icons = {
  dashboard: "▦",
  visitors: "👥",
  register: "➕",
  hosts: "🏢",
  alerts: "🚨",
  watchlist: "🔎",
  approvals: "📋",
  history: "📚",
  logout: "↪",
};

// =====================================================
// 2. API HELPER — CORRECTED
// =====================================================

async function apiRequest(path, options = {}, token = getSavedToken()) {
  // Only actual login requests should bypass authentication.
  const isLoginRequest =
    path === "/auth/admin/login" ||
    path === "/auth/host/login";

  // All other requests must use the saved authentication token.
  const activeToken = isLoginRequest
    ? ""
    : (token || getSavedToken());

  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...options.headers,
  };

  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  } else {
    delete headers.Authorization;
  }

  let response;

  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers,
    });
  } catch (err) {
    console.error("API connection error:", err);

    throw new Error(
      "Could not reach the backend through the Vite proxy. Check that the backend is running on port 8000 and the Vite proxy is configured."
    );
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      result.detail || result.message || `Request failed (${response.status})`
    );

    error.status = response.status;
    throw error;
  }

  return result;
}

const post = (path, data = {}) =>
  apiRequest(
    path,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    path.startsWith("/auth/") ? "" : getSavedToken()
  );

const get = (path) => apiRequest(path);

const remove = (path) =>
  apiRequest(path, { method: "DELETE" });

// =====================================================
// 3. COMMON COMPONENTS
// =====================================================

function Notification({ message, type = "info", onClose }) {
  if (!message) return null;

  return (
    <div className={`notification ${type}`}>
      <span>{message}</span>

      {onClose && (
        <button
          onClick={onClose}
          style={{
            float: "right",
            border: "none",
            background: "transparent",
            fontSize: 17,
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function StatCard({ icon, title, value, color = "blue" }) {
  return (
    <div className={`stat-card ${color}`}>
      <div className="stat-top">
        <p>{title}</p>
        <div className="stat-icon">{icon}</div>
      </div>

      <h2>{value ?? 0}</h2>
      <p>{title}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  const value = String(status || "Unknown");

  return (
    <span className={`status-badge ${value.toLowerCase()}`}>
      {value}
    </span>
  );
}

function RiskBadge({ level }) {
  const value = String(level || "Low");

  return (
    <span className={`risk-badge ${value}`}>
      {value} Risk
    </span>
  );
}

function Loading() {
  return (
    <div className="loading">
      <div className="spinner" />
    </div>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="empty-state">
      <div style={{ fontSize: 35 }}>📭</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

// =====================================================
// 4. LOGIN PAGE
// =====================================================

function LoginPage({ onLogin }) {
  const [role, setRole] = useState("admin");
  const [username, setUsername] = useState("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const endpoint =
        role === "admin"
          ? "/auth/admin/login"
          : "/auth/host/login";

      const payload =
        role === "admin"
          ? { username: username.trim(), password }
          : { email: email.trim().toLowerCase(), password };

      const result = await post(endpoint, payload);

      if (!result.access_token || !result.role) {
        throw new Error(
          "Login response is missing authentication details."
        );
      }

      localStorage.setItem("token", result.access_token);
      localStorage.setItem("role", result.role);

      onLogin(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">🛡️</div>

        <h1>SmartVisitor</h1>
        <p>Intelligent Visitor Management & Security System</p>

        <div className="filter-tabs">
          <button
            type="button"
            className={role === "admin" ? "active" : ""}
            onClick={() => {
              setRole("admin");
              setError("");
            }}
          >
            Administrator
          </button>

          <button
            type="button"
            className={role === "host" ? "active" : ""}
            onClick={() => {
              setRole("host");
              setError("");
            }}
          >
            Host Login
          </button>
        </div>

        <h2>
          {role === "admin" ? "Administrator Login" : "Host Login"}
        </h2>

        <Notification message={error} type="error" />

        <form onSubmit={handleLogin}>
          {role === "admin" ? (
            <div className="form-group">
              <label>Administrator Username</label>

              <input
                type="text"
                placeholder="Enter administrator username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
          ) : (
            <div className="form-group">
              <label>Host Email Address</label>

              <input
                type="email"
                placeholder="Enter registered host email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          )}

          <div className="form-group">
            <label>Password</label>

            <input
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            className="primary-button"
            type="submit"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In →"}
          </button>
        </form>

        <p style={{ marginTop: 24, marginBottom: 0 }}>
          Secure Visitor Management System
        </p>
      </div>
    </div>
  );
}

// =====================================================
// 5. SIDEBAR
// =====================================================

function Sidebar({ role, activeTab, setActiveTab, onLogout }) {
  const adminMenu = [
    { id: "dashboard", label: "Dashboard", icon: icons.dashboard },
    { id: "visitors", label: "Visitors", icon: icons.visitors },
    { id: "register", label: "Register Visitor", icon: icons.register },
    { id: "hosts", label: "Host Management", icon: icons.hosts },
    { id: "alerts", label: "Security Alerts", icon: icons.alerts },
    { id: "watchlist", label: "Watchlist", icon: icons.watchlist },
  ];

  const hostMenu = [
    { id: "dashboard", label: "Dashboard", icon: icons.dashboard },
    { id: "pending", label: "Pending Approvals", icon: icons.approvals },
    { id: "history", label: "Approval History", icon: icons.history },
  ];

  const menu = role === "admin" ? adminMenu : hostMenu;

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">🛡️</div>

        <div>
          <h1>SmartVisitor</h1>
          <p>Management System</p>
        </div>
      </div>

      <div className="sidebar-title">MAIN MENU</div>

      <nav>
        {menu.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${
              activeTab === item.id ? "active" : ""
            }`}
            onClick={() => setActiveTab(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <p>
          <span style={{ color: "#36d99b" }}>●</span>{" "}
          System Connected
        </p>

        <p>
          {role === "admin" ? "Administrator" : "Host Account"}
        </p>

        <button className="nav-item" onClick={onLogout}>
          <span className="nav-icon">↪</span>
          Sign Out
        </button>
      </div>
    </aside>
  );
}

// =====================================================
// 6. TOP BAR
// =====================================================

function Topbar({ title, role, user }) {
  return (
    <header className="topbar">
      <div className="topbar-label">{title}</div>

      <div className="topbar-right">
        <span>🛡️ Secure System</span>

        <span>
          {role === "admin"
            ? "Administrator"
            : user?.full_name || "Host"}
        </span>
      </div>
    </header>
  );
}

// =====================================================
// 7. ADMIN DASHBOARD
// =====================================================

function AdminDashboard({ visitors, alerts, hosts, onNavigate }) {
  const total = visitors.length;

  const approved = visitors.filter(
    (v) => v.approval_status === "Approved"
  ).length;

  const pending = visitors.filter(
    (v) => v.approval_status === "Pending"
  ).length;

  const rejected = visitors.filter(
    (v) => v.approval_status === "Rejected"
  ).length;

  const activeAlerts = alerts.filter(
    (a) => a.status === "Active"
  );

  const checkedIn = visitors.filter(
    (v) => v.check_in && !v.check_out
  ).length;

  const highRisk = activeAlerts.filter(
    (a) => a.risk_level === "High"
  ).length;

  return (
    <>
      <div className="welcome-section">
        <h1>Welcome to SmartVisitor 🛡️</h1>

        <p>
          Monitor visitors, manage hosts and maintain organizational
          security from one intelligent dashboard.
        </p>
      </div>

      <div className="stats-grid">
        <StatCard icon="👥" title="Total Visitors" value={total} color="blue" />
        <StatCard icon="✅" title="Approved Visitors" value={approved} color="green" />
        <StatCard icon="⏳" title="Pending Approvals" value={pending} color="orange" />
        <StatCard icon="🚨" title="Active Alerts" value={activeAlerts.length} color="red" />
        <StatCard icon="🏢" title="Registered Hosts" value={hosts.length} color="purple" />
        <StatCard icon="🚪" title="Currently Inside" value={checkedIn} color="blue" />
        <StatCard icon="⚠️" title="High Risk" value={highRisk} color="red" />
        <StatCard icon="❌" title="Rejected Requests" value={rejected} color="orange" />
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Recent Visitors</h2>
            <p>Latest visitor registration records</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => onNavigate("visitors")}
          >
            View All →
          </button>
        </div>

        {visitors.length === 0 ? (
          <EmptyState
            title="No visitors registered"
            description="New visitor registrations will appear here."
          />
        ) : (
          <VisitorTable visitors={visitors.slice(0, 5)} compact />
        )}
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Recent Security Alerts</h2>
            <p>Security monitoring overview</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => onNavigate("alerts")}
          >
            View Alerts →
          </button>
        </div>

        {activeAlerts.length === 0 ? (
          <EmptyState
            title="No active security alerts"
            description="No suspicious registration patterns are currently detected."
          />
        ) : (
          <AlertTable alerts={activeAlerts.slice(0, 5)} compact />
        )}
      </div>
    </>
  );
}

// =====================================================
// 8. VISITOR TABLE
// =====================================================

function VisitorTable({
  visitors,
  compact = false,
  onCheckIn,
  onCheckOut,
}) {
  if (!visitors.length) {
    return (
      <EmptyState
        title="No visitor records"
        description="Visitor records will appear here."
      />
    );
  }

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Visitor Name</th>
            <th>Phone</th>
            <th>Purpose</th>
            <th>Person to Visit</th>
            <th>Host</th>
            <th>Approval</th>
            {!compact && <th>Check In</th>}
            {!compact && <th>Check Out</th>}
            {!compact && <th>Actions</th>}
          </tr>
        </thead>

        <tbody>
          {visitors.map((v) => (
            <tr key={v.id}>
              <td>#{v.id}</td>
              <td><strong>{v.full_name}</strong></td>
              <td>{v.phone}</td>
              <td>{v.purpose}</td>
              <td>{v.person_to_visit}</td>
              <td>{v.host_name || v.host_email || "—"}</td>
              <td>
                <StatusBadge status={v.approval_status} />
              </td>

              {!compact && (
                <>
                  <td>
                    {v.check_in
                      ? new Date(v.check_in).toLocaleString()
                      : "—"}
                  </td>

                  <td>
                    {v.check_out
                      ? new Date(v.check_out).toLocaleString()
                      : "—"}
                  </td>

                  <td>
                    {v.approval_status === "Approved" && !v.check_in && (
                      <button
                        className="checkin-button"
                        onClick={() => onCheckIn(v.id)}
                      >
                        Check In
                      </button>
                    )}

                    {v.check_in && !v.check_out && (
                      <button
                        className="checkout-button"
                        onClick={() => onCheckOut(v.id)}
                      >
                        Check Out
                      </button>
                    )}

                    {v.check_out && (
                      <span style={{ color: "#16a779" }}>
                        Completed
                      </span>
                    )}

                    {v.approval_status !== "Approved" && (
                      <span>Not eligible</span>
                    )}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =====================================================
// 9. VISITORS PAGE
// =====================================================

function VisitorsPage({ visitors, onCheckIn, onCheckOut }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const filtered = visitors.filter((v) => {
    const term = search.toLowerCase();

    const matchesSearch =
      String(v.full_name || "").toLowerCase().includes(term) ||
      String(v.phone || "").includes(term) ||
      String(v.person_to_visit || "").toLowerCase().includes(term);

    const matchesFilter =
      filter === "All" || v.approval_status === filter;

    return matchesSearch && matchesFilter;
  });

  return (
    <div className="content-card">
      <div className="section-header">
        <div>
          <h2>Visitor Management</h2>
          <p>View and manage all registered visitors</p>
        </div>
      </div>

      <div className="visitor-toolbar">
        <input
          type="search"
          placeholder="Search name, phone or host..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="All">All Visitors</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      <VisitorTable
        visitors={filtered}
        onCheckIn={onCheckIn}
        onCheckOut={onCheckOut}
      />
    </div>
  );
}

// =====================================================
// 10. REGISTER VISITOR
// =====================================================

function RegisterVisitorPage({ hosts, onSuccess }) {
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    purpose: "",
    person_to_visit: "",
    host_email: "",
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const update = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const submit = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const result = await post("/visitors", form);

      setMessage(
        `${result.message || "Visitor registered successfully."} Visitor ID: ${
          result.visitor_id ?? "—"
        }`
      );

      setForm({
        full_name: "",
        phone: "",
        purpose: "",
        person_to_visit: "",
        host_email: "",
      });

      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="registration-card">
      <h2>📝 Register New Visitor</h2>
      <p>
        Enter visitor details and select the host responsible for approval.
      </p>

      <Notification message={message} type="success" />
      <Notification message={error} type="error" />

      <form onSubmit={submit} className="visitor-form">
        <div className="form-grid">
          <div className="form-group">
            <label>Visitor Full Name *</label>
            <input
              name="full_name"
              value={form.full_name}
              onChange={update}
              placeholder="Enter visitor name"
              minLength={2}
              required
            />
          </div>

          <div className="form-group">
            <label>Phone Number *</label>
            <input
              name="phone"
              value={form.phone}
              onChange={update}
              placeholder="Enter phone number"
              minLength={10}
              maxLength={15}
              required
            />
          </div>

          <div className="form-group">
            <label>Purpose of Visit *</label>
            <input
              name="purpose"
              value={form.purpose}
              onChange={update}
              placeholder="Meeting, Interview, Delivery..."
              required
            />
          </div>

          <div className="form-group">
            <label>Person to Visit *</label>
            <input
              name="person_to_visit"
              value={form.person_to_visit}
              onChange={update}
              placeholder="Enter employee name"
              required
            />
          </div>

          <div className="form-group">
            <label>Assign Host *</label>
            <select
              name="host_email"
              value={form.host_email}
              onChange={update}
              required
            >
              <option value="">Select a host</option>

              {hosts
                .filter((h) => h.active)
                .map((host) => (
                  <option key={host.id} value={host.email}>
                    {host.full_name} — {host.department}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          className="primary-button"
          disabled={loading}
        >
          {loading ? "Registering..." : "Register Visitor →"}
        </button>
      </form>
    </div>
  );
}

// =====================================================
// 11. HOST MANAGEMENT
// =====================================================

function HostManagementPage({ hosts, onRefresh }) {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    department: "",
  });

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const createHost = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");
    setMessage("");

    try {
      const result = await post("/hosts", {
        ...form,
        email: form.email.trim().toLowerCase(),
        full_name: form.full_name.trim(),
      });

      setMessage(
        `${result.message || "Host created successfully."}${
          result.host_id ? ` Host ID: ${result.host_id}` : ""
        }`
      );

      setForm({
        full_name: "",
        email: "",
        password: "",
        department: "",
      });

      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const deactivate = async (id, name) => {
    if (!window.confirm(`Deactivate host ${name}?`)) return;

    try {
      const result = await post(`/hosts/${id}/deactivate`);
      setMessage(result.message);
      setError("");
      onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="registration-card">
        <h2>🏢 Create New Host Account</h2>
        <p>
          Administrators can create host accounts and provide login credentials.
        </p>

        <Notification message={message} type="success" />
        <Notification message={error} type="error" />

        <form onSubmit={createHost}>
          <div className="form-grid">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                value={form.full_name}
                onChange={(e) =>
                  setForm({ ...form, full_name: e.target.value })
                }
                placeholder="Host full name"
                minLength={2}
                required
              />
            </div>

            <div className="form-group">
              <label>Email Address *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm({ ...form, email: e.target.value })
                }
                placeholder="host@company.com"
                required
              />
            </div>

            <div className="form-group">
              <label>Password *</label>
              <input
                type="password"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                placeholder="Minimum 8 characters"
                minLength={8}
                required
              />
            </div>

            <div className="form-group">
              <label>Department *</label>
              <input
                value={form.department}
                onChange={(e) =>
                  setForm({ ...form, department: e.target.value })
                }
                placeholder="HR, IT, Finance..."
                minLength={2}
                required
              />
            </div>
          </div>

          <button
            className="primary-button"
            type="submit"
            disabled={loading}
          >
            {loading ? "Creating..." : "+ Create Host"}
          </button>
        </form>
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Registered Hosts</h2>
            <p>Manage organization host accounts</p>
          </div>
        </div>

        {hosts.length === 0 ? (
          <EmptyState
            title="No hosts available"
            description="Create a host account to start assigning visitors."
          />
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {hosts.map((h) => (
                  <tr key={h.id}>
                    <td>#{h.id}</td>
                    <td><strong>{h.full_name}</strong></td>
                    <td>{h.email}</td>
                    <td>{h.department}</td>
                    <td>
                      <StatusBadge
                        status={h.active ? "Active" : "Inactive"}
                      />
                    </td>
                    <td>
                      {h.active ? (
                        <button
                          className="danger-button"
                          onClick={() => deactivate(h.id, h.full_name)}
                        >
                          Deactivate
                        </button>
                      ) : (
                        <span>Inactive</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// =====================================================
// 12. SECURITY ALERT TABLE
// =====================================================

function AlertTable({ alerts, onResolve, compact = false }) {
  if (!alerts.length) {
    return (
      <EmptyState
        title="No security alerts"
        description="The system has not detected any suspicious registration patterns."
      />
    );
  }

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>Alert ID</th>
            <th>Visitor</th>
            <th>Phone</th>
            <th>Risk Score</th>
            <th>Risk Level</th>
            <th>Reason</th>
            <th>Status</th>
            {!compact && <th>Action</th>}
          </tr>
        </thead>

        <tbody>
          {alerts.map((a) => (
            <tr key={a.id}>
              <td>#{a.id}</td>
              <td><strong>{a.visitor_name}</strong></td>
              <td>{a.phone}</td>
              <td><strong>{a.risk_score}/100</strong></td>
              <td><RiskBadge level={a.risk_level} /></td>
              <td>{a.reasons}</td>
              <td><StatusBadge status={a.status} /></td>

              {!compact && (
                <td>
                  {a.status === "Active" ? (
                    <button
                      className="resolve-button"
                      onClick={() => onResolve(a.id)}
                    >
                      Resolve
                    </button>
                  ) : (
                    <span style={{ color: "#16a779" }}>Resolved</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =====================================================
// 13. SECURITY ALERTS PAGE
// =====================================================

function SecurityPage({ alerts, onResolve, onRefresh }) {
  const active = alerts.filter((a) => a.status === "Active");

  const high = active.filter((a) => a.risk_level === "High").length;
  const medium = active.filter((a) => a.risk_level === "Medium").length;
  const low = active.filter((a) => a.risk_level === "Low").length;

  const [filter, setFilter] = useState("All");

  const filtered = alerts.filter((a) => {
    if (filter === "All") return true;
    if (filter === "Active") return a.status === "Active";
    if (filter === "Resolved") return a.status === "Resolved";
    return a.risk_level === filter;
  });

  return (
    <>
      <div className="welcome-section">
        <h1>🚨 Security Monitoring Center</h1>
        <p>
          Monitor suspicious registrations, risk scores and security incidents.
        </p>
      </div>

      <div className="alert-summary">
        <div>
          <h3 className="high">{high}</h3>
          <p>High Risk Alerts</p>
        </div>

        <div>
          <h3 className="medium">{medium}</h3>
          <p>Medium Risk Alerts</p>
        </div>

        <div>
          <h3 className="low">{low}</h3>
          <p>Low Risk Alerts</p>
        </div>
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Security Alerts</h2>
            <p>Detected security incidents and their resolution status</p>
          </div>

          <button className="refresh-button" onClick={onRefresh}>
            ↻ Refresh
          </button>
        </div>

        <div className="filter-tabs">
          {["All", "Active", "Resolved", "High", "Medium", "Low"].map((f) => (
            <button
              key={f}
              className={filter === f ? "active" : ""}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>

        <AlertTable
          alerts={filtered}
          onResolve={onResolve}
        />
      </div>
    </>
  );
}

// =====================================================
// 14. WATCHLIST MANAGEMENT
// =====================================================

function WatchlistPage({ entries, onRefresh }) {
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    reason: "",
  });

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const addEntry = async (e) => {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const result = await post("/watchlist", form);

      setMessage(result.message);

      setForm({
        full_name: "",
        phone: "",
        reason: "",
      });

      onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm("Delete this watchlist entry?")) return;

    try {
      const result = await remove(`/watchlist/${id}`);
      setMessage(result.message);
      setError("");
      onRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="registration-card">
        <h2>🔎 Add to Security Watchlist</h2>
        <p>
          Add a name or phone number for future security verification.
        </p>

        <Notification message={message} type="success" />
        <Notification message={error} type="error" />

        <form onSubmit={addEntry}>
          <div className="form-grid">
            <div className="form-group">
              <label>Full Name</label>
              <input
                value={form.full_name}
                onChange={(e) =>
                  setForm({ ...form, full_name: e.target.value })
                }
                placeholder="Enter name"
              />
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <input
                value={form.phone}
                onChange={(e) =>
                  setForm({ ...form, phone: e.target.value })
                }
                placeholder="Enter phone number"
                maxLength={15}
              />
            </div>

            <div className="form-group">
              <label>Reason *</label>
              <textarea
                value={form.reason}
                onChange={(e) =>
                  setForm({ ...form, reason: e.target.value })
                }
                placeholder="Explain why this entry needs verification"
                minLength={2}
                required
              />
            </div>
          </div>

          <button
            className="primary-button"
            disabled={loading}
            type="submit"
          >
            {loading ? "Adding..." : "+ Add to Watchlist"}
          </button>
        </form>
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Watchlist Records</h2>
            <p>Stored security verification records</p>
          </div>
        </div>

        {entries.length === 0 ? (
          <EmptyState
            title="Watchlist is empty"
            description="Added watchlist records will appear here."
          />
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Reason</th>
                  <th>Created At</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>#{entry.id}</td>
                    <td>{entry.full_name || "—"}</td>
                    <td>{entry.phone || "—"}</td>
                    <td>{entry.reason}</td>
                    <td>
                      {entry.created_at
                        ? new Date(entry.created_at).toLocaleString()
                        : "—"}
                    </td>
                    <td>
                      <button
                        className="reject-button"
                        onClick={() => deleteEntry(entry.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// =====================================================
// 15. HOST DASHBOARD
// =====================================================

function HostDashboard({ user, stats, pending, history, onNavigate }) {
  return (
    <>
      <div className="welcome-section">
        <h1>Welcome, {user?.full_name || "Host"} 👋</h1>
        <p>
          Manage your visitor requests, approve appointments and review
          previous decisions.
        </p>
      </div>

      <div className="host-profile">
        <div className="host-avatar">
          {user?.full_name?.charAt(0)?.toUpperCase() || "H"}
        </div>

        <div>
          <h3>{user?.full_name || "Host Account"}</h3>
          <p>{user?.email}</p>
          <p>{user?.department}</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard icon="⏳" title="Pending Requests" value={stats.pending} color="orange" />
        <StatCard icon="✅" title="Approved" value={stats.approved} color="green" />
        <StatCard icon="❌" title="Rejected" value={stats.rejected} color="red" />
        <StatCard
          icon="📋"
          title="Total Processed"
          value={stats.approved + stats.rejected}
          color="purple"
        />
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Pending Visitor Requests</h2>
            <p>Visitor requests awaiting your decision</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => onNavigate("pending")}
          >
            View Requests →
          </button>
        </div>

        <ApprovalTable
          visitors={pending.slice(0, 5)}
          onApprove={() => {}}
          onReject={() => {}}
          compact
        />
      </div>

      <div className="content-card">
        <div className="section-header">
          <div>
            <h2>Recent Approval History</h2>
            <p>Previously processed visitor requests</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => onNavigate("history")}
          >
            View History →
          </button>
        </div>

        <ApprovalHistoryTable visitors={history.slice(0, 5)} />
      </div>
    </>
  );
}

// =====================================================
// 16. HOST APPROVAL TABLE
// =====================================================

function ApprovalTable({
  visitors,
  onApprove,
  onReject,
  compact = false,
}) {
  if (!visitors.length) {
    return (
      <EmptyState
        title="No pending approvals"
        description="New visitor requests assigned to you will appear here."
      />
    );
  }

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Visitor</th>
            <th>Phone</th>
            <th>Purpose</th>
            <th>Person to Visit</th>
            <th>Status</th>
            {!compact && <th>Action</th>}
          </tr>
        </thead>

        <tbody>
          {visitors.map((v) => (
            <tr key={v.id}>
              <td>#{v.id}</td>
              <td><strong>{v.full_name}</strong></td>
              <td>{v.phone}</td>
              <td>{v.purpose}</td>
              <td>{v.person_to_visit}</td>
              <td><StatusBadge status={v.approval_status} /></td>

              {!compact && (
                <td>
                  <div style={{ display: "flex", gap: 7 }}>
                    <button
                      className="approve-button"
                      onClick={() => onApprove(v.id)}
                    >
                      Approve
                    </button>

                    <button
                      className="reject-button"
                      onClick={() => onReject(v.id)}
                    >
                      Reject
                    </button>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =====================================================
// 17. HOST APPROVAL HISTORY
// =====================================================

function ApprovalHistoryTable({ visitors }) {
  if (!visitors.length) {
    return (
      <EmptyState
        title="No approval history"
        description="Approved and rejected visitor requests will appear here."
      />
    );
  }

  return (
    <div className="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Visitor Name</th>
            <th>Phone</th>
            <th>Purpose</th>
            <th>Status</th>
            <th>Rejection Reason</th>
          </tr>
        </thead>

        <tbody>
          {visitors.map((v) => (
            <tr key={v.id}>
              <td>#{v.id}</td>
              <td><strong>{v.full_name}</strong></td>
              <td>{v.phone}</td>
              <td>{v.purpose}</td>
              <td><StatusBadge status={v.approval_status} /></td>
              <td>{v.rejection_reason || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =====================================================
// 18. HOST PENDING APPROVAL PAGE
// =====================================================

function PendingApprovalsPage({ visitors, onApprove, onReject }) {
  return (
    <div className="content-card">
      <div className="section-header">
        <div>
          <h2>📋 Pending Visitor Approvals</h2>
          <p>Review visitor requests and make approval decisions</p>
        </div>
      </div>

      <ApprovalTable
        visitors={visitors}
        onApprove={onApprove}
        onReject={onReject}
      />
    </div>
  );
}

// =====================================================
// 19. HOST HISTORY PAGE
// =====================================================

function HistoryPage({ visitors }) {
  return (
    <div className="content-card">
      <div className="section-header">
        <div>
          <h2>📚 Approval History</h2>
          <p>Previously approved and rejected visitor requests</p>
        </div>
      </div>

      <ApprovalHistoryTable visitors={visitors} />
    </div>
  );
}

// =====================================================
// 20. MAIN APPLICATION
// =====================================================

export default function App() {
  const [token, setToken] = useState(getSavedToken);
  const [role, setRole] = useState(getSavedRole);

  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("dashboard");

  const [visitors, setVisitors] = useState([]);
  const [hosts, setHosts] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [watchlist, setWatchlist] = useState([]);

  const [pending, setPending] = useState([]);
  const [history, setHistory] = useState([]);

  const [hostStats, setHostStats] = useState({
    pending: 0,
    approved: 0,
    rejected: 0,
  });

  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // ---------------------------------------------------
  // 20.1 LOGIN SUCCESS
  // ---------------------------------------------------

  const handleLogin = (result) => {
    if (!result?.access_token || !result?.role) {
      throw new Error(
        "Login response is missing the access token or role."
      );
    }

    localStorage.setItem("token", result.access_token);
    localStorage.setItem("role", result.role);

    setToken(result.access_token);
    setRole(result.role);

    if (result.role === "host") {
      setUser(result.host || null);
    } else {
      setUser({
        full_name: "Administrator",
        email: result.username || "admin",
      });
    }

    setPageError("");
    setActiveTab("dashboard");
    setRefreshKey((previous) => previous + 1);
  };

  // ---------------------------------------------------
  // 20.2 LOGOUT
  // ---------------------------------------------------

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");

    setToken("");
    setRole("");
    setUser(null);

    setVisitors([]);
    setHosts([]);
    setAlerts([]);
    setWatchlist([]);
    setPending([]);
    setHistory([]);

    setActiveTab("dashboard");
    setPageError("");
    setLoading(false);
  };

  // ---------------------------------------------------
  // 20.3 LOAD ADMIN DATA
  // ---------------------------------------------------

  const loadAdminData = useCallback(async () => {
    if (!token || role !== "admin") return;

    try {
      const [
        visitorData,
        hostData,
        alertData,
        watchlistData,
      ] = await Promise.all([
        get("/visitors"),
        get("/hosts"),
        get("/security/alerts"),
        get("/watchlist"),
      ]);

      setVisitors(visitorData);
      setHosts(hostData);
      setAlerts(alertData);
      setWatchlist(watchlistData);

      setPageError("");
    } catch (err) {
      if (err.status === 401) {
        logout();
        return;
      }

      setPageError(err.message);
    }
  }, [token, role]);

  // ---------------------------------------------------
  // 20.4 LOAD HOST DATA
  // ---------------------------------------------------

  const loadHostData = useCallback(async () => {
    if (!token || role !== "host") return;

    try {
      const [
        profile,
        pendingData,
        historyData,
        statsData,
      ] = await Promise.all([
        get("/auth/me"),
        get("/host/approvals/pending"),
        get("/host/approvals/history"),
        get("/host/dashboard/stats"),
      ]);

      setUser(profile);
      setPending(pendingData);
      setHistory(historyData);
      setHostStats(statsData);

      setPageError("");
    } catch (err) {
      if (
        err.status === 401 ||
        err.message.toLowerCase().includes("inactive")
      ) {
        logout();
        return;
      }

      setPageError(err.message);
    }
  }, [token, role]);

  // ---------------------------------------------------
  // 20.5 LOAD DATA AND AUTOMATIC REFRESH
  // ---------------------------------------------------

  useEffect(() => {
    if (!token || !role) return;

    let cancelled = false;

    const load = async () => {
      if (cancelled) return;

      setLoading(true);

      try {
        if (role === "admin") {
          await loadAdminData();
        } else if (role === "host") {
          await loadHostData();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    const interval = setInterval(load, 10000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    token,
    role,
    refreshKey,
    loadAdminData,
    loadHostData,
  ]);

  // ---------------------------------------------------
  // 20.6 REFRESH
  // ---------------------------------------------------

  const refresh = () => {
    setRefreshKey((previous) => previous + 1);
  };

  // ---------------------------------------------------
  // 20.7 VISITOR CHECK-IN
  // ---------------------------------------------------

  const handleCheckIn = async (id) => {
    try {
      const result = await post(`/visitors/${id}/check-in`);

      window.alert(result.message);
      refresh();
    } catch (err) {
      window.alert(err.message);
    }
  };

  // ---------------------------------------------------
  // 20.8 VISITOR CHECK-OUT
  // ---------------------------------------------------

  const handleCheckOut = async (id) => {
    try {
      const result = await post(`/visitors/${id}/check-out`);

      window.alert(result.message);
      refresh();
    } catch (err) {
      window.alert(err.message);
    }
  };

  // ---------------------------------------------------
  // 20.9 RESOLVE SECURITY ALERT
  // ---------------------------------------------------

  const handleResolve = async (id) => {
    if (!window.confirm("Are you sure you want to resolve this alert?")) {
      return;
    }

    try {
      const result = await post(`/security/alerts/${id}/resolve`);

      window.alert(result.message);
      refresh();
    } catch (err) {
      window.alert(err.message);
    }
  };

  // ---------------------------------------------------
  // 20.10 APPROVE VISITOR
  // ---------------------------------------------------

  const handleApprove = async (id) => {
    if (!window.confirm("Approve this visitor request?")) return;

    try {
      const result = await post(
        `/host/approvals/${id}/approve`
      );

      window.alert(result.message);
      refresh();
    } catch (err) {
      window.alert(err.message);
    }
  };

  // ---------------------------------------------------
  // 20.11 REJECT VISITOR
  // ---------------------------------------------------

  const handleReject = async (id) => {
    const reason = window.prompt(
      "Enter the reason for rejecting this visitor:"
    );

    if (reason === null) return;

    if (reason.trim().length < 2) {
      window.alert("Please enter a valid rejection reason.");
      return;
    }

    try {
      const result = await post(
        `/host/approvals/${id}/reject`,
        { reason: reason.trim() }
      );

      window.alert(result.message);
      refresh();
    } catch (err) {
      window.alert(err.message);
    }
  };

  // ---------------------------------------------------
  // 20.12 LOGIN SCREEN
  // ---------------------------------------------------

  if (!token || !role) {
    return <LoginPage onLogin={handleLogin} />;
  }

  // ---------------------------------------------------
  // 20.13 PAGE TITLE
  // ---------------------------------------------------

  const titles = {
    dashboard:
      role === "admin"
        ? "Administrator Dashboard"
        : "Host Dashboard",

    visitors: "Visitor Management",
    register: "Register Visitor",
    hosts: "Host Management",
    alerts: "Security Alerts",
    watchlist: "Security Watchlist",
    pending: "Pending Approvals",
    history: "Approval History",
  };

  // ---------------------------------------------------
  // 20.14 PAGE CONTENT
  // ---------------------------------------------------

  const renderPage = () => {
    if (role === "admin") {
      switch (activeTab) {
        case "dashboard":
          return (
            <AdminDashboard
              visitors={visitors}
              alerts={alerts}
              hosts={hosts}
              onNavigate={setActiveTab}
            />
          );

        case "visitors":
          return (
            <VisitorsPage
              visitors={visitors}
              onCheckIn={handleCheckIn}
              onCheckOut={handleCheckOut}
            />
          );

        case "register":
          return (
            <RegisterVisitorPage
              hosts={hosts}
              onSuccess={refresh}
            />
          );

        case "hosts":
          return (
            <HostManagementPage
              hosts={hosts}
              onRefresh={refresh}
            />
          );

        case "alerts":
          return (
            <SecurityPage
              alerts={alerts}
              onResolve={handleResolve}
              onRefresh={refresh}
            />
          );

        case "watchlist":
          return (
            <WatchlistPage
              entries={watchlist}
              onRefresh={refresh}
            />
          );

        default:
          return (
            <AdminDashboard
              visitors={visitors}
              alerts={alerts}
              hosts={hosts}
              onNavigate={setActiveTab}
            />
          );
      }
    }

    if (role === "host") {
      switch (activeTab) {
        case "dashboard":
          return (
            <HostDashboard
              user={user}
              stats={hostStats}
              pending={pending}
              history={history}
              onNavigate={setActiveTab}
            />
          );

        case "pending":
          return (
            <PendingApprovalsPage
              visitors={pending}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          );

        case "history":
          return (
            <HistoryPage visitors={history} />
          );

        default:
          return (
            <HostDashboard
              user={user}
              stats={hostStats}
              pending={pending}
              history={history}
              onNavigate={setActiveTab}
            />
          );
      }
    }

    return (
      <EmptyState
        title="Invalid account role"
        description="Please sign in again."
      />
    );
  };

  // ---------------------------------------------------
  // 20.15 MAIN RENDER
  // ---------------------------------------------------

  return (
    <div className="app-container">
      <Sidebar
        role={role}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={logout}
      />

      <main className="main-content">
        <Topbar
          title={titles[activeTab] || "SmartVisitor"}
          role={role}
          user={user}
        />

        <div className="page-content">
          <Notification
            message={pageError}
            type="error"
          />

          {loading && !visitors.length && !pending.length ? (
            <Loading />
          ) : (
            renderPage()
          )}

          <div
            style={{
              textAlign: "center",
              padding: "25px 10px",
              color: "#9298ad",
              fontSize: 11,
            }}
          >
            © {new Date().getFullYear()} SmartVisitor Management System
            | Intelligent Security & Visitor Monitoring
          </div>
        </div>
      </main>
    </div>
  );
}