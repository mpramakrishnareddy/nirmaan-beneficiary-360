"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Shell from '../../components/Shell';
import { api } from '../../lib/api';

type Recommendation = {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'ENROLLED' | 'INCOMPLETE' | string;
  explanation: string;
  evaluatedAt: string;
  beneficiary: {
    id: string;
    beneficiaryCode: string;
    firstName: string;
    lastName: string;
  };
  program: { code: string; name: string };
  project?: { id:string; name:string } | null;
};

export default function Eligibility() {
  const [rows, setRows] = useState<Recommendation[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busyId, setBusyId] = useState('');

  async function load() {
    try {
      setErr('');
      const result = await api<Recommendation[]>('/eligibility/recommendations');
      setRows(result);
    } catch (e: any) {
      setErr(e.message || 'Unable to load eligibility recommendations.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decision(id: string, decisionValue: 'APPROVED' | 'REJECTED') {
    setBusyId(id);
    setErr('');
    setMsg('');
    try {
      await api(`/eligibility/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: decisionValue,
          reason: decisionValue === 'APPROVED'
            ? 'Reviewed and approved by the program team.'
            : 'Reviewed and rejected by the program team.',
        }),
      });
      setMsg(`Recommendation ${decisionValue.toLowerCase()}. ${decisionValue === 'APPROVED' ? 'The Enroll action is now available.' : ''}`);
      await load();
    } catch (e: any) {
      setErr(e.message || 'Unable to save the review decision.');
    } finally {
      setBusyId('');
    }
  }

  async function enroll(id: string) {
    setBusyId(id);
    setErr('');
    setMsg('');
    try {
      await api(`/eligibility/${id}/enroll`, { method: 'POST' });
      setMsg('Impact Hiring enrollment created. Open the beneficiary profile to add employer, job role and joining details.');
      await load();
    } catch (e: any) {
      setErr(e.message || 'Unable to enroll beneficiary.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <Shell
      title="Eligibility review"
      subtitle="Review recommendations, approve the next intervention and explicitly enroll the beneficiary."
    >
      <div className="notice">
        Recommendations are generated from configured criteria. They are not an automatic enrollment decision.
        A program team member must approve a pending recommendation before the Enroll action becomes available.
      </div>
      {err && <div className="error">{err}</div>}
      {msg && <div className="notice">{msg}</div>}

      <section className="card">
        <div className="tablewrap">
          <table className="table">
            <thead>
              <tr>
                <th>Beneficiary</th>
                <th>Project</th>
                <th>Recommended program</th>
                <th>Assessment</th>
                <th>Status</th>
                <th>Next action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/beneficiaries/${row.beneficiary.id}`}>
                      <b>{row.beneficiary.firstName} {row.beneficiary.lastName}</b>
                    </Link>
                    <div className="small">{row.beneficiary.beneficiaryCode}</div>
                  </td>
                  <td>{row.project?.name || 'Central / unassigned'}</td>
                  <td>{row.program.name}</td>
                  <td style={{ maxWidth: 320 }}>{row.explanation}</td>
                  <td>
                    <span className={`pill ${row.status === 'PENDING' || row.status === 'INCOMPLETE' ? 'orange' : ''}`}>
                      {row.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <div className="actions">
                      {row.status === 'PENDING' && (
                        <>
                          <button className="btn" disabled={busyId === row.id} onClick={() => decision(row.id, 'APPROVED')}>
                            {busyId === row.id ? 'Saving…' : 'Approve'}
                          </button>
                          <button className="btn secondary" disabled={busyId === row.id} onClick={() => decision(row.id, 'REJECTED')}>
                            Reject
                          </button>
                        </>
                      )}
                      {row.status === 'APPROVED' && (
                        <button className="btn" disabled={busyId === row.id} onClick={() => enroll(row.id)}>
                          {busyId === row.id ? 'Enrolling…' : 'Enroll in program'}
                        </button>
                      )}
                      {row.status === 'ENROLLED' && (
                        <Link className="btn secondary" href={`/beneficiaries/${row.beneficiary.id}`}>
                          Add employer & joining details
                        </Link>
                      )}
                      {row.status === 'INCOMPLETE' && (
                        <Link className="btn secondary" href={`/beneficiaries/${row.beneficiary.id}`}>
                          Update profile & reevaluate
                        </Link>
                      )}
                      {row.status === 'REJECTED' && (
                        <Link className="btn secondary" href={`/beneficiaries/${row.beneficiary.id}`}>
                          View beneficiary
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <div className="empty">
              No recommendations yet. Open a beneficiary profile, complete Skill Development, and select Evaluate next-stage eligibility.
            </div>
          )}
        </div>
      </section>
    </Shell>
  );
}
