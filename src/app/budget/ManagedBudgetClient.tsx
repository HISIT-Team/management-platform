'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useState } from 'react';

import BudgetClient from '@/app/budget-management/BudgetClient';
import AuthGuard, { useAccess } from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { getSupabase } from '@/lib/supabase';
import type { School } from '@/lib/budgets';

type Budget = {
  id: string;
  name: string;
  description: string | null;
};

type BudgetSchool = School;

const isBudgetAdmin = (roles: string[]) =>
  roles.some((role) =>
    ['owner', 'superadmin', 'controller'].includes(role.toLowerCase())
  );

function Picker({
  budget,
  schools,
  canAdmin,
  busy,
  onDelete,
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
            <div className="b-head-left">
              <div>
                <p className="b-eyebrow">
                  Budget e commesse
                </p>

                <h1>
                  {budget.name} <em>Budget</em>
                </h1>

                <p>
                  {budget.description ||
                    'Seleziona la scuola di cui vuoi vedere le commesse'}
                </p>
              </div>
            </div>
          </div>

          <div className="schools">

            {schools.map((school) => {

              const schoolHref =
                `/budget/manage?budget=${encodeURIComponent(budget.id)}` +
                `&school=${encodeURIComponent(school.code)}`;

              return (
                <article
                  className="school-card budget-school-picker-card"
                  key={school.code}
                >

                  {/* IDENTIFICATIVO SCUOLA */}

                  <div className="school-chip">
                    {school.name.slice(0, 2).toUpperCase()}
                  </div>

                  {/* INFORMAZIONI SCUOLA */}

                  <Link
                    className="school-txt"
                    href={schoolHref}
                  >
                    <div className="school-name">
                      {school.name}
                    </div>

                    <div className="school-sub">
                      {school.fullName} · {school.location}
                    </div>

                    <div className="school-meta">
                      Apri commesse, stanziamenti e registrazioni
                    </div>
                  </Link>

                  {/* PULSANTE ELIMINA SCUOLA */}

                  {canAdmin && (
                    <button
                      type="button"
                      className="budget-school-delete"
                      disabled={busy}
                      title={`Elimina ${school.name} dal budget`}
                      aria-label={`Elimina ${school.name} dal budget ${budget.name}`}
                      onClick={() => onDelete(school)}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path d="M19 6l-1 14H6L5 6" />
                        <path d="M10 10v7" />
                        <path d="M14 10v7" />
                      </svg>
                    </button>
                  )}

                  {/* APERTURA SCUOLA */}

                  <Link
                    className="school-go"
                    aria-label={`Apri ${school.name}`}
                    href={schoolHref}
                  >
                    →
                  </Link>

                </article>
              );
            })}

          </div>
        </div>
      </div>

      {/* STILI SPECIFICI DEL SELETTORE SCUOLE */}

      <style>{`

        .budget-school-picker-card {
          position: relative !important;
        }

        .budget-school-picker-card .school-txt {
          min-width: 0;
          padding-right: 52px;
        }

        /* PULSANTE ELIMINAZIONE */

        .budget-school-picker-card .budget-school-delete {
          position: absolute !important;

          top: 24px !important;
          right: 24px !important;
          left: auto !important;
          bottom: auto !important;

          display: flex !important;
          align-items: center !important;
          justify-content: center !important;

          width: 42px !important;
          height: 42px !important;

          min-width: 42px !important;
          min-height: 42px !important;

          max-width: 42px !important;
          max-height: 42px !important;

          flex: none !important;

          padding: 0 !important;
          margin: 0 !important;

          border: 1px solid #efd5d8 !important;
          border-radius: 50% !important;

          background: #fff7f7 !important;
          color: #9e2636 !important;

          box-shadow: none !important;

          cursor: pointer;

          z-index: 10;

          transition:
            background 0.2s ease,
            color 0.2s ease,
            border-color 0.2s ease,
            transform 0.2s ease;
        }

        /* ICONA */

        .budget-school-picker-card .budget-school-delete svg {
          display: block;
          width: 18px;
          height: 18px;
          flex-shrink: 0;
          pointer-events: none;
        }

        /* HOVER */

        .budget-school-picker-card
        .budget-school-delete:hover:not(:disabled) {
          background: #9e2636 !important;
          color: #ffffff !important;
          border-color: #9e2636 !important;
          transform: translateY(-1px);
        }

        /* FOCUS ACCESSIBILE */

        .budget-school-picker-card
        .budget-school-delete:focus-visible {
          outline: 2px solid #9e2636;
          outline-offset: 3px;
        }

        /* DISABILITATO */

        .budget-school-picker-card
        .budget-school-delete:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        /* MOBILE */

        @media (max-width: 600px) {

          .budget-school-picker-card .budget-school-delete {
            top: 16px !important;
            right: 16px !important;

            width: 36px !important;
            height: 36px !important;

            min-width: 36px !important;
            min-height: 36px !important;

            max-width: 36px !important;
            max-height: 36px !important;
          }

          .budget-school-picker-card .school-txt {
            padding-right: 42px;
          }

        }

      `}</style>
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

  /* CARICAMENTO BUDGET E SCUOLE */

  useEffect(() => {
    let live = true;

    setBudget(null);
    setSchools([]);
    setError('');

    if (!ref) {
      setError('Budget non specificato.');
      return;
    }

    (async () => {
      try {
        const sb = getSupabase();

        const { data: b, error: e } = await sb
          .from('budget_catalog')
          .select('id,name,description')
          .eq('id', ref)
          .single();

        if (e) throw e;

        const { data, error: schoolError } = await sb
          .from('budget_schools')
          .select('code,name,full_name,location')
          .eq('budget_id', b.id)
          .order('school');

        if (schoolError) throw schoolError;

        if (!live) return;

        setBudget(b);

        setSchools(
          (data ?? []).map((row) => ({
            code: row.code,
            name: row.name,
            fullName: row.full_name,
            location: row.location,
            status: 'active',
            lines: [],
          }))
        );

      } catch (err) {
        if (live) {
          setError(
            err instanceof Error
              ? err.message
              : String(err)
          );
        }
      }
    })();

    return () => {
      live = false;
    };

  }, [ref]);

  /* ELIMINAZIONE SCUOLA */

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
      const { data, error: rpcError } = await getSupabase()
        .rpc('budget_delete_school', {
          p_budget: budget.id,
          p_school_code: school.code,
        });

      if (rpcError) throw rpcError;

      /* ULTIMA SCUOLA: BUDGET ELIMINATO */

      if (data === 'budget_deleted') {
        router.replace('/budget');
        router.refresh();
        return;
      }

      /* ELIMINAZIONE SINGOLA SCUOLA */

      if (data !== 'school_deleted') {
        throw new Error(
          'Risposta inattesa dalla funzione di eliminazione.'
        );
      }

      setSchools((previous) =>
        previous.filter(
          (item) => item.code !== school.code
        )
      );

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : String(err)
      );

    } finally {
      setBusy(false);
    }
  }

  /* GESTIONE ERRORI */

  if (error && !budget) {
    return (
      <div className="budget-page">
        <div className="shell">
          <div className="setup-note">
            {error}
          </div>
        </div>
      </div>
    );
  }

  if (!budget) return null;

  /* SCUOLA SELEZIONATA */

  const school = schools.find(
    (item) => item.code === requested
  );

  /* VISUALIZZAZIONE BUDGET SCUOLA */

  return school ? (
    <BudgetClient
      school={school}
      backHref={`/budget/manage?budget=${encodeURIComponent(budget.id)}`}
      budgetLabel={budget.name}
      guarded={false}
    />
  ) : (
    <>
      <Picker
        budget={budget}
        schools={schools}
        canAdmin={canAdmin}
        busy={busy}
        onDelete={(item) => void deleteSchool(item)}
      />

      {error && (
        <div className="budget-page">
          <div className="shell shell--narrow">
            <div
              className="setup-note"
              role="alert"
            >
              {error}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function ManagedBudgetClient() {
  return (
    <AuthGuard>
      <Inner />
    </AuthGuard>
  );
}