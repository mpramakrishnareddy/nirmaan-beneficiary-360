import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { api, download } from "../lib/api";
import { normalizeRole, useOptionalAuth } from "../lib/auth";
import { AddPersonButton, BulkUploadButton } from "../components/AddData";
import { Card, Empty, ErrorBox, Pagination, ProgramChip, Spinner, fmtDate, useDebounced } from "../components/ui";

type Item = {
  id: number; nirmaan_id: string; full_name: string; dob: string | null; dob_precision: string | null; age: number | null;
  gender: string | null; district: string | null; village: string | null; phone: string | null; programs: string[];
};

export default function Beneficiaries() {
  const { user } = useOptionalAuth();
  const role = normalizeRole(user?.role);
  const canExport = role !== "field_operator";
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get("q") || "");
  const dq = useDebounced(q, 300);
  const page = Number(sp.get("page") || 1);
  const program = sp.get("program") || "";
  const district = sp.get("district") || "";
  const multi = sp.get("multi") === "1";

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    if (k !== "page") n.delete("page");
    setSp(n, { replace: true });
  };

  const query = useQuery({
    queryKey: ["beneficiaries", dq, page, program, district, multi],
    queryFn: () => api<{ items: Item[]; total: number; page: number; page_size: number; districts: string[] }>("/api/beneficiaries", {
      query: { q: dq, page, page_size: 25, program, district, multi_program: multi || undefined },
    }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Beneficiaries</h1>
        <div className="flex flex-wrap gap-2">
          {canExport && (
            <button className="btn-secondary" onClick={() => download(`/api/beneficiaries-export.csv?program=${program}&district=${encodeURIComponent(district)}`, "beneficiaries.csv")}>
              Export CSV
            </button>
          )}
          <BulkUploadButton />
          <AddPersonButton />
        </div>
      </div>
      <Card>
        <div className="flex flex-wrap gap-2 mb-3">
          <input
            className="input max-w-md" placeholder="Search name (typos ok), phone, portal ID, NOP-ID, email"
            value={q} onChange={(e) => { setQ(e.target.value); set("page", ""); }} aria-label="Search"
          />
          <select className="input w-40" value={program} onChange={(e) => set("program", e.target.value)} aria-label="Program">
            <option value="">All programs</option>
            <option value="SA">School Adoption</option>
            <option value="SD">Skill Development</option>
            <option value="IH">Impact Hiring</option>
          </select>
          <select className="input w-48" value={district} onChange={(e) => set("district", e.target.value)} aria-label="District">
            <option value="">All districts</option>
            {query.data?.districts.map((d) => <option key={d}>{d}</option>)}
          </select>
          <label className="flex items-center gap-1 text-sm text-slate-600">
            <input type="checkbox" checked={multi} onChange={(e) => set("multi", e.target.checked ? "1" : "")} /> In 2+ programs
          </label>
        </div>
        <ErrorBox error={query.error} onRetry={() => query.refetch()} />
        {query.isLoading ? <Spinner /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="th">Nirmaan ID</th><th className="th">Name</th><th className="th">DOB / age</th>
                    <th className="th">Gender</th><th className="th">District</th><th className="th">Phone</th><th className="th">Programs</th>
                  </tr>
                </thead>
                <tbody className={query.isFetching ? "opacity-60" : ""}>
                  {query.data?.items.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="td font-mono text-xs"><Link className="text-indigo-600 hover:underline" to={`/beneficiaries/${b.id}`}>{b.nirmaan_id}</Link></td>
                      <td className="td"><Link className="hover:underline" to={`/beneficiaries/${b.id}`}>{b.full_name}</Link></td>
                      <td className="td">{b.dob_precision === "exact" ? fmtDate(b.dob) : b.age != null ? `~${b.age} yrs` : "-"}</td>
                      <td className="td">{b.gender || "-"}</td>
                      <td className="td">{b.district || "-"}</td>
                      <td className="td font-mono text-xs">{b.phone || "-"}</td>
                      <td className="td"><div className="flex gap-1">{b.programs.map((p) => <ProgramChip key={p} code={p} />)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {query.data && query.data.items.length === 0 && <Empty>No beneficiaries match.</Empty>}
            {query.data && <Pagination page={page} pageSize={25} total={query.data.total} onPage={(p) => set("page", String(p))} />}
          </>
        )}
      </Card>
    </div>
  );
}
