import { FormEvent, useEffect, useMemo, useState } from "react";

type Role = "ADMIN" | "USER" | "STORE_OWNER";

type LoginResponse = {
  token: string;
  user: {
    id: string;
    role: Role;
    email: string;
    name: string;
    address: string;
  };
};

const API_BASE = "http://localhost:4000";

function api<T>(path: string, token?: string, init?: RequestInit): Promise<T> {
  return fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  }).then(async (r) => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || "Request failed");
    return data;
  });
}

export function App() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
  const [user, setUser] = useState<LoginResponse["user"] | null>(
    localStorage.getItem("user") ? JSON.parse(localStorage.getItem("user") as string) : null
  );
  const [error, setError] = useState("");

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
  }

  if (!token || !user) {
    return (
      <div className="container">
        <h1>Store Ratings Platform</h1>
        <div className="card">
          <div className="tabs">
            <button onClick={() => setMode("login")} className={mode === "login" ? "active" : ""}>
              Login
            </button>
            <button onClick={() => setMode("signup")} className={mode === "signup" ? "active" : ""}>
              Signup (Normal User)
            </button>
          </div>
          {error ? <p className="error">{error}</p> : null}
          {mode === "login" ? (
            <LoginForm
              onSuccess={(data) => {
                setToken(data.token);
                setUser(data.user);
                localStorage.setItem("token", data.token);
                localStorage.setItem("user", JSON.stringify(data.user));
                setError("");
              }}
              onError={setError}
            />
          ) : (
            <SignupForm onSuccess={() => setMode("login")} onError={setError} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <header className="header">
        <h1>Store Ratings Platform</h1>
        <div>
          <span>{user.name} ({user.role})</span>
          <button onClick={logout}>Logout</button>
        </div>
      </header>
      <ChangePassword token={token} />
      {user.role === "ADMIN" && <AdminDashboard token={token} />}
      {user.role === "USER" && <UserDashboard token={token} />}
      {user.role === "STORE_OWNER" && <OwnerDashboard token={token} />}
    </div>
  );
}

function LoginForm(props: { onSuccess: (d: LoginResponse) => void; onError: (e: string) => void }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const data = await api<LoginResponse>("/auth/login", undefined, {
        method: "POST",
        body: JSON.stringify({
          email: fd.get("email"),
          password: fd.get("password"),
        }),
      });
      props.onSuccess(data);
    } catch (err) {
      props.onError((err as Error).message);
    }
  }
  return (
    <form onSubmit={submit} className="form">
      <input name="email" placeholder="Email" type="email" required />
      <input name="password" placeholder="Password" type="password" required />
      <button type="submit">Login</button>
    </form>
  );
}

function SignupForm(props: { onSuccess: () => void; onError: (e: string) => void }) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await api<{ token: string }>("/auth/signup", undefined, {
        method: "POST",
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          address: fd.get("address"),
          password: fd.get("password"),
        }),
      });
      props.onSuccess();
      props.onError("");
    } catch (err) {
      props.onError((err as Error).message);
    }
  }
  return (
    <form onSubmit={submit} className="form">
      <input name="name" placeholder="Name (20-60 chars)" minLength={20} maxLength={60} required />
      <input name="email" placeholder="Email" type="email" required />
      <textarea name="address" placeholder="Address (max 400 chars)" maxLength={400} required />
      <input
        name="password"
        placeholder="Password (8-16, uppercase + special)"
        type="password"
        minLength={8}
        maxLength={16}
        required
      />
      <button type="submit">Create account</button>
    </form>
  );
}

function ChangePassword({ token }: { token: string }) {
  const [status, setStatus] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await api("/auth/change-password", token, {
        method: "PATCH",
        body: JSON.stringify({
          oldPassword: fd.get("oldPassword"),
          newPassword: fd.get("newPassword"),
        }),
      });
      setStatus("Password updated");
      e.currentTarget.reset();
    } catch (err) {
      setStatus((err as Error).message);
    }
  }
  return (
    <section className="card">
      <h3>Update Password</h3>
      <form onSubmit={submit} className="row">
        <input name="oldPassword" type="password" placeholder="Old password" required />
        <input name="newPassword" type="password" placeholder="New password" required />
        <button type="submit">Update</button>
      </form>
      {status ? <p>{status}</p> : null}
    </section>
  );
}

function AdminDashboard({ token }: { token: string }) {
  const [stats, setStats] = useState<{ totalUsers: number; totalStores: number; totalRatings: number } | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [query, setQuery] = useState("");

  async function load() {
    const [s, u, st] = await Promise.all([
      api<{ totalUsers: number; totalStores: number; totalRatings: number }>("/admin/dashboard", token),
      api<{ items: any[] }>(`/admin/users?sortBy=name&order=${sortOrder}&name=${query}`, token),
      api<{ items: any[] }>(`/admin/stores?sortBy=name&order=${sortOrder}&name=${query}`, token),
    ]);
    setStats(s);
    setUsers(u.items);
    setStores(st.items);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [sortOrder]);

  return (
    <>
      <section className="card">
        <h3>Admin Dashboard</h3>
        <div className="row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name" />
          <button onClick={() => load()}>Apply Filter</button>
          <button onClick={() => setSortOrder((p) => (p === "asc" ? "desc" : "asc"))}>Toggle Sort</button>
        </div>
        {stats ? (
          <p>
            Users: {stats.totalUsers} | Stores: {stats.totalStores} | Ratings: {stats.totalRatings}
          </p>
        ) : null}
      </section>
      <section className="card">
        <h4>Users (normal + admin + owners)</h4>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Address</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.address}</td>
                <td>{u.role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h4>Stores</h4>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Address</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {stores.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{s.email}</td>
                <td>{s.address}</td>
                <td>{s.rating ?? "N/A"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function UserDashboard({ token }: { token: string }) {
  const [query, setQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [stores, setStores] = useState<any[]>([]);
  const [error, setError] = useState("");

  const endpoint = useMemo(
    () => `/stores?name=${encodeURIComponent(query)}&sortBy=name&order=${sortOrder}`,
    [query, sortOrder]
  );

  async function load() {
    try {
      const data = await api<{ items: any[] }>(endpoint, token);
      setStores(data.items);
      setError("");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function rate(storeId: string, rating: number) {
    await api(`/stores/${storeId}/ratings`, token, {
      method: "POST",
      body: JSON.stringify({ rating }),
    });
    await load();
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, [endpoint]);

  return (
    <section className="card">
      <h3>Stores</h3>
      <div className="row">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name/address" />
        <button onClick={() => setSortOrder((p) => (p === "asc" ? "desc" : "asc"))}>Toggle Sort</button>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th>Overall Rating</th>
            <th>Your Rating</th>
            <th>Rate/Modify</th>
          </tr>
        </thead>
        <tbody>
          {stores.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{s.address}</td>
              <td>{s.overallRating ?? "N/A"}</td>
              <td>{s.userSubmittedRating ?? "Not rated"}</td>
              <td>
                {[1, 2, 3, 4, 5].map((r) => (
                  <button key={r} onClick={() => rate(s.id, r)}>
                    {r}
                  </button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function OwnerDashboard({ token }: { token: string }) {
  const [data, setData] = useState<{ averageRating: number | null; raters: any[]; store: { name: string } } | null>(
    null
  );
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ averageRating: number | null; raters: any[]; store: { name: string } }>("/owner/dashboard", token)
      .then(setData)
      .catch((err) => setError((err as Error).message));
  }, [token]);
  return (
    <section className="card">
      <h3>Store Owner Dashboard</h3>
      {error ? <p className="error">{error}</p> : null}
      {data ? (
        <>
          <p>
            Store: {data.store.name} | Average Rating: {data.averageRating ?? "N/A"}
          </p>
          <table>
            <thead>
              <tr>
                <th>User Name</th>
                <th>User Email</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {data.raters.map((r) => (
                <tr key={r.ratingId}>
                  <td>{r.name}</td>
                  <td>{r.email}</td>
                  <td>{r.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </section>
  );
}
