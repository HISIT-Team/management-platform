'use client';

import React, { useMemo, useState } from 'react';
import AuthGuard from '@/components/AuthGuard';
import Topbar from '@/components/Topbar';
import { useToast } from '@/components/useToast';
import { getCurrentUser, loadProfile, profileName } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import * as XLSX from 'xlsx';

type PhysicalSchool = 'venezia' | 'vicenza' | 'rosa';
type WethodSource = PhysicalSchool | 'boarding';
type ParsedOrder = {
  wethodCode: string; project: string; jobOrder: string; supplier: string;
  supplierId: string; orderId: string; value: number; sent: boolean | null;
  orderDate: string | null; pm: string; note: string; area: string;
  startDate: string | null; months: number | null;
};
type Match = ParsedOrder & {
  matched: boolean; budgetSchoolCode: string | null; budgetName: string | null;
  lineName: string | null; existing: boolean;
};
type BudgetSchoolRow = { code: string; budget_id: string; school: string };
type BudgetLineRow = { school: string; code: string; name: string };
type SupplierRow = { id: string; name: string; source: 'manual' | 'wethod' };
type SupplierLinkRow = { supplier_id: string; wethod_source: WethodSource; wethod_supplier_id: string };

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const SOURCE_META: Record<WethodSource, { name: string; color: string; soft: string; destination: PhysicalSchool }> = {
  venezia: { name: 'H-IS Venezia', color: '#8B1A2B', soft: '#F9EFF0', destination: 'venezia' },
  vicenza: { name: 'H-IS Vicenza', color: '#3C5A8A', soft: '#E8EEF7', destination: 'vicenza' },
  rosa: { name: 'H-IS Rosà', color: '#2F6E5B', soft: '#E7F2EE', destination: 'rosa' },
  boarding: { name: 'Boarding', color: '#79559B', soft: '#F2ECF8', destination: 'venezia' },
};
const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const normaliseHeader = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const text = (value: unknown) => String(value ?? '').trim();
const pad = (value: number) => String(value).padStart(2, '0');
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

function parseNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  let raw = text(value).replace(/[€\s]/g, '');
  if (raw.includes(',') && raw.includes('.')) raw = raw.replace(/\./g, '').replace(',', '.');
  else if (raw.includes(',')) raw = raw.replace(',', '.');
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}
function parseBoolean(value: unknown): boolean | null {
  const raw = text(value).toLowerCase();
  if (['yes', 'si', 'sì', 'true', '1', 'y'].includes(raw)) return true;
  if (['no', 'false', '0', 'n'].includes(raw)) return false;
  return null;
}
function parseDate(value: unknown): string | null {
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    return parsed ? `${parsed.y}-${pad(parsed.m)}-${pad(parsed.d)}` : null;
  }
  const raw = text(value);
  if (!raw) return null;
  let match = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if (match) return `${match[3]}-${pad(Number(match[2]))}-${pad(Number(match[1]))}`;
  match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return `${match[1]}-${pad(Number(match[2]))}-${pad(Number(match[3]))}`;
  return null;
}
function splitIntoChunks<T>(rows: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) chunks.push(rows.slice(index, index + size));
  return chunks;
}
function normaliseSupplierName(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function supplierReferenceKey(supplierId: string, supplierName: string): string {
  const cleanId = supplierId.trim();
  return cleanId ? `id:${cleanId}` : `name:${normaliseSupplierName(supplierName)}`;
}
async function parseFile(file: File): Promise<{ rows: ParsedOrder[]; skipped: number; duplicates: number }> {
  if (file.size > MAX_FILE_BYTES) throw new Error('Il file supera il limite massimo di 10 MB.');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheetName = workbook.SheetNames.find((name) => name.trim().toLowerCase() === 'order') ?? workbook.SheetNames[0];
  if (!sheetName) throw new Error('Il file non contiene fogli leggibili.');
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1, defval: null, raw: true });
  const headerIndex = matrix.slice(0, 20).findIndex((row) => {
    const headers = (row ?? []).map(normaliseHeader);
    return headers.includes('code') && headers.includes('job_order') && headers.includes('supplier');
  });
  if (headerIndex < 0) throw new Error('Non trovo le colonne Code, Job_Order e Supplier. Usa un export ordini Wethod.');
  const headers = (matrix[headerIndex] ?? []).map(normaliseHeader);
  const indexOf = (name: string) => headers.indexOf(name);
  const cell = (row: unknown[], name: string) => indexOf(name) >= 0 ? row[indexOf(name)] : null;
  const rowsByCode = new Map<string, ParsedOrder>();
  let skipped = 0;
  let duplicates = 0;
  for (const row of matrix.slice(headerIndex + 1)) {
    if (!row || row.every((value) => value === null || text(value) === '')) continue;
    const wethodCode = text(cell(row, 'code'));
    const jobOrder = text(cell(row, 'job_order')).toUpperCase();
    if (!wethodCode || !jobOrder) { skipped += 1; continue; }
    if (rowsByCode.has(wethodCode)) duplicates += 1;
    const monthsValue = parseNumber(cell(row, 'months'));
    rowsByCode.set(wethodCode, {
      wethodCode, project: text(cell(row, 'project')), jobOrder,
      supplier: text(cell(row, 'supplier')), supplierId: text(cell(row, 'supplier_id')),
      orderId: text(cell(row, 'order_id')), value: parseNumber(cell(row, 'value')),
      sent: parseBoolean(cell(row, 'sent')), orderDate: parseDate(cell(row, 'date')),
      pm: text(cell(row, 'pm')), note: text(cell(row, 'note')),
      area: text(cell(row, 'area')), startDate: parseDate(cell(row, 'start')),
      months: monthsValue ? Math.round(monthsValue) : null,
    });
  }
  return { rows: [...rowsByCode.values()], skipped, duplicates };
}

function Inner() {
  const { showToast, toastNode } = useToast();
  const [source, setSource] = useState<WethodSource | null>(null);
  const [fileName, setFileName] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [duplicates, setDuplicates] = useState(0);
  const [busy, setBusy] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const summary = useMemo(() => ({
    total: matches.length,
    newRows: matches.filter((row) => row.matched && !row.existing).length,
    updates: matches.filter((row) => row.matched && row.existing).length,
    unmatched: matches.filter((row) => !row.matched).length,
    value: matches.filter((row) => row.matched && !row.existing).reduce((sum, row) => sum + row.value, 0),
  }), [matches]);

  function resetFile() {
    setFileName(''); setMatches([]); setSkipped(0); setDuplicates(0);
    setFileKey((value) => value + 1);
  }
  function chooseSource(value: WethodSource) {
    if (busy) return;
    setSource(value); resetFile();
  }

  async function analyse(file: File | null) {
    if (!file || !source || busy) return;
    setBusy(true);
    resetFile();
    try {
      const parsed = await parseFile(file);
      const sb = getSupabase();
      const destination = SOURCE_META[source].destination;
      const { data: schoolRows, error: schoolError } = await sb.from('budget_schools')
        .select('code,budget_id,school').eq('school', destination);
      if (schoolError) throw schoolError;
      const budgetSchools = (schoolRows ?? []) as BudgetSchoolRow[];
      if (!budgetSchools.length) throw new Error('Non risultano budget configurati per questa scuola.');
      const budgetIds = [...new Set(budgetSchools.map((row) => row.budget_id))];
      const schoolCodes = budgetSchools.map((row) => row.code);
      const [{ data: catalog, error: catalogError }, { data: lines, error: linesError }] = await Promise.all([
        sb.from('budget_catalog').select('id,name').in('id', budgetIds),
        sb.from('budget_lines').select('school,code,name').in('school', schoolCodes).eq('active', true),
      ]);
      if (catalogError) throw catalogError;
      if (linesError) throw linesError;
      const budgetNameById = new Map((catalog ?? []).map((row: { id: string; name: string }) => [row.id, row.name]));
      const budgetIdBySchoolCode = new Map(budgetSchools.map((row) => [row.code, row.budget_id]));
      const lineByJobOrder = new Map<string, BudgetLineRow>();
      for (const line of (lines ?? []) as BudgetLineRow[]) {
        const key = line.code.trim().toUpperCase();
        if (lineByJobOrder.has(key)) throw new Error(`Il Job Order ${key} è presente in più budget della stessa scuola. Correggi le commesse prima di importare.`);
        lineByJobOrder.set(key, line);
      }
      // Gli ordini si identificano per pannello Wethod + Code, non per scuola di destinazione.
      const existingCodes = new Set<string>();
      for (const codeChunk of splitIntoChunks(parsed.rows.map((row) => row.wethodCode), 200)) {
        const { data, error } = await sb.from('it_budget_expenses')
          .select('wethod_code').eq('wethod_source', source).in('wethod_code', codeChunk);
        if (error) throw error;
        for (const row of data ?? []) if (row.wethod_code) existingCodes.add(row.wethod_code);
      }
      const analysed: Match[] = parsed.rows.map((order) => {
        const line = lineByJobOrder.get(order.jobOrder);
        const budgetSchoolCode = line?.school ?? null;
        const budgetId = budgetSchoolCode ? budgetIdBySchoolCode.get(budgetSchoolCode) : null;
        return {
          ...order, matched: Boolean(line), budgetSchoolCode,
          budgetName: budgetId ? budgetNameById.get(budgetId) ?? null : null,
          lineName: line?.name ?? null, existing: existingCodes.has(order.wethodCode),
        };
      });
      setFileName(file.name); setMatches(analysed);
      setSkipped(parsed.skipped); setDuplicates(parsed.duplicates);
    } catch (error) {
      resetFile(); showToast('Errore: ' + errorMessage(error), true);
    } finally { setBusy(false); }
  }

  async function runImport() {
    if (!source || !matches.length || busy) return;
    const importable = matches.filter((row) => row.matched && row.budgetSchoolCode);
    if (!importable.length) return showToast('Non ci sono ordini associabili da importare.', true);
    setBusy(true);
    try {
      const sb = getSupabase();
      const destination = SOURCE_META[source].destination;
      const user = await getCurrentUser();
      let displayName = user?.email ?? 'Import Wethod';
      if (user) {
        try { displayName = profileName(await loadProfile(user.id), user.email ?? 'Import Wethod'); }
        catch { /* Email fallback */ }
      }
      const supplierIdsInFile = [...new Set(importable.map((row) => row.supplierId.trim()).filter(Boolean))];
      const [supplierResult, supplierLinksResult] = await Promise.all([
        sb.from('budget_suppliers').select('id,name,source').order('name'),
        supplierIdsInFile.length
          ? sb.from('budget_supplier_wethod_links')
              .select('supplier_id,wethod_source,wethod_supplier_id')
              .eq('wethod_source', source).in('wethod_supplier_id', supplierIdsInFile)
          : Promise.resolve({ data: [] as SupplierLinkRow[], error: null }),
      ]);
      if (supplierResult.error) throw supplierResult.error;
      if (supplierLinksResult.error) throw supplierLinksResult.error;
      const suppliers = (supplierResult.data ?? []) as SupplierRow[];
      const supplierLinks = (supplierLinksResult.data ?? []) as SupplierLinkRow[];
      const supplierByName = new Map<string, SupplierRow>();
      const supplierByWethodId = new Map<string, string>();
      for (const supplier of suppliers) {
        const name = normaliseSupplierName(supplier.name);
        if (name && !supplierByName.has(name)) supplierByName.set(name, supplier);
      }
      for (const link of supplierLinks) supplierByWethodId.set(link.wethod_supplier_id, link.supplier_id);
      const resolvedSupplierIds = new Map<string, string>();
      let createdSuppliers = 0;
      let createdLinks = 0;
      const uniqueSupplierReferences = new Map<string, { supplierId: string; supplierName: string }>();
      for (const row of importable) {
        const supplierName = row.supplier.trim();
        const supplierId = row.supplierId.trim();
        if (!supplierName && !supplierId) continue;
        const key = supplierReferenceKey(supplierId, supplierName);
        if (!uniqueSupplierReferences.has(key)) uniqueSupplierReferences.set(key, { supplierId, supplierName });
      }
      for (const [referenceKey, reference] of uniqueSupplierReferences) {
        const supplierId = reference.supplierId.trim();
        const supplierName = reference.supplierName.trim();
        if (supplierId && supplierByWethodId.has(supplierId)) {
          resolvedSupplierIds.set(referenceKey, supplierByWethodId.get(supplierId)!);
          continue;
        }
        const normalisedName = normaliseSupplierName(supplierName);
        let registrySupplier = normalisedName ? supplierByName.get(normalisedName) : undefined;
        if (!registrySupplier) {
          if (!supplierName) continue;
          const { data, error } = await sb.from('budget_suppliers')
            .insert({ name: supplierName, source: 'wethod' }).select('id,name,source').single();
          if (error) throw error;
          registrySupplier = data as SupplierRow;
          supplierByName.set(normaliseSupplierName(registrySupplier.name), registrySupplier);
          createdSuppliers += 1;
        }
        if (supplierId) {
          const { error } = await sb.from('budget_supplier_wethod_links').insert({
            supplier_id: registrySupplier.id,
            school: destination, // Il CHECK school ammette solo le tre scuole fisiche.
            wethod_source: source,
            wethod_supplier_id: supplierId,
          });
          if (error) {
            const { data: existingLink, error: existingLinkError } = await sb
              .from('budget_supplier_wethod_links').select('supplier_id')
              .eq('wethod_source', source).eq('wethod_supplier_id', supplierId).maybeSingle();
            if (existingLinkError || !existingLink?.supplier_id) throw error;
            supplierByWethodId.set(supplierId, existingLink.supplier_id);
            resolvedSupplierIds.set(referenceKey, existingLink.supplier_id);
            continue;
          }
          supplierByWethodId.set(supplierId, registrySupplier.id);
          createdLinks += 1;
        }
        resolvedSupplierIds.set(referenceKey, registrySupplier.id);
      }
      const now = new Date().toISOString();
      for (const chunk of splitIntoChunks(importable, 300)) {
        const payload = chunk.map((row) => ({
          school: row.budgetSchoolCode,
          budget_code: row.jobOrder,
          description: row.project || `Ordine Wethod ${row.wethodCode}`,
          supplier: row.supplier || null,
          supplier_id: resolvedSupplierIds.get(supplierReferenceKey(row.supplierId, row.supplier)) ?? null,
          amount: Math.round(row.value * 100) / 100,
          spent_on: row.orderDate ?? row.startDate ?? now.slice(0, 10),
          notes: row.note || null,
          created_by_name: displayName,
          wethod_source: source,
          wethod_code: row.wethodCode,
          wethod_order_id: row.orderId || null,
          wethod_supplier_id: row.supplierId || null,
          wethod_project: row.project || null,
          wethod_job_order: row.jobOrder,
          wethod_sent: row.sent,
          wethod_pm: row.pm || null,
          wethod_area: row.area || null,
          wethod_start: row.startDate,
          wethod_months: row.months,
          wethod_imported_at: now,
        }));
        const { error } = await sb.from('it_budget_expenses').upsert(payload, {
          onConflict: 'wethod_source,wethod_code',
        });
        if (error) throw error;
      }
      showToast(`Import completato ✓ ${summary.newRows} nuovi, ${summary.updates} aggiornati, ${summary.unmatched} non associati, ${createdSuppliers} nuovi supplier, ${createdLinks} collegamenti Wethod creati.`);
      resetFile();
    } catch (error) {
      showToast('Errore: ' + errorMessage(error), true);
    } finally { setBusy(false); }
  }

  return (
    <>
      <Topbar label="Budget" href="/budget/overview" variant="back" />
      <main className="budget-import-page">
        <div className="budget-import-shell">
          <header className="import-head">
            <p className="import-eyebrow">Budget · Wethod</p>
            <h1>Importa <em>ordini</em></h1>
            <p>Seleziona il pannello Wethod e carica il relativo export. Gli ordini saranno distribuiti automaticamente tra i budget della scuola di destinazione tramite Job_Order. Boarding utilizza i budget di Venezia.</p>
          </header>
          <section className="import-card">
            <div className="step"><b>1</b><span><strong>Seleziona il pannello Wethod</strong><small>Boarding è una sorgente separata, associata esclusivamente a Venezia.</small></span></div>
            <div className="school-grid">
              {(Object.keys(SOURCE_META) as WethodSource[]).map((key) => {
                const meta = SOURCE_META[key];
                return <button key={key} type="button" disabled={busy} className={'school-option' + (source === key ? ' selected' : '')}
                  style={{ ['--school' as string]: meta.color, ['--school-soft' as string]: meta.soft } as React.CSSProperties}
                  onClick={() => chooseSource(key)}><i /><span>{meta.name}</span>{source === key ? <b>Selezionata</b> : null}</button>;
              })}
            </div>
          </section>
          <section className={'import-card' + (!source ? ' disabled' : '')}>
            <div className="step"><b>2</b><span><strong>Carica l'export Wethod</strong><small>Formati accettati: XLSX, XLS e CSV. Dimensione massima 10 MB.</small></span></div>
            {source && <div className="target-banner"><strong>Pannello: {SOURCE_META[source].name}</strong><span>Destinazione: H-IS {SOURCE_META[source].destination === 'rosa' ? 'Rosà' : SOURCE_META[source].destination === 'venezia' ? 'Venezia' : 'Vicenza'}. Le commesse vengono cercate solo nei budget di questa scuola.</span></div>}
            <label className="file-picker import-file">
              <input key={fileKey} type="file" accept=".xlsx,.xls,.csv" disabled={!source || busy} onChange={(event) => void analyse(event.target.files?.[0] ?? null)} />
              <span className="file-picker-button">{fileName ? 'Cambia file' : 'Scegli file'}</span>
              <span className="file-picker-name">{busy ? 'Operazione in corso…' : fileName || 'Nessun file selezionato'}</span>
            </label>
          </section>
          {matches.length > 0 && <section className="import-card">
            <div className="step"><b>3</b><span><strong>Verifica e conferma</strong><small>Nessun dato viene scritto prima della conferma.</small></span></div>
            <div className="summary-grid">
              <div><span>Ordini letti</span><b>{summary.total}</b></div>
              <div className="good"><span>Nuovi</span><b>{summary.newRows}</b></div>
              <div><span>Da aggiornare</span><b>{summary.updates}</b></div>
              <div className="warn"><span>Non associati</span><b>{summary.unmatched}</b></div>
              <div><span>Valore nuovi</span><b>{eur.format(summary.value)}</b></div>
            </div>
            {(skipped || duplicates) ? <p className="import-warning">{skipped ? `${skipped} righe senza Code o Job_Order sono state ignorate. ` : ''}{duplicates ? `${duplicates} Code ripetuti nel file: è stata mantenuta l'ultima riga.` : ''}</p> : null}
            <div className="preview-wrap"><table><thead><tr><th>Code</th><th>Job Order</th><th>Budget</th><th>Commessa</th><th>Fornitore</th><th>Valore</th><th>Esito</th></tr></thead><tbody>
              {matches.slice(0, 100).map((row) => <tr key={row.wethodCode}><td>{row.wethodCode}</td><td>{row.jobOrder}</td><td>{row.budgetName ?? '—'}</td><td>{row.lineName ?? '—'}</td><td>{row.supplier || '—'}</td><td>{eur.format(row.value)}</td><td><span className={'result ' + (!row.matched ? 'unmatched' : row.existing ? 'update' : 'new')}>{!row.matched ? 'Non associato' : row.existing ? 'Aggiorna' : 'Nuovo'}</span></td></tr>)}
            </tbody></table>{matches.length > 100 && <p>Anteprima delle prime 100 righe su {matches.length}.</p>}</div>
            <div className="import-actions"><button type="button" className="btn-quiet" onClick={resetFile} disabled={busy}>Annulla</button><button type="button" className="btn-primary" onClick={() => void runImport()} disabled={busy || summary.newRows + summary.updates === 0}>{busy ? 'Importazione…' : `Importa ${summary.newRows} nuovi e aggiorna ${summary.updates}`}</button></div>
          </section>}
        </div>
        {toastNode}
      </main>
      <style>{`
        .budget-import-page{min-height:100vh;background:#f7f5f2;padding:44px 22px 80px;color:#2c2927}.budget-import-shell{max-width:1180px;margin:0 auto}.import-head{margin-bottom:26px}.import-eyebrow{margin:0 0 8px;color:#8b1a2b;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}.import-head h1{margin:0;font-size:44px;line-height:1.05}.import-head h1 em{color:#8b1a2b;font-family:Georgia,serif;font-weight:500}.import-head>p:last-child{max-width:780px;color:#6b6360;line-height:1.6}.import-card{background:#fff;border:1px solid #e8e2de;border-radius:20px;padding:24px;margin-top:18px;box-shadow:0 10px 28px rgba(44,30,26,.05)}.import-card.disabled{opacity:.55}.step{display:flex;align-items:flex-start;gap:14px;margin-bottom:20px}.step>b{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#8b1a2b;color:#fff}.step span{display:flex;flex-direction:column;gap:4px}.step strong{font-size:17px}.step small{color:#756d69}.school-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.school-option{min-height:88px;border:1.5px solid #e4ddda;border-radius:15px;background:#fff;padding:18px;text-align:left;display:flex;align-items:center;gap:12px;cursor:pointer;min-width:0;flex-wrap:wrap}.school-option i{width:16px;height:16px;flex:0 0 16px;border:4px solid color-mix(in srgb,var(--school) 65%,#aaa);border-radius:50%;background:var(--school)}.school-option span{font-size:16px;font-weight:750}.school-option b{margin-left:auto;font-size:11px;color:var(--school)}.school-option.selected{border-color:var(--school);background:var(--school-soft)}.school-option:disabled{opacity:.6;cursor:not-allowed}.target-banner{display:flex;flex-direction:column;gap:3px;background:#f9eff0;border-left:4px solid #8b1a2b;padding:13px 15px;border-radius:9px;margin-bottom:16px}.target-banner span{font-size:13px;color:#6b6360}.import-file{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:52px;box-sizing:border-box;padding:6px;border:1px solid #E5DEDA;border-radius:13px;background:#FAF9F8;cursor:pointer;overflow:hidden}.import-file input[type="file"]{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}.import-file .file-picker-button{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:0 15px;border-radius:9px;background:#8B1A2B;color:#fff;font-size:13px;font-weight:700;white-space:nowrap}.import-file .file-picker-name{flex:1;min-width:0;padding-right:8px;color:#6B6360;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.summary-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:18px}.summary-grid>div{background:#f8f6f4;border:1px solid #ebe5e1;border-radius:12px;padding:13px}.summary-grid span{display:block;color:#736a66;font-size:12px}.summary-grid b{display:block;margin-top:4px;font-size:22px}.summary-grid .good b{color:#166c51}.summary-grid .warn b{color:#a35c08}.import-warning{color:#8a5a12;background:#fff5da;padding:10px 12px;border-radius:9px;font-size:13px}.preview-wrap{overflow:auto;border:1px solid #e8e2de;border-radius:13px}.preview-wrap table{width:100%;border-collapse:collapse;font-size:13px}.preview-wrap th,.preview-wrap td{padding:10px 12px;border-bottom:1px solid #eee8e4;text-align:left;white-space:nowrap}.preview-wrap th{background:#f8f6f4;font-size:11px;text-transform:uppercase;letter-spacing:.05em}.preview-wrap>p{padding:8px 12px;margin:0;color:#756d69;font-size:12px}.result{font-weight:750;font-size:12px}.result.new{color:#166c51}.result.update{color:#3c5a8a}.result.unmatched{color:#a32d2d}.import-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}.budget-import-page .btn-primary{appearance:none;border:0;border-radius:12px;background:#8B1A2B;color:#fff;min-height:42px;padding:0 18px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(139,26,43,.14);transition:all .16s ease}.budget-import-page .btn-primary:hover:not(:disabled){background:#731522;transform:translateY(-1px);box-shadow:0 6px 16px rgba(139,26,43,.20)}.budget-import-page .btn-quiet{appearance:none;border:1px solid #D8CFCA;border-radius:12px;background:#fff;color:#4E4743;min-height:42px;padding:0 18px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:all .16s ease}.budget-import-page .btn-quiet:hover:not(:disabled){border-color:#BDAEAA;background:#F8F5F3;color:#292524}.budget-import-page .btn-primary:disabled,.budget-import-page .btn-quiet:disabled{opacity:.55;cursor:not-allowed;transform:none;box-shadow:none}@media(max-width:1000px){.school-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:800px){.summary-grid{grid-template-columns:1fr}.import-head h1{font-size:34px}.import-actions{flex-direction:column-reverse}.import-actions button{width:100%}}@media(max-width:520px){.school-grid{grid-template-columns:1fr}}
      `}</style>
    </>
  );
}
export default function BudgetImportClient() {
  return <AuthGuard roles={['owner', 'superadmin', 'controller']}><Inner /></AuthGuard>;
}
