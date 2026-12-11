'use client';

import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import AuthGuard, { useAccess } from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { useToast } from '@/components/useToast';
import {
  createManagedBudget,
  deleteManagedBudgetPermanently,
  listManagedBudgets,
  setManagedBudgetLifecycle,
  type BudgetLifecycle,
  type ManagedBudget,
} from '@/lib/managedBudgets';
import { getSupabase } from '@/lib/supabase';

type User = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
};
type BudgetSchoolOption = { code: string; school: string; name: string };
type AccessRow = {
  profile_id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  school_code: string;
  can_edit: boolean;
};

const SCHOOL_NAMES: Record<string, string> = {
  venezia: 'Venezia',
  vicenza: 'Vicenza',
  rosa: 'Rosà',
};
const isBudgetAdmin = (roles: string[]) =>
  roles.some((role) => ['owner', 'superadmin', 'controller'].includes(role.toLowerCase()));
const displayName = (user: Pick<User, 'first_name' | 'last_name' | 'email'>) =>
  `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email;
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function Inner() {
  const access = useAccess();
  const canAdmin = isBudgetAdmin(access.roles);
  const { showToast, toastNode } = useToast();
  const [budgets, setBudgets] = useState<ManagedBudget[]>([]);
  const [lifecycle, setLifecycle] = useState<BudgetLifecycle>('active');
  const [users, setUsers] = useState<User[]>([]);
  const [newBudgetOpen, setNewBudgetOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedBudget, setSelectedBudget] = useState<ManagedBudget | null>(null);
  const [accessRows, setAccessRows] = useState<AccessRow[]>([]);
  const [editingAccess, setEditingAccess] = useState<AccessRow | null>(null);
  const [budgetSchools, setBudgetSchools] = useState<BudgetSchoolOption[]>([]);
  const [memberId, setMemberId] = useState('');
  const [schoolCode, setSchoolCode] = useState('*');
  const [canEdit, setCanEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingAccess, setLoadingAccess] = useState(false);

  async function loadBudgets(scope: BudgetLifecycle = lifecycle) {
    try {
      const rows = await listManagedBudgets(scope);
      setBudgets(rows.filter((budget) => !budget.legacy_it));
    } catch (error) {
      showToast(errorMessage(error), true);
    }
  }

  async function loadBudgetSchools(budgetId: string) {
    const { data, error } = await getSupabase()
      .from('budget_schools')
      .select('code,school,name')
      .eq('budget_id', budgetId)
      .order('school');
    if (error) throw error;
    setBudgetSchools((data ?? []) as BudgetSchoolOption[]);
  }

  async function loadAccess(budgetId: string) {
    const { data, error } = await getSupabase().rpc('budget_access_list', {
      p_budget: budgetId,
    });
    if (error) throw error;
    setAccessRows((data ?? []) as AccessRow[]);
  }

  useEffect(() => {
    let cancelled = false;
    listManagedBudgets(lifecycle)
      .then((rows) => {
        if (!cancelled) setBudgets(rows.filter((budget) => !budget.legacy_it));
      })
      .catch((error: unknown) => {
        if (!cancelled) showToast(errorMessage(error), true);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifecycle]);

  useEffect(() => {
    if (!canAdmin) return;
    let cancelled = false;
    void getSupabase().rpc('budget_admin_users').then(({ data, error }) => {
      if (cancelled) return;
      if (error) showToast(error.message, true);
      else setUsers((data ?? []) as User[]);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canAdmin]);

  async function createBudget() {
    if (!name.trim()) return showToast('Inserisci il nome del budget.', true);
    setBusy(true);
    try {
      const budget = await createManagedBudget(name.trim(), description.trim());
      await loadBudgets();
      setName('');
      setDescription('');
      setNewBudgetOpen(false);
      showToast(`Budget “${budget.name}” creato con le tre scuole ✓`);
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  function cancelEditAccess() {
    setEditingAccess(null);
    setMemberId('');
    setSchoolCode('*');
    setCanEdit(false);
  }

  async function openAccess(budget: ManagedBudget) {
    if (loadingAccess || busy) return;
    cancelEditAccess();
    setSelectedBudget(budget);
    setAccessRows([]);
    setBudgetSchools([]);
    setLoadingAccess(true);
    try {
      await Promise.all([loadAccess(budget.id), loadBudgetSchools(budget.id)]);
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setLoadingAccess(false);
    }
  }

  function startEditAccess(row: AccessRow) {
    setEditingAccess(row);
    setMemberId(row.profile_id);
    setSchoolCode(row.school_code);
    setCanEdit(row.can_edit);
  }

  async function grantAccess() {
    if (!selectedBudget || !memberId || busy || loadingAccess) {
      if (!memberId) showToast('Seleziona una persona.', true);
      return;
    }
    if (schoolCode !== '*' && !budgetSchools.some((school) => school.code === schoolCode)) {
      return showToast('Seleziona una scuola valida.', true);
    }
    setBusy(true);
    try {
      if (editingAccess) {
        const { error } = await getSupabase().rpc('budget_update_access', {
          p_budget: selectedBudget.id,
          p_profile: editingAccess.profile_id,
          p_old_school_code: editingAccess.school_code,
          p_new_school_code: schoolCode,
          p_can_edit: canEdit,
        });
        if (error) throw error;
        showToast('Autorizzazione modificata ✓');
      } else {
        const { error } = await getSupabase().rpc('budget_grant_access', {
          p_budget: selectedBudget.id,
          p_profile: memberId,
          p_can_edit: canEdit,
          p_school_code: schoolCode,
        });
        if (error) throw error;
        showToast('Accesso al budget assegnato ✓');
      }
      await loadAccess(selectedBudget.id);
      cancelEditAccess();
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function revokeAccess(row: AccessRow) {
    if (!selectedBudget || busy) return;
    const schoolLabel = row.school_code === '*'
      ? 'Tutte le scuole'
      : budgetSchools.find((school) => school.code === row.school_code)?.name ?? row.school_code;
    if (!window.confirm(
      `Vuoi rimuovere l'accesso di ${displayName(row)} al budget “${selectedBudget.name}” per ${schoolLabel}?`
    )) return;
    setBusy(true);
    try {
      const { error } = await getSupabase().rpc('budget_revoke_access', {
        p_budget: selectedBudget.id,
        p_profile: row.profile_id,
        p_school_code: row.school_code,
      });
      if (error) throw error;
      await loadAccess(selectedBudget.id);
      if (editingAccess?.profile_id === row.profile_id && editingAccess.school_code === row.school_code) {
        cancelEditAccess();
      }
      showToast('Accesso rimosso correttamente ✓');
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function moveBudget(budget: ManagedBudget, next: BudgetLifecycle) {
    if (busy) return;
    const action = next === 'archived' ? 'archiviare' : next === 'trash' ? 'spostare nel Cestino' : 'ripristinare';
    if (!window.confirm(`Vuoi ${action} il budget “${budget.name}”?`)) return;
    setBusy(true);
    try {
      await setManagedBudgetLifecycle(budget.id, next);
      await loadBudgets();
      showToast(`Budget ${next === 'trash' ? 'spostato nel Cestino' : next === 'archived' ? 'archiviato' : 'ripristinato'} ✓`);
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function deleteBudget(budget: ManagedBudget) {
    if (busy || !window.confirm(`Eliminare definitivamente “${budget.name}”? Questa operazione non può essere annullata.`)) return;
    setBusy(true);
    try {
      await deleteManagedBudgetPermanently(budget.id);
      await loadBudgets();
      showToast('Budget eliminato definitivamente');
    } catch (error) {
      showToast(errorMessage(error), true);
    } finally {
      setBusy(false);
    }
  }

  const schoolLabel = (code: string) => {
    if (code === '*') return 'Tutte le scuole';
    return budgetSchools.find((school) => school.code === code)?.name
      ?? SCHOOL_NAMES[code.split('_').at(-1) ?? '']
      ?? code;
  };

  return (
    <>
      <Topbar label="Home" href="/" variant="back" />
      <div className="budget-page">
        <main className="shell shell--narrow">
          <div className="b-head">
            <div className="b-head-left">
              <div>
                <p className="b-eyebrow">Gestione finanziaria</p>
                <h1>Budget <em>Management</em></h1>
                <p>Budget, commesse e movimenti per tutte le scuole.</p>
              </div>
            </div>
            {canAdmin && (
              <button type="button" className="btn-primary" disabled={busy} onClick={() => setNewBudgetOpen(true)}>
                Nuovo budget
              </button>
            )}
          </div>

          <div className="budget-tabs">
            <button type="button" className={lifecycle === 'active' ? 'active' : ''} onClick={() => setLifecycle('active')}>Attivi</button>
            <button type="button" className={lifecycle === 'archived' ? 'active' : ''} onClick={() => setLifecycle('archived')}>Archivio</button>
            <button type="button" className={lifecycle === 'trash' ? 'active' : ''} onClick={() => setLifecycle('trash')}>Cestino</button>
          </div>

          <div className="schools">
            {budgets.map((budget) => {
              const href = budget.legacy_it ? '/budget/it' : `/budget/manage?budget=${encodeURIComponent(budget.id)}`;
              return (
                <article className="school-card budget-card" key={budget.id}>
                  <div className="school-chip">{budget.name.slice(0, 2).toUpperCase()}</div>
                  {lifecycle === 'active' ? (
                    <Link className="school-txt" href={href}>
                      <div className="school-name">{budget.name}</div>
                      <div className="school-sub">{budget.description || 'Budget, commesse e registrazioni di spesa'}</div>
                      <div className="school-meta">Tre scuole · commesse · monitoraggio delle spese</div>
                    </Link>
                  ) : (
                    <div className="school-txt">
                      <div className="school-name">{budget.name}</div>
                      <div className="school-sub">{budget.description || 'Budget, commesse e registrazioni di spesa'}</div>
                      <div className="school-meta">{lifecycle === 'trash' ? 'Nel Cestino' : 'Budget archiviato'}</div>
                    </div>
                  )}
                  <div className="budget-card-actions">
                    {canAdmin && lifecycle === 'active' && !budget.legacy_it && (
                      <>
                        <button type="button" className="btn-quiet" disabled={busy} onClick={() => void openAccess(budget)}>Accessi</button>
                        <button type="button" className="btn-quiet" disabled={busy} onClick={() => void moveBudget(budget, 'archived')}>Archivia</button>
                        <button type="button" className="btn-quiet danger" disabled={busy} onClick={() => void moveBudget(budget, 'trash')}>Cestino</button>
                      </>
                    )}
                    {canAdmin && lifecycle !== 'active' && (
                      <button type="button" className="btn-quiet" disabled={busy} onClick={() => void moveBudget(budget, 'active')}>Ripristina</button>
                    )}
                    {lifecycle === 'active' && (
                      <Link className="school-go" aria-label={`Apri ${budget.name}`} href={href}>→</Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {lifecycle === 'trash' && canAdmin && (
            <div className="trash-actions">
              {budgets.map((budget) => (
                <button key={budget.id} type="button" className="btn-quiet danger" disabled={busy} onClick={() => void deleteBudget(budget)}>
                  Elimina definitivamente “{budget.name}”
                </button>
              ))}
            </div>
          )}
        </main>

        {newBudgetOpen && (
          <div className="b-overlay" role="dialog" aria-modal="true" aria-label="Crea un nuovo budget">
            <div className="b-modal">
              <div className="b-modal-head"><div><h2>Nuovo budget</h2><p>Verranno create Venezia, Vicenza e Rosà.</p></div></div>
              <div className="b-modal-body">
                <div className="field">
                  <label htmlFor="budget-name">Nome <span className="req">*</span></label>
                  <input id="budget-name" type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="Es. Marketing 2026/27" autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="budget-description">Descrizione</label>
                  <textarea id="budget-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Facoltativa" />
                </div>
              </div>
              <div className="b-modal-foot">
                <button type="button" className="btn-quiet" disabled={busy} onClick={() => setNewBudgetOpen(false)}>Annulla</button>
                <button type="button" className="btn-primary" disabled={busy} onClick={() => void createBudget()}>{busy ? 'Creazione…' : 'Crea budget'}</button>
              </div>
            </div>
          </div>
        )}

        {selectedBudget && (
          <div className="b-overlay" role="dialog" aria-modal="true" aria-label={`Accessi per ${selectedBudget.name}`}>
            <div className="b-modal">
              <div className="b-modal-head">
                <div><h2>Assegna accesso</h2><p>Permessi indipendenti dal ruolo globale della piattaforma.</p></div>
              </div>
              <div className="b-modal-body">
                <div className="field">
                  <label htmlFor="access-budget">Budget attivo <span className="req">*</span></label>
                  <select id="access-budget" value={selectedBudget.id} disabled={busy || loadingAccess} onChange={(event) => {
                    const budget = budgets.find((item) => item.id === event.target.value);
                    if (budget) void openAccess(budget);
                  }}>
                    {budgets.filter((budget) => !budget.legacy_it).map((budget) => (
                      <option key={budget.id} value={budget.id}>{budget.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="budget-person">Persona <span className="req">*</span></label>
                  <select id="budget-person" value={memberId} disabled={busy || loadingAccess || editingAccess !== null} onChange={(event) => setMemberId(event.target.value)}>
                    <option value="">Seleziona una persona</option>
                    {users.map((user) => <option key={user.id} value={user.id}>{displayName(user)} · {user.email}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="access-school">Scuole autorizzate <span className="req">*</span></label>
                  <select id="access-school" value={schoolCode} disabled={busy || loadingAccess} onChange={(event) => setSchoolCode(event.target.value)}>
                    <option value="*">Tutte le scuole</option>
                    {budgetSchools.map((school) => <option key={school.code} value={school.code}>{school.name}</option>)}
                  </select>
                  <p className="field-help">Puoi assegnare tutte le scuole oppure una sola sede.</p>
                </div>
                <label className="access-check">
                  <input type="checkbox" checked={canEdit} disabled={busy || loadingAccess} onChange={(event) => setCanEdit(event.target.checked)} />
                  {' '}Può modificare stanziamenti e spese
                </label>
                {loadingAccess ? (
                  <p className="access-empty">Caricamento accessi…</p>
                ) : accessRows.length ? (
                  <div className="access-list">
                    {accessRows.map((row) => (
                      <div className="access-row" key={`${row.profile_id}-${row.school_code}`}>
                        <div>
                          <strong>{displayName(row)}</strong>
                          <span>{row.email} · {schoolLabel(row.school_code)}</span>
                        </div>
                        <div className="access-row-actions">
                          <span className={`pill ${row.can_edit ? 'ok' : 'warn'}`}>{row.can_edit ? 'Modifica' : 'Sola lettura'}</span>
                          <button type="button" className="btn-quiet" disabled={busy} onClick={() => startEditAccess(row)}>Modifica</button>
                          <button type="button" className="btn-quiet danger" disabled={busy} onClick={() => void revokeAccess(row)}>Rimuovi</button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="access-empty">Nessun accesso specifico assegnato.</p>
                )}
              </div>
              <div className="b-modal-foot">
                <button type="button" className="btn-quiet" disabled={busy} onClick={() => { setSelectedBudget(null); cancelEditAccess(); }}>Chiudi</button>
                {editingAccess && (
                  <button type="button" className="btn-quiet" disabled={busy} onClick={cancelEditAccess}>Annulla modifica</button>
                )}
                <button type="button" className="btn-primary" disabled={busy || loadingAccess || !memberId} onClick={() => void grantAccess()}>
                  {busy ? 'Salvataggio…' : editingAccess ? 'Salva modifiche' : 'Assegna accesso'}
                </button>
              </div>
            </div>
          </div>
        )}
        <style>{`
          .access-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
          .access-row-actions .btn-quiet { padding: 6px 10px; font-size: 12px; }
          @media (max-width: 600px) { .access-row-actions { justify-content: flex-start; } }
        `}</style>
        {toastNode}
      </div>
    </>
  );
}

export default function BudgetIndexClient() {
  return <AuthGuard><Inner /></AuthGuard>;
}
