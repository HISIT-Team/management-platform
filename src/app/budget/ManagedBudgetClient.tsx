'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import BudgetClient from '@/app/budget-management/BudgetClient';
import AuthGuard, { useAccess } from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { getSupabase } from '@/lib/supabase';
import type { School } from '@/lib/budgets';

type Budget = { id: string; name: string; description: string | null };
type BudgetSchool = School;
const isBudgetAdmin = (roles: string[]) =>
  roles.some((role) => ['owner', 'superadmin', 'controller'].includes(role.toLowerCase()));

function Picker({
  budget, schools, canAdmin, busy, onDelete,
}: {
  budget: Budget;
  schools: BudgetSchool[];
  canAdmin: boolean;
  busy: boolean;
  onDelete: (school: BudgetSchool) => void;
}) {
  return (
    <>
      <Topbar label="Budget" href="/budget" variant="back" />
      <div className="budget-page">
        <div className="shell shell--narrow">
          <div className="b-head">
            <div className="b-head-left"><div>
              <p className="b-eyebrow">Budget e commesse</p>
              <h1>{budget.name} <em>Budget</em></h1>
              <p>{budget.description || 'Seleziona la scuola di cui vuoi vedere le commesse'}</p>
            </div></div>
          </div>
          <div className="schools">
            {schools.map((school) => (
              <article className="school-card" key={school.code}>
                <div className="school-chip">{school.name.slice(0, 2).toUpperCase()}</div>
                <Link className="school-txt" href={`/budget/manage?budget=${encodeURIComponent(budget.id)}&school=${encodeURIComponent(school.code)}`}>
                  <div className="school-name">{school.name}</div>
                  <div className="school-sub">{school.fullName} · {school.location}</div>
                  <div className="school-meta">Apri commesse, stanziamenti e registrazioni</div>
                </Link>
                {canAdmin && (
                  <button type="button" className="btn-quiet danger" disabled={busy}
                    aria-label={`Elimina ${school.name} dal budget ${budget.name}`}
                    onClick={() => onDelete(school)}>
                    Elimina scuola
                  </button>
                )}
                <Link className="school-go" aria-label={`Apri ${school.name}`} href={`/budget/manage?budget=${encodeURIComponent(budget.id)}&school=${encodeURIComponent(school.code)}`}>→</Link>
              </article>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const access = useAccess();
  const canAdmin = isBudgetAdmin(access.roles);
  const ref = params.get('budget') || '';
  const requested = params.get('school');
  const [budget, setBudget] = useState<Budget | null>(null);
  const [schools, setSchools] = useState<BudgetSchool[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setBudget(null);
    setSchools([]);
    setError('');
    if (!ref) { setError('Budget non specificato.'); return; }
    (async () => {
      try {
        const sb = getSupabase();
        const { data: b, error: e } = await sb.from('budget_catalog')
          .select('id,name,description').eq('id', ref).single();
        if (e) throw e;
        const { data, error: schoolError } = await sb.from('budget_schools')
          .select('code,name,full_name,location').eq('budget_id', b.id).order('school');
        if (schoolError) throw schoolError;
        if (!live) return;
        setBudget(b);
        setSchools((data ?? []).map((row) => ({
          code: row.code, name: row.name, fullName: row.full_name,
          location: row.location, status: 'active', lines: [],
        })));
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => { live = false; };
  }, [ref]);

  async function deleteSchool(school: BudgetSchool) {
    if (!budget || !canAdmin || busy) return;
    const last = schools.length === 1;
    const message = last
      ? `ATTENZIONE: ${school.name} è l'ultima scuola del budget “${budget.name}”.\n\nEliminandola, verrà eliminato DEFINITIVAMENTE l'intero budget e tutti i dati collegati. L'operazione non può essere annullata.\n\nVuoi continuare?`
      : `Vuoi eliminare ${school.name} dal budget “${budget.name}”?\n\nSaranno eliminate le commesse, le spese e gli aggiustamenti associati a questa scuola in questo budget. L'operazione non può essere annullata.`;
    if (!window.confirm(message)) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: rpcError } = await getSupabase().rpc('budget_delete_school', {
        p_budget: budget.id,
        p_school_code: school.code,
      });
      if (rpcError) throw rpcError;
      if (data === 'budget_deleted') {
        router.replace('/budget');
        router.refresh();
        return;
      }
      if (data !== 'school_deleted') throw new Error('Risposta inattesa dalla funzione di eliminazione.');
      setSchools((previous) => previous.filter((item) => item.code !== school.code));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (error && !budget) return <div className="budget-page"><div className="shell"><div className="setup-note">{error}</div></div></div>;
  if (!budget) return null;
  const school = schools.find((item) => item.code === requested);
  return school
    ? <BudgetClient school={school} backHref={`/budget/manage?budget=${encodeURIComponent(budget.id)}`} budgetLabel={budget.name} guarded={false} />
    : <>
        <Picker budget={budget} schools={schools} canAdmin={canAdmin} busy={busy} onDelete={(item) => void deleteSchool(item)} />
        {error && <div className="budget-page"><div className="shell shell--narrow"><div className="setup-note" role="alert">{error}</div></div></div>}
      </>;
}

export default function ManagedBudgetClient() {
  return <AuthGuard><Inner /></AuthGuard>;
}
