'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';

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
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Chiude il menu cliccando fuori oppure premendo ESC.
  useEffect(() => {
    function handleOutsideClick(event: PointerEvent) {
      if (!openMenu) return;

      const menu = menuRefs.current[openMenu];

      if (menu && !menu.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    }

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openMenu]);

  function handleDelete(school: BudgetSchool) {
    setOpenMenu(null);
    onDelete(school);
  }

  return (
    <>
      <Topbar label="Budget" href="/budget" variant="back" />

      <div className="budget-page">
        <div className="shell shell--narrow">
          <div className="b-head">
            <div className="b-head-left">
              <div>
                <p className="b-eyebrow">Budget e commesse</p>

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

              const isMenuOpen = openMenu === school.code;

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

                  {/* MENU AZIONI */}
                  {canAdmin && (
                    <div
                      className="budget-school-menu-wrapper"
                      ref={(element) => {
                        menuRefs.current[school.code] = element;
                      }}
                    >
                      <button
                        type="button"
                        className="budget-school-menu-trigger"
                        disabled={busy}
                        aria-label={`Azioni per ${school.name}`}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        onClick={() =>
                          setOpenMenu(
                            isMenuOpen ? null : school.code
                          )
                        }
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <circle cx="5" cy="12" r="1.8" />
                          <circle cx="12" cy="12" r="1.8" />
                          <circle cx="19" cy="12" r="1.8" />
                        </svg>
                      </button>

                      {isMenuOpen && (
                        <div
                          className="budget-school-dropdown"
                          role="menu"
                          aria-label={`Azioni per ${school.name}`}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            className="budget-school-dropdown-delete"
                            disabled={busy}
                            onClick={() => handleDelete(school)}
                          >
                            <svg
                              width="17"
                              height="17"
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

                            <span>Elimina scuola</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* APERTURA GESTIONE SCUOLA */}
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
          overflow: visible !important;
        }

        .budget-school-picker-card .school-txt {
          min-width: 0;
          padding-right: 110px;
        }

        /* FRECCIA DI NAVIGAZIONE */

        .budget-school-picker-card .school-go {
          position: absolute !important;
          top: 50% !important;
          right: 24px !important;
          bottom: auto !important;
          left: auto !important;
          transform: translateY(-50%);
          margin: 0 !important;
          z-index: 2;
        }

        /* CONTENITORE MENU */

        .budget-school-picker-card .budget-school-menu-wrapper {
          position: absolute !important;
          top: 16px !important;
          right: 20px !important;
          z-index: 20;
        }

        /* PULSANTE TRE PUNTINI */

        .budget-school-picker-card .budget-school-menu-trigger {
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;

          width: 34px !important;
          height: 34px !important;
          min-width: 34px !important;
          min-height: 34px !important;

          padding: 0 !important;
          margin: 0 !important;

          border: 1px solid transparent !important;
          border-radius: 10px !important;

          background: transparent !important;
          color: #81777b !important;

          cursor: pointer;
          box-shadow: none !important;

          transition:
            background 0.2s ease,
            color 0.2s ease;
        }

        .budget-school-picker-card
        .budget-school-menu-trigger:hover:not(:disabled),
        .budget-school-picker-card
        .budget-school-menu-trigger[aria-expanded="true"] {
          background: #f6eeee !important;
          color: #92263a !important;
        }

        .budget-school-picker-card
        .budget-school-menu-trigger:focus-visible {
          outline: 2px solid #92263a;
          outline-offset: 2px;
        }

        .budget-school-picker-card
        .budget-school-menu-trigger:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        /* MENU A TENDINA */

        .budget-school-picker-card .budget-school-dropdown {
          position: absolute !important;
          top: calc(100% + 6px) !important;
          right: 0 !important;

          width: 190px;
          padding: 6px;

          background: #ffffff;
          border: 1px solid #eee2e2;
          border-radius: 12px;

          box-shadow:
            0 8px 28px rgba(40, 20, 25, 0.12);

          z-index: 30;
        }

        /* AZIONE ELIMINA */

        .budget-school-picker-card
        .budget-school-dropdown-delete {
          display: flex !important;
          align-items: center !important;
          justify-content: flex-start !important;

          gap: 10px;

          width: 100% !important;
          min-width: 0 !important;
          height: auto !important;

          padding: 11px 12px !important;
          margin: 0 !important;

          border: none !important;
          border-radius: 8px !important;

          background: transparent !important;
          color: #a52632 !important;

          font-size: 13px;
          font-weight: 600;
          line-height: 1.3;
          white-space: nowrap;
          text-align: left;

          cursor: pointer;
        }

        .budget-school-picker-card
        .budget-school-dropdown-delete:hover:not(:disabled) {
          background: #fff0f1 !important;
        }

        .budget-school-picker-card
        .budget-school-dropdown-delete:focus-visible {
          outline: 2px solid #a52632;
          outline-offset: -2px;
        }

        .budget-school-picker-card
        .budget-school-dropdown-delete:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .budget-school-picker-card
        .budget-school-dropdown-delete svg {
          flex-shrink: 0;
        }

        /* MOBILE */

        @media (max-width: 600px) {
          .budget-school-picker-card .school-txt {
            padding-right: 75px;
          }

          .budget-school-picker-card .school-go {
            right: 16px !important;
          }

          .budget-school-picker-card
          .budget-school-menu-wrapper {
            top: 10px !important;
            right: 12px !important;
          }

          .budget-school-picker-card
          .budget-school-dropdown {
            width: 180px;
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
            err instanceof Error ? err.message : String(err)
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

      if (data === 'budget_deleted') {
        router.replace('/budget');
        router.refresh();
        return;
      }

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
        err instanceof Error ? err.message : String(err)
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
            <div className="setup-note" role="alert">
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