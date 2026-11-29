'use client';
import React,{useEffect,useMemo,useState} from 'react';
import AuthGuard from '@/components/AuthGuard'; import Topbar from '@/components/Topbar'; import {getSupabase} from '@/lib/supabase'; import {exportExcel,asLocalDate} from '@/lib/excel'; import {formatEUR} from '@/lib/budgets'; import {useToast} from '@/components/useToast';
type Row={budget_id:string;budget_name:string;lifecycle:string;school_code:string;school_name:string;line_code:string;line_name:string;expense_id:string;description:string;supplier:string|null;amount:number;spent_on:string;created_at:string};
function Inner(){const [rows,setRows]=useState<Row[]>([]),[budget,setBudget]=useState('all'),[school,setSchool]=useState('all'),[line,setLine]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState('');const {showToast,toastNode}=useToast();useEffect(() => {
  let active = true;

  (async () => {
    const sb = getSupabase();

    const [overviewResult, legacyResult] = await Promise.all([
      sb.rpc('finance_budget_overview'),
      sb
        .from('budget_catalog')
        .select('id')
        .eq('legacy_it', true),
    ]);

    if (!active) return;

    if (overviewResult.error) {
      showToast(overviewResult.error.message, true);
      return;
    }

    if (legacyResult.error) {
      showToast(legacyResult.error.message, true);
      return;
    }

    const legacyIds = new Set(
      (legacyResult.data ?? []).map((item) => item.id),
    );

    const cleanRows = (overviewResult.data ?? [])
      .filter((row: Row) => !legacyIds.has(row.budget_id))
      .map((row: Row) => ({
        ...row,
        amount: Number(row.amount),
      }));

    setRows(cleanRows);
  })();

  return () => {
    active = false;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);
const filtered=useMemo(()=>rows.filter(r=>(budget==='all'||r.budget_id===budget)&&(school==='all'||r.school_code===school)&&(line==='all'||r.line_code===line)&&(!from||r.spent_on>=from)&&(!to||r.spent_on<=to)),[rows,budget,school,line,from,to]);const total=filtered.reduce((s,r)=>s+r.amount,0);const budgets=[...new Map(rows.map(r=>[r.budget_id,r.budget_name])).entries()];const schools=[...new Map(rows.map(r=>[r.school_code,r.school_name])).entries()];const lines=[...new Map(filtered.map(r=>[r.line_code,r.line_name])).entries()];const byBudget=budgets.map(([id,name])=>({name,amount:filtered.filter(r=>r.budget_id===id).reduce((s,r)=>s+r.amount,0)})).filter(x=>x.amount);const max=Math.max(1,...byBudget.map(x=>x.amount));async function exportRows(){if(!filtered.length)return showToast('Nessuna spesa da esportare.',true);await exportExcel('finance-budget-overview','Registro Finance',[{header:'Budget',width:22,value:(r:Row)=>r.budget_name},{header:'Scuola',width:14,value:(r:Row)=>r.school_name},{header:'Commessa',width:28,value:(r:Row)=>r.line_name},{header:'Data',type:'date',width:12,value:(r:Row)=>asLocalDate(r.spent_on)},{header:'Descrizione',width:38,value:(r:Row)=>r.description},{header:'Fornitore',width:24,value:(r:Row)=>r.supplier||''},{header:'Importo',type:'euro',width:14,value:(r:Row)=>r.amount}],filtered);showToast('Export creato ✓')}
return <><Topbar label="Budget" href="/budget" variant="back"/><div className="budget-page finance-page"><main className="shell"><div className="b-head"><div><p className="b-eyebrow">Finance · Controllo di gestione</p><h1>Budget <em>Overview</em></h1><p>Monitoraggio consolidato di tutte le spese e commesse.</p></div><button className="btn-primary" onClick={()=>void exportRows()}>Esporta registro</button></div><section className="hero"><div className="stat-row"><div className="stat"><div className="stat-lbl">Speso filtrato</div><div className="stat-val">{formatEUR(total)}</div><div className="stat-sub">{filtered.length} movimenti</div></div><div className="stat is-spent"><div className="stat-lbl">Budget coinvolti</div><div className="stat-val">{new Set(filtered.map(r=>r.budget_id)).size}</div><div className="stat-sub">su {budgets.length} disponibili</div></div><div className="stat is-left"><div className="stat-lbl">Commesse</div><div className="stat-val">{new Set(filtered.map(r=>r.line_code)).size}</div><div className="stat-sub">nel perimetro filtrato</div></div></div><div className="finance-bars">{byBudget.map(x=><div key={x.name}><span>{x.name}</span><i><b style={{width:`${x.amount/max*100}%`}}/></i><strong>{formatEUR(x.amount)}</strong></div>)}</div></section><section className="finance-filters"><select value={budget} onChange={e=>setBudget(e.target.value)}><option value="all">Tutti i budget</option>{budgets.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><select value={school} onChange={e=>setSchool(e.target.value)}><option value="all">Tutte le scuole</option>{schools.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><select value={line} onChange={e=>setLine(e.target.value)}><option value="all">Tutte le commesse</option>{lines.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></section><div className="ledger"><div className="ledger-scroll"><table><thead><tr><th>Data</th><th>Budget</th><th>Scuola</th><th>Commessa</th><th>Descrizione</th><th style={{textAlign:'right'}}>Importo</th></tr></thead><tbody>{filtered.map(r=><tr key={r.expense_id}><td className="col-date">{r.spent_on}</td><td>{r.budget_name}</td><td>{r.school_name}</td><td>{r.line_name}</td><td className="col-desc"><div className="desc">{r.description}</div><div className="sub">{r.supplier||''}</div></td><td className="col-amount">{formatEUR(r.amount)}</td></tr>)}</tbody></table></div></div></main>{toastNode}</div></>}
export default function FinanceOverviewClient(){return <AuthGuard roles={['owner','superadmin','controller']}><Inner/></AuthGuard>}
