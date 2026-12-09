import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Sankey, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";
import { AddPersonButton, BulkUploadButton } from "../components/AddData";
import { ErrorBox, PROGRAM_COLORS, PROGRAM_NAMES, Spinner, fmtDateTime } from "../components/ui";

const CODES = ["SA", "SD", "IH"];
// Status colours are reserved for state and always shown with a label.
const STATUS = [
  { key: "completed", label: "Completed", color: "#0aac23" },
  { key: "active", label: "Active", color: "#94a3b8" },
  { key: "on_hold", label: "On hold", color: "#fbb315" },
  { key: "dropped_out", label: "Dropped out", color: "#dc3c3d" },
];
const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-IN");
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

export default function Dashboard() {
  const [program, setProgram] = useState("");
  const [district, setDistrict] = useState("");
  const [year, setYear] = useState("");
  const [years, setYears] = useState<string[]>([]);
  const q = useQuery({
    queryKey: ["dashboard", program, district, year],
    queryFn: () => api<any>("/api/dashboard", {
      query: { program, district, date_from: year ? `${year}-01-01` : "", date_to: year ? `${year}-12-31` : "" },
    }),
    placeholderData: keepPreviousData,
    refetchInterval: 15000,
  });
  // keep the year list stable while filtering
  useEffect(() => {
    const ys = [...new Set<string>((q.data?.trend || []).map((r: any) => r.month.slice(0, 4)))];
    if (ys.length) setYears((old) => [...new Set([...old, ...ys])].sort().reverse());
  }, [q.data]);

  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const k = d.kpis;
  const filtered = !!(program || district || year);

  return (
    <div className={`mx-auto max-w-7xl space-y-6 transition-opacity ${q.isFetching ? "opacity-80" : ""}`}>
      {/* header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Overview</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {fmt(k.beneficiaries)} people from {fmt(k.source_records)} records across {Object.values(k.records_per_portal).filter((n: any) => n > 0).length} sources
            </p>
          </div>
          <div className="flex gap-2">
            <BulkUploadButton />
            <AddPersonButton />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={program} onChange={setProgram} label="Program"
            options={[["", "All programs"], ...d.programs.map((p: any) => [p.code, p.name])]} />
          <Select value={district} onChange={setDistrict} label="District"
            options={[["", "All districts"], ...d.districts.map((x: string) => [x, x])]} />
          <Select value={year} onChange={setYear} label="Enrollment year"
            options={[["", "All years"], ...years.map((y) => [y, y])]} />
          {filtered && (
            <button className="text-sm text-slate-500 hover:text-slate-800 px-2" onClick={() => { setProgram(""); setDistrict(""); setYear(""); }}>
              Clear
            </button>
          )}
        </div>
      </div>

      {/* headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile label="People" value={fmt(k.beneficiaries)} hint={`${fmt(k.active_enrollments)} currently enrolled`} />
        <Tile label="In more than one program" value={fmt(k.multi_program)} hint={`${pct(k.multi_program, k.beneficiaries)}% of people, linked across portals`} />
        <Tile label="Ready for the next stage" value={fmt(k.open_suggestions)} hint="Review suggestions" to="/suggestions" />
        <Tile label="Possible duplicates" value={fmt(k.review_queue)} hint="Open review queue" to="/review" />
      </div>

      {/* journey */}
      <Panel title="The journey" subtitle="How people move from school, to skilling, to a job">
        <Journey funnel={d.funnel} />
      </Panel>

      {/* trend + status */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Panel title="New enrollments per year" className="lg:col-span-3" right={<Legend items={CODES.map((c) => [PROGRAM_NAMES[c], PROGRAM_COLORS[c]])} />}>
          <YearTrend rows={d.trend} />
        </Panel>
        <Panel title="Where people are in each program" className="lg:col-span-2" right={<Legend items={STATUS.slice(0, 2).concat(STATUS[3]).map((s) => [s.label, s.color])} />}>
          <StatusList status={d.status} />
        </Panel>
      </div>

      {/* districts, data health, activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Top districts">
          <Districts rows={d.geography} />
        </Panel>
        <Panel title="Data health" subtitle="Share of portal records">
          <DataHealth q={d.quality} />
        </Panel>
        <Panel title="Recent activity" right={<Link to="/audit" className="text-xs text-slate-500 hover:text-slate-800">Audit log →</Link>}>
          <Activity items={d.activity} />
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ building blocks

function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: string[][]; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className={`rounded-lg border px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 ${value ? "border-indigo-300 text-indigo-700" : "border-slate-200 text-slate-600"}`}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

function Panel({ title, subtitle, right, children, className = "" }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-200/80 bg-white p-5 ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

function Tile({ label, value, hint, to }: { label: string; value: string; hint: string; to?: string }) {
  const body = (
    <div className={`rounded-2xl border border-slate-200/80 bg-white px-5 py-4 h-full ${to ? "hover:border-indigo-300 transition-colors" : ""}`}>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="text-3xl font-semibold text-slate-900 mt-1">{value}</div>
      <div className={`text-xs mt-1 ${to ? "text-indigo-600" : "text-slate-400"}`}>{hint}{to && " →"}</div>
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}

function Legend({ items }: { items: string[][] }) {
  return (
    <div className="flex flex-wrap justify-end gap-x-3 gap-y-1">
      {items.map(([name, color]) => (
        <span key={name} className="flex items-center gap-1.5 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full" style={{ background: color }} />{name}
        </span>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ journey

function Journey({ funnel }: { funnel: any }) {
  const f = funnel.flows;
  const waiting = funnel.eligible_not_enrolled || {};
  const people: Record<string, number> = Object.fromEntries(funnel.stages.map((s: any) => [s.code, s.people]));
  // programs carry their series colour; outcomes are neutral grey, drop-outs the reserved "critical" red (always labelled)
  const nodes = [
    { name: PROGRAM_NAMES.SA, color: PROGRAM_COLORS.SA }, { name: PROGRAM_NAMES.SD, color: PROGRAM_COLORS.SD },
    { name: PROGRAM_NAMES.IH, color: PROGRAM_COLORS.IH },
    { name: "Left school", color: "#dc3c3d" }, { name: "Still in school", color: "#cbd5e1" },
    { name: "Finished school, not yet skilling", color: "#94a3b8" },
    { name: "Left training", color: "#dc3c3d" }, { name: "Trained, not yet hired", color: "#94a3b8" },
  ];
  const links = [
    { source: 0, target: 1, value: f["SA->SD"] }, { source: 0, target: 2, value: f["SA->IH (direct)"] },
    { source: 0, target: 3, value: f["SA dropped out"] }, { source: 0, target: 4, value: f["SA still active"] },
    { source: 0, target: 5, value: f["SA completed, not yet in SD"] },
    { source: 1, target: 2, value: f["SD->IH"] }, { source: 1, target: 6, value: f["SD dropped out"] },
    { source: 1, target: 7, value: f["SD active / completed, not yet in IH"] },
  ].filter((l) => l.value > 0);
  const used = new Set(links.flatMap((l) => [l.source, l.target]));
  const keep = nodes.map((_, i) => i).filter((i) => used.has(i));
  const idx = new Map(keep.map((i, j) => [i, j]));
  const data = { nodes: keep.map((i) => nodes[i]), links: links.map((l) => ({ ...l, source: idx.get(l.source)!, target: idx.get(l.target)! })) };

  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-2 mb-2">
        {CODES.map((c) => (
          <div key={c}>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="h-2 w-2 rounded-full" style={{ background: PROGRAM_COLORS[c] }} />{PROGRAM_NAMES[c]}
            </div>
            <div className="text-xl font-semibold text-slate-900">{fmt(people[c])}</div>
          </div>
        ))}
      </div>
      {data.links.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-sm text-slate-400">No movement between programs for this filter.</div>
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          <Sankey data={data} nodeWidth={10} nodePadding={28} iterations={64}
            margin={{ top: 12, right: 230, bottom: 12, left: 8 }}
            link={{ stroke: "#e2e8f0", strokeOpacity: 1 }}
            node={({ x, y, width, height, payload }: any) => (
              <g>
                <rect x={x} y={y} width={width} height={Math.max(height, 2)} rx={3} fill={payload.color} />
                <text x={x + width + 8} y={y + height / 2 - 2} fontSize={12} fill="#191919" dominantBaseline="middle">{payload.name}</text>
                <text x={x + width + 8} y={y + height / 2 + 13} fontSize={11} fill="#666666" dominantBaseline="middle">{fmt(payload.value)} people</text>
              </g>
            )}>
            <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }} />
          </Sankey>
        </ResponsiveContainer>
      )}
      {Object.keys(waiting).length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <span>Eligible but not yet enrolled:</span>
          {Object.entries(waiting).map(([c, n]: any) => (
            <Link key={c} to="/suggestions" className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 hover:border-indigo-300">
              <span className="font-semibold text-slate-900">{fmt(n)}</span> for {PROGRAM_NAMES[c] || c}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ charts and lists

function YearTrend({ rows }: { rows: any[] }) {
  const byYear: Record<string, any> = {};
  for (const r of rows) {
    const y = r.month.slice(0, 4);
    byYear[y] = byYear[y] || { year: y, SA: 0, SD: 0, IH: 0 };
    for (const c of CODES) byYear[y][c] += r[c] || 0;
  }
  const data = Object.values(byYear).sort((a: any, b: any) => a.year.localeCompare(b.year));
  if (data.length === 0) return <div className="h-60 flex items-center justify-center text-sm text-slate-400">No enrollments for this filter.</div>;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#e7e7e7" />
        <XAxis dataKey="year" tick={{ fontSize: 12, fill: "#666666" }} axisLine={{ stroke: "#c2c2c2" }} tickLine={false} />
        <YAxis tick={{ fontSize: 12, fill: "#666666" }} axisLine={false} tickLine={false} allowDecimals={false} width={48} />
        <Tooltip cursor={{ stroke: "#c2c2c2" }} contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }}
          formatter={(v: any, name: any) => [fmt(v), PROGRAM_NAMES[name] || name]} />
        {CODES.map((c) => (
          <Line key={c} type="monotone" dataKey={c} stroke={PROGRAM_COLORS[c]} strokeWidth={2} dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

function StatusList({ status }: { status: Record<string, Record<string, number>> }) {
  const rows = CODES.map((c) => ({ c, s: status[c] || {}, total: Object.values(status[c] || {}).reduce((a, b) => a + b, 0) })).filter((r) => r.total > 0);
  if (rows.length === 0) return <div className="text-sm text-slate-400">No enrollments for this filter.</div>;
  return (
    <div className="space-y-5">
      {rows.map(({ c, s, total }) => (
        <div key={c}>
          <div className="flex justify-between text-sm mb-1.5">
            <span className="flex items-center gap-2 text-slate-700">
              <span className="h-2 w-2 rounded-full" style={{ background: PROGRAM_COLORS[c] }} />{PROGRAM_NAMES[c]}
            </span>
            <span className="text-slate-500 tabular-nums">{fmt(total)}</span>
          </div>
          <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full">
            {STATUS.filter((st) => s[st.key]).map((st) => (
              <div key={st.key} style={{ width: `${(100 * s[st.key]) / total}%`, background: st.color }}
                title={`${st.label}: ${fmt(s[st.key])} (${pct(s[st.key], total)}%)`} />
            ))}
          </div>
          <div className="flex gap-3 mt-1 text-xs text-slate-500">
            <span>{pct(s.completed || 0, total)}% completed</span>
            <span>{pct(s.active || 0, total)}% active</span>
            <span>{pct(s.dropped_out || 0, total)}% dropped out</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Districts({ rows }: { rows: any[] }) {
  const top = rows.slice(0, 6);
  const max = Math.max(1, ...top.map((r) => r.total));
  if (top.length === 0) return <div className="text-sm text-slate-400">No data.</div>;
  return (
    <div className="space-y-2.5">
      {top.map((r) => (
        <div key={r.district} title={`${r.district}: ${fmt(r.total)} people`}>
          <div className="flex justify-between text-sm">
            <span className="text-slate-700 truncate">{r.district}</span>
            <span className="text-slate-500 tabular-nums">{fmt(r.total)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100">
            <div className="h-1.5 rounded-full" style={{ width: `${(100 * r.total) / max}%`, background: "#257de0" }} />
          </div>
        </div>
      ))}
      {rows.length > 6 && <div className="text-xs text-slate-400 pt-1">+ {rows.length - 6} more districts</div>}
    </div>
  );
}

function DataHealth({ q }: { q: any }) {
  const portals = Object.values(q.per_portal) as any[];
  const total = portals.reduce((a, p) => a + p.records, 0);
  const share = (key: string) => (total ? Math.round(portals.reduce((a, p) => a + (100 - p[key]) * p.records, 0) / total) : 0);
  const exact = total ? Math.round(portals.reduce((a, p) => a + p.exact_dob_pct * p.records, 0) / total) : 0;
  const ms = q.match_status || {};
  const recs = Object.values(ms).reduce((a: number, b: any) => a + b, 0) as number;
  const rows: [string, number][] = [
    ["Has a phone number", share("missing_phone_pct")],
    ["Has a guardian name", share("missing_guardian_pct")],
    ["Exact date of birth", exact],
    ["Linked without review", pct((ms.auto_linked || 0) + (ms.new_master || 0), recs)],
  ];
  return (
    <div>
      <div className="space-y-3">
        {rows.map(([label, v]) => (
          <div key={label}>
            <div className="flex justify-between text-sm">
              <span className="text-slate-700">{label}</span>
              <span className="font-medium text-slate-800 tabular-nums">{v}%</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full" style={{ width: `${v}%`, background: "#257de0" }} />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>{fmt(q.invalid_phone_total)} invalid phones</span>
        {q.ocr?.approval_rate != null && <span>{q.ocr.approval_rate}% of scans approved</span>}
        {(ms.pending_review || 0) > 0 && <Link to="/review" className="text-indigo-600 hover:underline">{fmt(ms.pending_review)} records await review</Link>}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-slate-500 hover:text-slate-800">By portal</summary>
        <table className="w-full mt-2">
          <thead><tr className="text-slate-400"><th className="text-left font-medium py-1">Portal</th><th className="text-right font-medium">No phone</th><th className="text-right font-medium">No DOB</th><th className="text-right font-medium">No guardian</th></tr></thead>
          <tbody className="tabular-nums text-slate-600">
            {Object.entries(q.per_portal).filter(([, v]: any) => v.records > 0).map(([p, v]: any) => (
              <tr key={p} className="border-t border-slate-100"><td className="py-1">{p}</td><td className="text-right">{v.missing_phone_pct}%</td><td className="text-right">{v.missing_dob_pct}%</td><td className="text-right">{v.missing_guardian_pct}%</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Activity({ items }: { items: any[] }) {
  if (items.length === 0) return <div className="text-sm text-slate-400">Nothing yet.</div>;
  return (
    <ol className="space-y-3">
      {items.slice(0, 6).map((a) => (
        <li key={a.id} className="flex gap-3">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
          <div className="min-w-0">
            <div className="text-sm text-slate-700 leading-snug">{a.summary}</div>
            <div className="text-xs text-slate-400">{fmtDateTime(a.ts)}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
