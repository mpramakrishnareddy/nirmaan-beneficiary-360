import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";
import { AddPersonButton, BulkUploadButton } from "../components/AddData";
import { Badge, Card, Empty, ErrorBox, ProgramChip, Spinner, Stat, fmtDate, fmtDateTime } from "../components/ui";

export default function PmDashboard() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["dashboard-pm"],
    queryFn: () => api<any>("/api/dashboard/pm"),
    refetchInterval: 15000,
  });

  const decideMr = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "accept" | "reject" }) =>
      api(`/api/merge-requests/${id}/${action}`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard-pm"] });
      qc.invalidateQueries({ queryKey: ["merge-requests"] });
    },
  });

  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;

  const d = q.data;
  const k = d.kpis;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="h1">Project Manager Dashboard</h1>
          <p className="text-xs text-slate-500">Managed projects, pending merge approvals, project funnels, dropouts, and eligibility alerts</p>
        </div>
        <div className="flex gap-2">
          <BulkUploadButton />
          <AddPersonButton className="btn-secondary" />
          <Link to="/projects" className="btn-primary">Create / Manage Projects</Link>
          <Link to="/merge-requests" className="btn-secondary">All Merge Requests</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Managed projects" value={k.managed_projects} hint="projects created or assigned" />
        <Stat label="Beneficiaries added this week" value={k.beneficiaries_added_this_week} hint="in managed projects" />
        <Stat label="Pending merge approvals" value={k.pending_merge_approvals} hint="awaiting PM review" />
        <Stat label="Assigned field operators" value={k.assigned_field_operators} hint="across your projects" />
        <Stat label="Unique beneficiaries" value={k.total_beneficiaries} hint="no double counting" />
        <Stat label="Dropout alerts" value={k.dropout_alerts} hint="dropped out enrollments" />
        <Stat label="Eligibility alerts" value={k.eligibility_alerts} hint="ready for next program" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card title="Pending merge approvals" actions={<Link to="/merge-requests" className="text-xs text-indigo-600 hover:underline">Open queue</Link>}>
          <ErrorBox error={decideMr.error} />
          {d.pending_merge_approvals.length === 0 ? (
            <Empty>No pending merge requests for your projects.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {d.pending_merge_approvals.map((mr: any) => (
                <li key={mr.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-medium">
                      <Link className="text-indigo-700 hover:underline" to={`/beneficiaries/${mr.primary_id}`}>{mr.primary_name}</Link>
                      {" "}↔{" "}
                      <Link className="text-indigo-700 hover:underline" to={`/beneficiaries/${mr.duplicate_id}`}>{mr.duplicate_name}</Link>
                    </div>
                    <div className="text-xs text-slate-500">
                      Score: <Badge tone="amber">{(mr.match_score * 100).toFixed(0)}%</Badge> · {mr.reason} · {fmtDateTime(mr.created_at)}
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button className="btn-success text-xs" disabled={decideMr.isPending} onClick={() => decideMr.mutate({ id: mr.id, action: "accept" })}>Accept</button>
                    <button className="btn-danger text-xs" disabled={decideMr.isPending} onClick={() => decideMr.mutate({ id: mr.id, action: "reject" })}>Reject</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Funnel per project">
          {d.funnel_per_project.length === 0 ? (
            <Empty>No project funnel data yet.</Empty>
          ) : (
            <div className="space-y-3">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={d.funnel_per_project} margin={{ left: -10 }}>
                  <CartesianGrid stroke="#f1f5f9" />
                  <XAxis dataKey="project_name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="active" name="Active" stackId="p" fill="#0ea5e9" />
                  <Bar dataKey="completed" name="Completed" stackId="p" fill="#10b981" />
                  <Bar dataKey="dropped_out" name="Dropped out" stackId="p" fill="#f43f5e" />
                </BarChart>
              </ResponsiveContainer>
              <table className="w-full text-xs">
                <thead>
                  <tr><th className="th">Project</th><th className="th">Total</th><th className="th">Active</th><th className="th">Completed</th><th className="th">Dropout %</th></tr>
                </thead>
                <tbody>
                  {d.funnel_per_project.map((p: any) => (
                    <tr key={p.project_id}>
                      <td className="td font-medium">{p.project_name}</td>
                      <td className="td">{p.total_beneficiaries}</td>
                      <td className="td">{p.active}</td>
                      <td className="td">{p.completed}</td>
                      <td className="td text-rose-700">{p.dropout_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card title="Projects created / managed" actions={<Link to="/projects" className="text-xs text-indigo-600 hover:underline">Manage</Link>}>
          {d.projects.length === 0 ? (
            <Empty>No projects yet.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {d.projects.map((p: any) => (
                <li key={p.id} className="py-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{p.name}</span>
                    {p.program_code && <ProgramChip code={p.program_code} />}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.centre || "-"} · Cohort {p.cohort || "-"} · <b>{p.beneficiaries}</b> beneficiaries
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Dropout alerts">
          {d.dropout_alerts.length === 0 ? (
            <Empty>No dropout alerts.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm max-h-72 overflow-y-auto">
              {d.dropout_alerts.map((a: any, i: number) => (
                <li key={i} className="py-2 flex items-center justify-between">
                  <div>
                    <Link className="text-indigo-700 hover:underline font-medium" to={`/beneficiaries/${a.beneficiary_id}`}>{a.full_name}</Link>
                    <div className="text-xs text-slate-500">{a.project_name} · Exit: {fmtDate(a.exit_date)}</div>
                  </div>
                  <Badge tone="red">dropped out</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Eligibility alerts (next program)" actions={<Link to="/suggestions" className="text-xs text-indigo-600 hover:underline">View all</Link>}>
          {d.eligibility_alerts.length === 0 ? (
            <Empty>No pending next-stage eligibility alerts.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm max-h-72 overflow-y-auto">
              {d.eligibility_alerts.map((e: any) => (
                <li key={e.id} className="py-2">
                  <div className="flex items-center justify-between">
                    <Link className="text-indigo-700 hover:underline font-medium" to={`/beneficiaries/${e.beneficiary_id}`}>{e.full_name}</Link>
                    <ProgramChip code={e.to_program} />
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{(e.reasons || []).slice(0, 2).join(" · ")}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Field Operators assigned">
        {d.assigned_field_operators.length === 0 ? (
          <Empty>No Field Operators assigned yet. Assign them from Projects.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr><th className="th">Name</th><th className="th">Email</th><th className="th">Assigned Project</th></tr>
            </thead>
            <tbody>
              {d.assigned_field_operators.map((f: any, idx: number) => (
                <tr key={idx}>
                  <td className="td font-medium">{f.name}</td>
                  <td className="td text-slate-500">{f.email}</td>
                  <td className="td">{f.project_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

