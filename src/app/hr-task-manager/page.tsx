'use client';

import React, { useEffect, useMemo, useState } from 'react';
import AuthGuard from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { getSupabase } from '@/lib/supabase';

type OnboardingInfo = {
  job_role: string | null;
  start_date: string | null;
  company: string | null;
  location: string | null;
};

type Task = {
  id: string;
  workflow: string;
  employee_name: string;
  status: string;
  due_date: string | null;
  onboarding_id: string | null;
  hr_onboardings: OnboardingInfo | null;
};
type Subtask = { id: string; task_id: string; title: string; status: string };

const statuses = [
  { value: 'open', label: 'Aperto' },
  { value: 'in_progress', label: 'In corso' },
  { value: 'on_hold', label: 'In attesa' },
  { value: 'ready', label: 'Pronto' },
  { value: 'completed', label: 'Completato' },
];

const statusLabel = (status: string) => statuses.find((item) => item.value === status)?.label ?? status;

function StatusSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <select className={`hr-status hr-status-${value}`} value={value} onChange={(event) => onChange(event.target.value)} aria-label={`Stato: ${statusLabel(value)}`}>
      {statuses.map((status) => <option value={status.value} key={status.value}>{status.label}</option>)}
    </select>
  );
}

/* Progress bar with its own track: the fill width is a percentage of the TRACK only
   (not of the whole row with the label), so 2/4 = exactly half and 4/4 never overflows. */
function ProgressBar({ completed, total }: { completed: number; total: number }) {
  const progress = total ? Math.min(100, Math.max(0, (completed / total) * 100)) : 0;
  const done = total > 0 && completed >= total;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '18px 0 6px' }}>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-label={`${completed} di ${total} attività completate`}
        style={{
          flex: 1,
          minWidth: 0,
          height: 8,
          borderRadius: 999,
          background: '#EFEAE8',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: '100%',
            borderRadius: 999,
            background: done ? '#3B7A2E' : 'linear-gradient(90deg, #8B1A2B, #C9A43A)',
            transition: 'width .35s ease',
          }}
        />
      </div>
      <span style={{ flexShrink: 0, fontSize: 14, fontWeight: 600, color: done ? '#3B7A2E' : '#6B6360', whiteSpace: 'nowrap' }}>
        {completed}/{total} completate
      </span>
    </div>
  );
}

function Inner() {
  const [workflow, setWorkflow] = useState<'onboarding' | 'offboarding'>('onboarding');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [taskResult, subtaskResult] = await Promise.all([
      getSupabase()
  .from('hr_tasks')
  .select(`
    *,
    hr_onboardings (
      job_role,
      start_date,
      company,
      location
    )
  `)
  .eq('workflow', workflow)
  .order('created_at', { ascending: false }),
      getSupabase().from('hr_subtasks').select('*'),
    ]);
    if (taskResult.error) {
  console.error('Errore caricamento task HR:', taskResult.error);
  setTasks([]);
} else {
  setTasks((taskResult.data ?? []) as Task[]);
}
    setSubtasks((subtaskResult.data ?? []) as Subtask[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, [workflow]);

  const updateStatus = async (table: 'hr_tasks' | 'hr_subtasks', id: string, status: string) => {
    await getSupabase().from(table).update({ status }).eq('id', id);
    await load();
  };

 const visibleTasks = useMemo(() => {
  return tasks
    .filter((task) => {
      const matchesName = task.employee_name
        .toLowerCase()
        .includes(query.toLowerCase());

      const matchesStatus =
        statusFilter === 'all' || task.status === statusFilter;

      return matchesName && matchesStatus;
    })
    .sort((a, b) => {
      // Le task completate vanno sempre in fondo.
      const aCompleted = a.status === 'completed';
      const bCompleted = b.status === 'completed';

      if (aCompleted !== bCompleted) {
        return aCompleted ? 1 : -1;
      }

      // La data di inizio è recuperata dall'onboarding originale.
      // Per le vecchie task senza collegamento usiamo due_date,
      // che il trigger originale valorizzava con start_date.
      const aDate =
        a.hr_onboardings?.start_date ?? a.due_date;

      const bDate =
        b.hr_onboardings?.start_date ?? b.due_date;

      if (!aDate && !bDate) {
        return a.employee_name.localeCompare(b.employee_name, 'it');
      }

      if (!aDate) return 1;
      if (!bDate) return -1;

      const dateComparison = aDate.localeCompare(bDate);

      if (dateComparison !== 0) {
        return dateComparison;
      }

      return a.employee_name.localeCompare(b.employee_name, 'it');
    });
}, [tasks, query, statusFilter]);

  const title = workflow === 'onboarding' ? 'Onboarding' : 'Offboarding';

  return (
    <>
      <Topbar label="HR" href="/hr" variant="back" />
      <main className="hr-task-page">
        <header className="hr-task-header">
          <div>
            <p className="hr-task-eyebrow">HR workflow</p>
            <h1>Task <em>Manager</em></h1>
            <p>Monitora le attività di ingresso e uscita del personale.</p>
          </div>
          <div className="hr-task-summary"><b>{visibleTasks.length}</b><span>{title.toLowerCase()} attivi</span></div>
        </header>

        <div className="hr-task-toolbar">
          <div className="hr-task-tabs" role="tablist" aria-label="Flusso HR">
            <button className={workflow === 'onboarding' ? 'active' : ''} onClick={() => setWorkflow('onboarding')}>Onboarding</button>
            <button className={workflow === 'offboarding' ? 'active' : ''} onClick={() => setWorkflow('offboarding')}>Offboarding</button>
          </div>
          <div className="hr-task-filters">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cerca dipendente…" aria-label="Cerca dipendente" />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtra per stato">
              <option value="all">Tutti gli stati</option>
              {statuses.map((status) => <option value={status.value} key={status.value}>{status.label}</option>)}
            </select>
          </div>
        </div>

        {loading ? <div className="hr-task-empty">Caricamento attività…</div> : visibleTasks.length === 0 ? (
          <div className="hr-task-empty"><b>Nessuna attività trovata</b><span>Le nuove attività {title.toLowerCase()} compariranno qui.</span></div>
        ) : (
          <section className="hr-task-grid" aria-label={`Attività ${title.toLowerCase()}`}>
            {visibleTasks.map((task) => {
              const taskSubtasks = subtasks.filter((subtask) => subtask.task_id === task.id);
              const completed = taskSubtasks.filter((subtask) => subtask.status === 'completed').length;
              return (
                <article className="hr-task-card" key={task.id}>
                  <div className="hr-task-card-head">
                    <div>
                      <span className="hr-task-type">{title}</span>
                      <h2>{task.employee_name}</h2>
                      <p>{task.due_date ? `Scadenza ${new Intl.DateTimeFormat('it-IT').format(new Date(task.due_date))}` : 'Nessuna scadenza impostata'}</p>
                    </div>
                    <StatusSelect value={task.status} onChange={(status) => void updateStatus('hr_tasks', task.id, status)} />
                  </div>
                  {workflow === 'onboarding' && task.hr_onboardings && (
  <div className="hr-task-overview">
    <div className="hr-task-overview-item">
      <span>DATA DI INIZIO</span>
      <strong>
        {task.hr_onboardings.start_date
          ? new Intl.DateTimeFormat('it-IT').format(
              new Date(`${task.hr_onboardings.start_date}T12:00:00`)
            )
          : 'Non specificata'}
      </strong>
    </div>

    <div className="hr-task-overview-item">
      <span>MANSIONE</span>
      <strong>{task.hr_onboardings.job_role || 'Non specificata'}</strong>
    </div>

    <div className="hr-task-overview-item">
      <span>SEDE</span>
      <strong>{task.hr_onboardings.location || 'Non specificata'}</strong>
    </div>

    <div className="hr-task-overview-item">
      <span>AZIENDA</span>
      <strong>{task.hr_onboardings.company || 'Non specificata'}</strong>
    </div>
  </div>
)}

                  <div className="hr-subtask-list">
                    {taskSubtasks.map((subtask) => (
                      <div className="hr-subtask" key={subtask.id}>
                        <span className={subtask.status === 'completed' ? 'done' : ''}>{subtask.title}</span>
                        <StatusSelect value={subtask.status} onChange={(status) => void updateStatus('hr_subtasks', subtask.id, status)} />
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </section>
        )}
        <style>{`
  .hr-task-overview {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    padding: 18px;
    margin-top: 18px;
    background: #F8F5F5;
    border: 1px solid #EFE5E7;
    border-radius: 14px;
  }

  .hr-task-overview-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .hr-task-overview-item span {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1px;
    color: #8B1A2B;
  }

  .hr-task-overview-item strong {
    font-size: 13px;
    font-weight: 600;
    color: #30272A;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  @media (max-width: 600px) {
    .hr-task-overview {
      grid-template-columns: 1fr;
    }
  }
`}</style>
      </main>
    </>
  );
}

export default function Page() {
  return <AuthGuard roles={['hr', 'admin']} perm="hr"><Inner /></AuthGuard>;
}
