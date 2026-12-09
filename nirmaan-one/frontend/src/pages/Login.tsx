import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { homeRouteForRole, useAuth } from "../lib/auth";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("admin@nirmaan.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(email, password);
      nav(u.dashboard_path || homeRouteForRole(u.role), { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 to-slate-100 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-6 space-y-4">
        <div>
          <div className="text-2xl font-bold text-indigo-700">Nirmaan One</div>
          <div className="text-sm text-slate-500">Lifecycle beneficiary tracking</div>
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        {error && <div className="text-sm text-rose-600">{error}</div>}
        <button className="btn-primary w-full justify-center" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
        <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-600">Local test accounts:</div>
          <div className="flex flex-wrap gap-1">
            <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => { setEmail("admin@nirmaan.local"); setPassword("admin123"); }}>Admin</button>
            <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => { setEmail("pm@nirmaan.local"); setPassword("pm123"); }}>Project Manager</button>
            <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => { setEmail("field@nirmaan.local"); setPassword("field123"); }}>Field Operator</button>
          </div>
        </div>
      </form>
    </div>
  );
}
