'use client';

import React, { useEffect, useMemo, useState } from 'react';
import AuthGuard from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { useToast } from '@/components/useToast';
import { getSupabase } from '@/lib/supabase';

type Supplier = {
  id: string;
  wethod_supplier_id: string | null;
  name: string;
  email: string | null;
  telephone: string | null;
  notes: string | null;
  address: string | null;
  town: string | null;
  zip: string | null;
  country: string | null;
  website: string | null;
  vat: string | null;
  payment_conditions: string | null;
  source: 'manual' | 'wethod';
  created_at: string;
  updated_at: string;
};

type FormState = {
  name: string; email: string; telephone: string; notes: string; address: string;
  town: string; zip: string; country: string; website: string; vat: string; payment_conditions: string;
};

const emptyForm: FormState = { name:'', email:'', telephone:'', notes:'', address:'', town:'', zip:'', country:'', website:'', vat:'', payment_conditions:'' };

function Inner() {
  const { showToast, toastNode } = useToast();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all'|'wethod'|'manual'|'incomplete'>('all');
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data, error } = await getSupabase().from('budget_suppliers').select('*').order('name');
    if (error) showToast(error.message, true); else setSuppliers((data ?? []) as Supplier[]);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const incomplete = (s: Supplier) => !s.email || !s.telephone || !s.vat || !s.country || !s.payment_conditions;
  const visible = useMemo(() => suppliers.filter((s) => {
    const needle = query.trim().toLowerCase();
    const search = !needle || [s.name,s.email,s.telephone,s.vat,s.town,s.country,s.wethod_supplier_id].some(v => (v ?? '').toLowerCase().includes(needle));
    const scope = filter === 'all' || s.source === filter || (filter === 'incomplete' && incomplete(s));
    return search && scope;
  }), [suppliers, query, filter]);

  const stats = useMemo(() => ({ total:suppliers.length, wethod:suppliers.filter(s=>s.source==='wethod').length, manual:suppliers.filter(s=>s.source==='manual').length, incomplete:suppliers.filter(incomplete).length }), [suppliers]);

  function newSupplier() { setEditing(null); setForm(emptyForm); setOpen(true); }
  function editSupplier(s: Supplier) {
    setEditing(s);
    setForm({ name:s.name, email:s.email??'', telephone:s.telephone??'', notes:s.notes??'', address:s.address??'', town:s.town??'', zip:s.zip??'', country:s.country??'', website:s.website??'', vat:s.vat??'', payment_conditions:s.payment_conditions??'' });
    setOpen(true);
  }
  const field = (key: keyof FormState, value: string) => setForm(prev => ({...prev,[key]:value}));

  async function save() {
    if (!form.name.trim()) return showToast('Name è obbligatorio.', true);
    setBusy(true);
    const payload = Object.fromEntries(Object.entries(form).map(([k,v]) => [k, v.trim() || null]));
    payload.name = form.name.trim();
    payload.updated_at = new Date().toISOString();
    let error;
    if (editing) ({ error } = await getSupabase().from('budget_suppliers').update(payload).eq('id', editing.id));
    else ({ error } = await getSupabase().from('budget_suppliers').insert({ ...payload, source:'manual' }));
    if (error) showToast(error.message, true);
    else { showToast(editing ? 'Supplier aggiornato ✓' : 'Supplier creato ✓'); setOpen(false); await load(); }
    setBusy(false);
  }

  return <>
    <Topbar label="Budget" href="/budget" variant="back" />
    <main className="supplier-page"><div className="supplier-shell">
      <header className="supplier-head"><div><p>FINANCE · ANAGRAFICHE</p><h1>Supplier <em>Registry</em></h1><span>Fornitori registrati e collegati agli ordini Wethod.</span></div><button className="btn-primary" onClick={newSupplier}>+ Nuovo supplier</button></header>
      <section className="supplier-stats">{[['Suppliers',stats.total],['Da Wethod',stats.wethod],['Manuali',stats.manual],['Dati incompleti',stats.incomplete]].map(([l,v])=><div key={String(l)}><span>{l}</span><b>{v}</b></div>)}</section>
      <section className="supplier-tools"><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cerca supplier, VAT, email, città…" /><select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">Tutti</option><option value="wethod">Wethod</option><option value="manual">Manuali</option><option value="incomplete">Dati incompleti</option></select></section>
      <section className="supplier-table"><div className="scroll"><table><thead><tr><th>Supplier</th><th>VAT</th><th>Località</th><th>Contatti</th><th>Pagamento</th><th>Source</th></tr></thead><tbody>{visible.map(s=><tr key={s.id} onClick={()=>editSupplier(s)}><td><strong>{s.name}</strong>{s.wethod_supplier_id?<small>Wethod #{s.wethod_supplier_id}</small>:null}</td><td>{s.vat||'—'}</td><td>{[s.town,s.country].filter(Boolean).join(', ')||'—'}</td><td>{s.email||s.telephone?<>{s.email&&<span>{s.email}</span>}{s.telephone&&<small>{s.telephone}</small>}</>:'—'}</td><td>{s.payment_conditions||'—'}</td><td><span className={'source '+s.source}>{s.source==='wethod'?'Wethod':'Manuale'}</span></td></tr>)}</tbody></table>{loading?<p>Caricamento…</p>:!visible.length?<p>Nessun supplier trovato.</p>:null}</div></section>
    </div>{toastNode}</main>
    {open?<div className="supplier-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setOpen(false)}}><div className="supplier-modal"><header><div><p>{editing?'MODIFICA SUPPLIER':'NUOVO SUPPLIER'}</p><h2>{editing?editing.name:'Anagrafica fornitore'}</h2>{editing?.wethod_supplier_id?<span>Wethod Supplier ID: {editing.wethod_supplier_id}</span>:null}</div><button onClick={()=>setOpen(false)} disabled={busy}>×</button></header><div className="body">
      <h3>General</h3><label>Name *<input value={form.name} onChange={e=>field('name',e.target.value)} /></label><div className="two"><label>VAT<input value={form.vat} onChange={e=>field('vat',e.target.value)} /></label><label>Website<input value={form.website} onChange={e=>field('website',e.target.value)} /></label></div><label>Payment conditions<input value={form.payment_conditions} onChange={e=>field('payment_conditions',e.target.value)} /></label>
      <h3>Contacts</h3><div className="two"><label>Email<input type="email" value={form.email} onChange={e=>field('email',e.target.value)} /></label><label>Telephone<input value={form.telephone} onChange={e=>field('telephone',e.target.value)} /></label></div>
      <h3>Address</h3><label>Address<input value={form.address} onChange={e=>field('address',e.target.value)} /></label><div className="three"><label>Town<input value={form.town} onChange={e=>field('town',e.target.value)} /></label><label>ZIP<input value={form.zip} onChange={e=>field('zip',e.target.value)} /></label><label>Country<input value={form.country} onChange={e=>field('country',e.target.value)} /></label></div>
      <h3>Notes</h3><label><textarea rows={4} value={form.notes} onChange={e=>field('notes',e.target.value)} /></label>
    </div><footer><button className="btn-quiet" onClick={()=>setOpen(false)} disabled={busy}>Annulla</button><button className="btn-primary" onClick={()=>void save()} disabled={busy}>{busy?'Salvataggio…':'Salva'}</button></footer></div></div>:null}
    <style>{`.supplier-page{min-height:100vh;background:#f7f5f2;padding:42px 24px 80px;color:#292524}.supplier-shell{max-width:1180px;margin:auto}.supplier-head{display:flex;justify-content:space-between;gap:22px;align-items:center}.supplier-head p,.supplier-modal header p{margin:0 0 7px;font-size:11px;font-weight:800;letter-spacing:.15em;color:#8b1a2b}.supplier-head h1{margin:0;font-size:42px}.supplier-head h1 em{color:#8b1a2b;font-family:Georgia,serif;font-weight:500}.supplier-head span{color:#716965}.supplier-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:28px 0 16px}.supplier-stats div{background:#fff;border:1px solid #e8e1dd;border-radius:16px;padding:17px}.supplier-stats span{display:block;color:#776f6b;font-size:11px;text-transform:uppercase;letter-spacing:.09em;font-weight:700}.supplier-stats b{font-size:27px}.supplier-tools{display:grid;grid-template-columns:1fr 220px;gap:10px;margin-bottom:14px}.supplier-tools input,.supplier-tools select,.supplier-modal input,.supplier-modal textarea{width:100%;box-sizing:border-box;border:1px solid #ddd5d1;border-radius:11px;background:#fff;padding:11px 13px;font:inherit}.supplier-table{background:#fff;border:1px solid #e8e1dd;border-radius:18px;overflow:hidden}.scroll{overflow:auto}.supplier-table table{width:100%;border-collapse:collapse}.supplier-table th,.supplier-table td{text-align:left;padding:13px 15px;border-bottom:1px solid #eee8e4;font-size:13px}.supplier-table th{background:#faf8f6;font-size:11px;letter-spacing:.06em;text-transform:uppercase}.supplier-table tr{cursor:pointer}.supplier-table tbody tr:hover{background:#fcf8f8}.supplier-table td strong,.supplier-table td span,.supplier-table td small{display:block}.source{display:inline-block!important;padding:4px 8px;border-radius:999px;font-weight:700}.source.wethod{background:#e8eef7;color:#3c5a8a}.source.manual{background:#f1eaf7;color:#6a3e8a}.scroll>p{padding:20px;text-align:center;color:#716965}.supplier-overlay{position:fixed;inset:0;background:rgba(35,25,22,.42);display:grid;place-items:center;padding:20px;z-index:1000}.supplier-modal{width:min(680px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:20px;box-shadow:0 25px 80px rgba(0,0,0,.25)}.supplier-modal header,.supplier-modal footer{display:flex;justify-content:space-between;gap:16px;padding:20px 24px;border-bottom:1px solid #eee7e3}.supplier-modal header h2{margin:0}.supplier-modal header span{font-size:12px;color:#756d69}.supplier-modal header button{border:0;background:none;font-size:28px;cursor:pointer}.supplier-modal .body{padding:22px 24px}.supplier-modal .body h3{margin:18px 0 9px;color:#8b1a2b;font-size:12px;text-transform:uppercase;letter-spacing:.1em}.supplier-modal .body h3:first-child{margin-top:0}.supplier-modal label{display:block;font-size:12px;font-weight:700;color:#625b57;margin-bottom:10px}.supplier-modal label input,.supplier-modal label textarea{margin-top:5px}.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.three{display:grid;grid-template-columns:2fr 1fr 1.5fr;gap:10px}.supplier-modal footer{
  border-top:1px solid #eee7e3;
  border-bottom:0;
  justify-content:flex-end;
}

.supplier-page .btn-primary,
.supplier-overlay .btn-primary {
  appearance:none;
  border:0;
  border-radius:12px;
  background:#8B1A2B;
  color:#fff;
  min-height:42px;
  padding:0 18px;
  font:inherit;
  font-size:14px;
  font-weight:700;
  cursor:pointer;
  box-shadow:0 4px 12px rgba(139,26,43,.14);
  transition:background .16s ease,transform .16s ease,box-shadow .16s ease;
}

.supplier-page .btn-primary:hover,
.supplier-overlay .btn-primary:hover {
  background:#731522;
  box-shadow:0 6px 16px rgba(139,26,43,.20);
  transform:translateY(-1px);
}

.supplier-page .btn-primary:active,
.supplier-overlay .btn-primary:active {
  transform:translateY(0);
}

.supplier-page .btn-primary:disabled,
.supplier-overlay .btn-primary:disabled {
  opacity:.55;
  cursor:not-allowed;
  transform:none;
}

.supplier-page .btn-primary,
.supplier-overlay .btn-primary {
  appearance: none;
  border: 0;
  border-radius: 12px;
  background: #8B1A2B;
  color: #fff;
  min-height: 42px;
  padding: 0 18px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(139,26,43,.14);
  transition: all .16s ease;
}

.supplier-page .btn-primary:hover,
.supplier-overlay .btn-primary:hover {
  background: #731522;
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(139,26,43,.20);
}

.supplier-page .btn-quiet,
.supplier-overlay .btn-quiet {
  appearance: none;
  border: 1px solid #D8CFCA;
  border-radius: 12px;
  background: #fff;
  color: #4E4743;
  min-height: 42px;
  padding: 0 18px;
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: all .16s ease;
}

.supplier-page .btn-quiet:hover,
.supplier-overlay .btn-quiet:hover {
  border-color: #BDAEAA;
  background: #F8F5F3;
  color: #292524;
}

.supplier-page .btn-primary:disabled,
.supplier-page .btn-quiet:disabled,
.supplier-overlay .btn-primary:disabled,
.supplier-overlay .btn-quiet:disabled {
  opacity: .55;
  cursor: not-allowed;
  transform: none;
}

@media(max-width:760px){.supplier-head{align-items:flex-start;flex-direction:column}.supplier-stats{grid-template-columns:1fr 1fr}.supplier-tools,.two,.three{grid-template-columns:1fr}.supplier-head h1{font-size:34px}}`}</style>
  </>;
}

export default function BudgetSuppliersClient(){ return <AuthGuard roles={['owner','superadmin','controller']}><Inner/></AuthGuard>; }
