import { NavLink, Outlet } from "react-router-dom";
import { normalizeRole, useAuth } from "../lib/auth";
import { Badge } from "./ui";

const NAV_BY_ROLE: Record<string, { to: string; label: string; end?: boolean }[]> = {
  admin: [
    { to: "/dashboard/admin", label: "Dashboard", end: true },
    { to: "/admin", label: "Admin console" },
    { to: "/users", label: "User Management" },
    { to: "/projects", label: "Projects & Cohorts" },
    { to: "/merge-requests", label: "Merge Approvals" },
    { to: "/beneficiaries", label: "Beneficiaries" },
    { to: "/ingest", label: "Ingest" },
    { to: "/ocr", label: "OCR verification" },
    { to: "/review", label: "Review queue" },
    { to: "/suggestions", label: "Next-stage suggestions" },
    { to: "/campaigns", label: "Campaigns & messages" },
    { to: "/settings", label: "Settings" },
    { to: "/audit", label: "Audit & app logs" },
    { to: "/dashboard/pm", label: "PM View" },
    { to: "/dashboard/field", label: "Field View" },
  ],
  project_manager: [
    { to: "/dashboard/pm", label: "PM Dashboard", end: true },
    { to: "/projects", label: "Projects & Cohorts" },
    { to: "/merge-requests", label: "Merge Approvals" },
    { to: "/beneficiaries", label: "Beneficiaries" },
    { to: "/review", label: "Review queue" },
    { to: "/suggestions", label: "Next-stage suggestions" },
    { to: "/ingest", label: "Ingest" },
    { to: "/ocr", label: "OCR verification" },
  ],
  field_operator: [
    { to: "/dashboard/field", label: "Field Dashboard", end: true },
    { to: "/beneficiaries", label: "Assigned Beneficiaries" },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const role = normalizeRole(user?.role);
  const nav = NAV_BY_ROLE[role] || NAV_BY_ROLE.field_operator;
  return (
    <div className="min-h-screen flex">
      <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-4 border-b border-slate-100">
          <div className="text-lg font-bold text-indigo-700">Nirmaan One</div>
          <div className="text-xs text-slate-400">Beneficiary lifecycle</div>
        </div>
        <nav className="flex-1 py-2 overflow-y-auto">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `block px-4 py-2 text-sm ${isActive ? "bg-indigo-50 text-indigo-700 font-medium border-r-2 border-indigo-600" : "text-slate-600 hover:bg-slate-50"}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
          <div className="truncate font-medium text-slate-700">{user?.name || user?.email}</div>
          <div className="truncate">{user?.email}</div>
          <div><Badge tone={role === "admin" ? "indigo" : role === "project_manager" ? "blue" : "green"}>{user?.role_label || role.replace("_", " ")}</Badge></div>
          <button className="text-indigo-600 hover:underline mt-1 block" onClick={logout}>Sign out</button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-6">
        <Outlet />
      </main>
    </div>
  );
}
