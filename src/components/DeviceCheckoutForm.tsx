'use client';
/* Shared device Check-in / Check-out form (students & employees).
   Faithful port of modulo-student.html / modulo-employee.html. */
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AuthGuard from '@/components/AuthGuard';
import SignaturePad, { type SignaturePadHandle } from '@/components/SignaturePad';
import QrScanner from '@/components/QrScanner';
import AssetIdField from '@/components/AssetIdField';
import { useToast } from '@/components/useToast';
import { compressImage } from '@/lib/image';
import { submitForm } from '@/lib/auth';
import { compactSignature, logStudentDevice } from '@/lib/deviceLog';
import { notifyPowerAutomate, splitDataUrl } from '@/lib/powerAutomate';
import {
  type DraftSummary,
  type DamageCategory,
  type AccidentalDamageType,
  deleteDraft,
  loadDraft,
  saveDraft,
} from '@/lib/deviceDrafts';


export interface DeviceDef {
  name: string;
  icon: React.ReactNode;
}

export interface CheckoutConfig {
  kind: 'student' | 'employee';
  roles: string[];
  backHref: string;
  backLabel: string;
  headerIcon: React.ReactNode;
  headerTitle: string;
  detailsIcon: React.ReactNode;
  detailsTitle: string;
  companyLabel: string; // "School" | "Company"
  formTypeByOp: Record<string, string>;
  devices: DeviceDef[];
  needsId: string[];
  needsPhotos: string[];
  signers: { label: string; icon: React.ReactNode }[];
  signerCols: 2 | 3;
  hasQR: boolean;
  hasParents: boolean;
}

interface DeviceState {
  assetId: string;
  images: string[];
  hasDamage: boolean;
  damagePhotos: string[];

  damageCategory?: DamageCategory | null;
  accidentalDamageType?: AccidentalDamageType | null;
  damageNotes?: string;
  damageAmount?: number;
  damageChecked?: boolean;
}

/* HIS convention: Check-out = device handed TO the {kind} (delivery),
   Check-in = device given BACK to IT (return). */
const OPTIONS: { value: 'Check-in' | 'Check-out'; icon: React.ReactNode; sub: (kind: string) => string }[] = [
  {
    value: 'Check-out',
    icon: (
      <svg viewBox="0 0 24 24">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    sub: (k) => `The ${k} receives the device from IT`,
  },
  {
    value: 'Check-in',
    icon: (
      <svg viewBox="0 0 24 24">
        <polyline points="1 4 1 10 7 10" />
        <path d="M3.51 15a9 9 0 1 0 .49-3.51" />
      </svg>
    ),
    sub: (k) => `The ${k} gives the device back to IT`,
  },
];

const OP_TITLE: Record<'Check-in' | 'Check-out', string> = { 'Check-out': 'Check-out · Delivery', 'Check-in': 'Check-in · Return' };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
/** Front + back of every MacBook / iPad. */
const MIN_DEVICE_PHOTOS = 2;

function calculateDamageAmount(
  category?: DamageCategory | null,
  damageType?: AccidentalDamageType | null,
): number {
  if (category !== 'accidental') return 0;

  switch (damageType) {
    case 'screen':
    case 'keyboard':
      return 99;

    case 'liquid':
      return 259;

    case 'other':
      return 259;

    default:
      return 0;
  }
}

/** Red asterisk on required labels. */
const Req = () => (
  <span className="f-req" aria-hidden="true">
    *
  </span>
);
const Err = ({ msg }: { msg?: string }) =>
  msg ? (
    <small className="f-err" role="alert">
      {msg}
    </small>
  ) : null;

/* Two tiles: "Camera" opens the camera directly (capture="environment" —
   on Android a plain multi-file input only offers the gallery / Google
   Photos), "Gallery" picks existing photos, several at once. */
function PhotoGrid({ photos, onAdd, onDelete }: { photos: string[]; onAdd: (files: FileList) => void; onDelete: (i: number) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length) onAdd(e.target.files);
    e.target.value = '';
  };
  return (
    <div className="photo-grid" style={{ marginTop: 0 }}>
      {photos.map((src, i) => (
        <div className="photo-thumb" key={i}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`photo ${i + 1}`} />
          <button type="button" className="del-btn" onClick={() => onDelete(i)} aria-label="Remove photo">
            <svg viewBox="0 0 24 24">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      ))}
      {photos.length < 10 && (
        <>
          <button type="button" className="add-photo" onClick={() => cameraRef.current?.click()}>
            <svg viewBox="0 0 24 24" style={{ width: 20, height: 20 }}>
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            Camera
          </button>
          <button type="button" className="add-photo" onClick={() => galleryRef.current?.click()}>
            <svg viewBox="0 0 24 24" style={{ width: 20, height: 20 }}>
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            Gallery
          </button>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={handle} />
          <input ref={galleryRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handle} />
        </>
      )}
    </div>
  );
}

const onActivate = (fn: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
};

export default function DeviceCheckoutForm({
  config,
}: {
  config: CheckoutConfig;
}) {
  const { showToast, toastNode } = useToast();

  const sigRef = useRef<SignaturePadHandle>(null);

  const [op, setOp] = useState<'Check-in' | 'Check-out' | null>(null);
  const [fixedOp, setFixedOp] = useState(false);

  const isStudentCheckin =
    config.kind === 'student' && op === 'Check-in';


  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [org, setOrg] = useState(''); // school or company
  const [email1, setEmail1] = useState('');
  const [email2, setEmail2] = useState('');

  const [selected, setSelected] = useState<string[]>([]);
  const [details, setDetails] = useState<Record<string, DeviceState>>({});
  const [signer, setSigner] = useState<string | null>(null);
  const [banner, setBanner] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasSig, setHasSig] = useState(false);
  // After the first submit attempt the missing fields are shown in red.
  const [tried, setTried] = useState(false);
  // Draft being completed (migration 0024): opened from /device-drafts.
  const [draft, setDraft] = useState<Pick<DraftSummary, 'id' | 'label' | 'created_by_name' | 'updated_at'> | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  const applyOpFromUrl = () => {
    const p = new URLSearchParams(window.location.search).get('op');
    if (p === 'checkin' || p === 'checkout') {
      setOp(p === 'checkin' ? 'Check-in' : 'Check-out');
      setFixedOp(true);
    } else {
      setOp(null);
      setFixedOp(false);
    }
  };

  useEffect(() => {
    applyOpFromUrl();
  }, []);

  /* ?draft=<id>: fill the form from a saved draft (everything but the signature). */
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('draft');
    if (!id) return;
    let active = true;
    loadDraft(id)
      .then((d) => {
        if (!active) return;
        if (!d || d.kind !== config.kind) {
          showToast('Draft not found: it was already sent or it expired.', true);
          setDraftParam(null);
          return;
        }
        const v = (d.data ?? {}) as Partial<typeof d.data>;
        setOp(d.operation);
        setFixedOp(true);
        setFirstName(v.firstName ?? '');
        setLastName(v.lastName ?? '');
        setEmail(v.email ?? '');
        setOrg(v.org ?? '');
        setEmail1(v.email1 ?? '');
        setEmail2(v.email2 ?? '');
        setSelected(Array.isArray(v.selected) ? v.selected : []);
        setDetails((v.details ?? {}) as Record<string, DeviceState>);
        setSigner(v.signer ?? null);
        setDraft({ id: d.id, label: d.label, created_by_name: d.created_by_name, updated_at: d.updated_at });
      })
      .catch((e: Error) => active && showToast(e.message, true));
    return () => {
      active = false;
    };
  }, [config.kind, showToast]);

  /** Keeps ?draft= in the address in step with the draft being edited. */
  function setDraftParam(id: string | null) {
    try {
      const u = new URL(window.location.href);
      if (id) u.searchParams.set('draft', id);
      else u.searchParams.delete('draft');
      window.history.replaceState(null, '', u.toString());
    } catch {
      /* ignore */
    }
  }

  /* Wrong operation opened from the hub: switch without losing what was typed. */
  function switchOp(next: 'Check-in' | 'Check-out') {
    setOp(next);
    try {
      const u = new URL(window.location.href);
      u.searchParams.set('op', next === 'Check-in' ? 'checkin' : 'checkout');
      window.history.replaceState(null, '', u.toString());
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function getState(dev: string): DeviceState {
    return details[dev] || { assetId: '', images: [], hasDamage: false, damagePhotos: [] };
  }
  function setState(dev: string, patch: Partial<DeviceState>) {
    setDetails((d) => ({ ...d, [dev]: { ...getState(dev), ...patch } }));
  }

  function toggleDevice(dev: string) {
    setSelected((s) => (s.includes(dev) ? s.filter((x) => x !== dev) : [...s, dev]));
  }

  async function addPhotos(dev: string, key: 'images' | 'damagePhotos', files: FileList) {
    const st = getState(dev);
    const next = [...st[key]];
    for (const f of Array.from(files)) {
      const c = await compressImage(f);
      if (c) next.push(c);
    }
    setState(dev, { [key]: next } as Partial<DeviceState>);
  }

  function buildDevicePayload() {
    const out: Record<string, unknown> = {};
    config.needsId.forEach((dev) => {
      if (!selected.includes(dev)) return;
      const st = getState(dev);
      const entry: Record<string, unknown> = { asset_id: st.assetId.trim() };
      if (config.needsPhotos.includes(dev)) {
  entry.images = st.images;
  entry.has_damage = st.hasDamage;
  entry.damage_photos = st.hasDamage ? st.damagePhotos : [];

  if (
    config.kind === 'student' &&
    op === 'Check-in' &&
    dev === 'MacBook'
  ) {
    entry.damage_category =
      st.hasDamage ? st.damageCategory ?? null : null;

    entry.accidental_damage_type =
      st.hasDamage && st.damageCategory === 'accidental'
        ? st.accidentalDamageType ?? null
        : null;

    entry.damage_notes =
      st.hasDamage ? st.damageNotes?.trim() ?? '' : '';

    entry.damage_amount =
      st.hasDamage
        ? calculateDamageAmount(
            st.damageCategory,
            st.accidentalDamageType,
          )
        : 0;
  }
}
      out[dev] = entry;
    });
    return out;
  }

  function buildAllPhotos() {
    const out: { name: string; category: string; device: string; data: string }[] = [];
    config.needsId.forEach((dev) => {
      if (!selected.includes(dev) || !config.needsPhotos.includes(dev)) return;
      const key = dev.replace(/\s/g, '_');
      const st = getState(dev);
      st.images.forEach((data, i) => out.push({ name: `${key}_photo_${i + 1}.jpg`, category: 'device', device: dev, data }));
      if (st.hasDamage) st.damagePhotos.forEach((data, i) => out.push({ name: `${key}_damage_${i + 1}.jpg`, category: 'damage', device: dev, data }));
    });
    return out;
  }

  function resetForm() {
    setFirstName('');
    setLastName('');
    setEmail('');
    setOrg('');
    setEmail1('');
    setEmail2('');
    setSelected([]);
    setDetails({});
    setSigner(null);
    setBanner('');
    setTried(false);
    sigRef.current?.clear();
    setHasSig(false);
    setDraft(null);
    setDraftParam(null);
    applyOpFromUrl();
    window.scrollTo(0, 0);
  }

  /* Save as draft: everything typed/scanned so far, photos included, never
     the signature. Then the form is cleared for the next student. */
  async function handleSaveDraft() {
    if (!op) return showToast('Select delivery or return first.', true);
    if (!firstName.trim() && !lastName.trim() && !email.trim()) return showToast('Scan the QR or enter at least the name or the email.', true);
    setBusy(true);
    try {
      const who = `${firstName.trim()} ${lastName.trim()}`.trim() || email.trim();
      await saveDraft(draft?.id ?? null, config.kind, op, { firstName, lastName, email, org, email1, email2, selected, details, signer });
      resetForm();
      setSavedNotice(`Draft saved: ${who}. Open it from Drafts when the ${config.kind} is here, sign and send.`);
    } catch (e) {
      showToast('Draft not saved: ' + (e as Error).message, true);
    }
    setBusy(false);
  }

  function handleQr(raw: string): boolean {
    try {
      const d = JSON.parse(raw) as Record<string, string>;
      if (d.nome === undefined) return false;
      if (d.nome) setFirstName(d.nome);
      if (d.cognome) setLastName(d.cognome);
      if (d.email) setEmail(d.email);
      if (d.email1) setEmail1(d.email1);
      if (d.email2) setEmail2(d.email2);
      if (d.scuola) {
        const match = ['H-INTERNATIONAL SCHOOL SRL', 'H-INTERNATIONAL SCHOOL VICENZA SRL', 'H-INTERNATIONAL SCHOOL ROSÀ SRL'].find((o) =>
          o.toLowerCase().includes(d.scuola.toLowerCase()),
        );
        if (match) setOrg(match);
      }
      setBanner(`Data loaded: ${d.nome || ''} ${d.cognome || ''}`.trim());
      window.setTimeout(() => setBanner(''), 6000);
      showToast('QR scanned successfully ✓');
      return true;
    } catch {
      return false;
    }
  }

  /* Every field is required (the second parent email only if typed must
     be valid). Keys match the data-req attribute of each block, in page
     order, so the first one can be scrolled into view. */
  function validate(): [string, string][] {
    const e: [string, string][] = [];
    if (!op) e.push(['op', 'Select the operation type.']);
    if (!firstName.trim()) e.push(['firstName', 'Enter the first name.']);
    if (!lastName.trim()) e.push(['lastName', 'Enter the last name.']);
    if (!email.trim()) e.push(['email', 'Enter the email.']);
    else if (!EMAIL_RE.test(email.trim())) e.push(['email', 'This email is not valid.']);
    if (!org) e.push(['org', config.kind === 'student' ? 'Select the school.' : 'Select the company.']);
    if (config.hasParents) {
      if (!email1.trim()) e.push(['parent1', 'Enter at least one parent email.']);
      else if (!EMAIL_RE.test(email1.trim())) e.push(['parent1', 'This email is not valid.']);
      if (email2.trim() && !EMAIL_RE.test(email2.trim())) e.push(['parent2', 'This email is not valid.']);
    }
    if (selected.length === 0) e.push(['devices', 'Select at least one device.']);
    for (const dev of config.needsId) {
      if (!selected.includes(dev)) continue;
      const st = getState(dev);
      if (!st.assetId.trim()) e.push([`id:${dev}`, `Enter the ${dev} asset ID.`]);
      if (config.needsPhotos.includes(dev)) {
  if (st.images.length < MIN_DEVICE_PHOTOS) {
    e.push([
      `photos:${dev}`,
      `Add the front and back photos of the ${dev} (at least ${MIN_DEVICE_PHOTOS}).`,
    ]);
  }

  const studentMacCheckin =
    config.kind === 'student' &&
    op === 'Check-in' &&
    dev === 'MacBook';

  if (studentMacCheckin) {
    if (!st.damageChecked) {
      e.push([
        `damageChoice:${dev}`,
        'Indicate whether the MacBook has any damage.',
      ]);
    }

    if (st.damageChecked && st.hasDamage) {
      if (!st.damageCategory) {
        e.push([
          `damageCategory:${dev}`,
          'Select Technical issue or Accidental damage.',
        ]);
      }

      if (
        st.damageCategory === 'accidental' &&
        !st.accidentalDamageType
      ) {
        e.push([
          `damageType:${dev}`,
          'Select the type of accidental damage.',
        ]);
      }
    }
  }

  if (st.hasDamage && st.damagePhotos.length === 0) {
    e.push([
      `damage:${dev}`,
      'Add at least one photo of the damage.',
    ]);
  }
}
    }
    if (!signer) e.push(['signer', 'Select who is signing.']);
    if (!hasSig) e.push(['signature', 'The signature is required.']);
    return e;
  }

  const errors = tried ? Object.fromEntries(validate().map(([k, m]) => [k, m])) : ({} as Record<string, string>);
  const bad = (k: string) => (errors[k] ? ' f-bad' : '');

  async function handleSubmit() {
    const missing = validate();
    if (missing.length) {
      setTried(true);
      showToast(missing.length === 1 ? missing[0][1] : `Please complete all required fields (${missing.length} missing).`, true);
      const first = document.querySelector(`[data-req="${CSS.escape(missing[0][0])}"]`);
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!op || !signer || !sigRef.current) return;

    setBusy(true);
    try {
      const base = {
        timestamp: new Date().toISOString(),
        operation: op,
        type: config.kind,
        devices: selected,
        device_details: buildDevicePayload(),
        signed_by: signer,
        signature: sigRef.current.toDataURL(),
      };
      const payload =
        config.kind === 'student'
          ? {
              ...base,
              student: { first_name: firstName.trim(), last_name: lastName.trim(), email: email.trim(), school: org },
              parents: { email_1: email1.trim(), email_2: email2.trim() },
              all_photos: buildAllPhotos(),
            }
          : {
              ...base,
              employee: { first_name: firstName.trim(), last_name: lastName.trim(), email: email.trim(), company: org },
            };
      const draftId = draft?.id;
      await submitForm(config.formTypeByOp[op], payload, undefined, draftId);

      // Sent: the draft must disappear. submit-form already deleted it on the
      // server; delete it here too and check it is really gone.
      let draftLeft = false;
      if (draftId) draftLeft = !(await deleteDraft(draftId).catch(() => false));

      // After the form is sent: (1) student forms keep a row in
      // `student_device_log`; (2) every form is forwarded to Power Automate.
      // Both run in parallel and only warn on failure — the form is already sent.
      const assetId = (dev: string) => (selected.includes(dev) ? getState(dev).assetId.trim() : '');
      const formType = config.formTypeByOp[op];

      const logTask = async () => {
  if (config.kind !== 'student') return;

  // Recupera le informazioni del MacBook selezionato
  const macbookState = selected.includes('MacBook')
    ? getState('MacBook')
    : null;

  // La gestione dettagliata dei danni riguarda
  // il Check-in degli studenti
  const isDamageCheckin =
    config.kind === 'student' &&
    op === 'Check-in';

  // Presenza di danni
  const hasDamage =
    isDamageCheckin && macbookState
      ? macbookState.hasDamage
      : null;

  // Registrazione nello storico assegnazioni
  await logStudentDevice({
    operation: op,
    student_email: email.trim(),
    school: org,

    macbook_id: assetId('MacBook') || null,
    ipad_id: assetId('iPad') || null,

    signed_by: signer,
    signature: await compactSignature(base.signature),

    // Accessori
    macbook_charger: selected.includes('MacBook Charger'),
    ipad_charger: selected.includes('iPad Charger'),
    macbook_cable: selected.includes('MacBook Cable'),
    ipad_cable: selected.includes('iPad Cable'),

    // Presenza di danni
    has_damage: hasDamage,

    // Categoria: tecnico / accidentale
    damage_category: hasDamage
      ? macbookState?.damageCategory ?? null
      : null,

    // Tipologia del danno accidentale
    accidental_damage_type:
      hasDamage && macbookState?.damageCategory === 'accidental'
        ? macbookState.accidentalDamageType ?? null
        : null,

    // Note sul danno
    damage_notes: hasDamage
      ? macbookState?.damageNotes?.trim() || null
      : null,

    // Importo della franchigia
    damage_amount: hasDamage
      ? calculateDamageAmount(
          macbookState?.damageCategory,
          macbookState?.accidentalDamageType
        )
      : hasDamage === false
        ? 0
        : null,

    // Il pagamento verrà aggiornato successivamente
    // dallo Storico Assegnazioni
    damage_paid: null,
  });
};

      const paTask = async () => {
        const sigJpeg = (await compactSignature(base.signature, 640, 0.8, 'image/jpeg')) ?? '';
        const sig = splitDataUrl(sigJpeg);
        await notifyPowerAutomate({
          form_type: formType,
          operation: op,
          operation_label: op === 'Check-out' ? 'Consegna' : 'Restituzione',
          type: config.kind,
          timestamp: base.timestamp,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          school_or_company: org,
          parent_email_1: config.kind === 'student' ? email1.trim() : '',
          parent_email_2: config.kind === 'student' ? email2.trim() : '',
          devices: selected,
          macbook_id: assetId('MacBook'),
          ipad_id: assetId('iPad'),
          accessories_id: assetId('Accessories'),
          macbook_charger: selected.includes('MacBook Charger'),
          ipad_charger: selected.includes('iPad Charger'),
          macbook_cable: selected.includes('MacBook Cable'),
          ipad_cable: selected.includes('iPad Cable'),
          device_details: base.device_details,
          signed_by: signer,
          signature_data_url: sigJpeg,
          signature_base64: sig.base64,
          signature_mime: sig.mime,
          photos: (config.kind === 'student' ? buildAllPhotos() : []).map((ph) => {
            const p = splitDataUrl(ph.data);
            return { name: ph.name, category: ph.category, device: ph.device, mime: p.mime, base64: p.base64 };
          }),
        });
      };

      const [logRes, paRes] = await Promise.allSettled([logTask(), paTask()]);
      const warnings: string[] = [];
      if (logRes.status === 'rejected') {
        warnings.push('device log');
        console.error('student_device_log insert failed', logRes.reason);
      }
      if (paRes.status === 'rejected') {
        warnings.push('Power Automate');
        console.error('Power Automate notification failed', paRes.reason);
      }
      if (draftLeft) warnings.push('deleting the draft (delete it from Drafts)');
      if (warnings.length) showToast(`Form submitted ✓ — but ${warnings.join(' and ')} failed`, true);
      else showToast(draftId ? 'Form submitted ✓ — draft deleted' : 'Form submitted ✓');
      resetForm();
    } catch (e) {
      showToast('Submission failed: ' + (e as Error).message, true);
    }
    setBusy(false);
  }

  const orgOptions = ['H-INTERNATIONAL SCHOOL SRL', 'H-INTERNATIONAL SCHOOL VICENZA SRL', 'H-INTERNATIONAL SCHOOL ROSÀ SRL'];

  return (
    <AuthGuard roles={config.roles} perm={config.kind === 'student' ? 'it.checkin_student' : 'it.checkin_employee'}>
      <div className="form-page">
        <Link className="back-link" href={config.backHref}>
          <svg viewBox="0 0 24 24">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          {config.backLabel}
        </Link>

        <div className={'page-header' + (op === 'Check-out' ? ' op-out' : op === 'Check-in' ? ' op-in' : '')}>
          <div className="logo">{config.headerIcon}</div>
          <div>
            <span className="op-eyebrow">{config.headerTitle}</span>
            <h1>{op ? OP_TITLE[op] : 'Delivery or return?'}</h1>
            <p>{op ? OPTIONS.find((o) => o.value === op)?.sub(config.kind) : 'Choose the operation below'}</p>
          </div>
        </div>

        <div className="draft-links">
          <Link href="/device-drafts">Drafts / Bozze →</Link>
        </div>

        {savedNotice ? (
          <div className="draft-saved" role="status">
            <span>{savedNotice}</span>
            <Link href="/device-drafts">Go to drafts</Link>
            <button type="button" onClick={() => setSavedNotice('')} aria-label="Close">
              ×
            </button>
          </div>
        ) : null}

        {draft ? (
          <div className="draft-banner" role="status">
            <b>Draft: {draft.label}</b>
            <span>
              Prepared{draft.created_by_name ? ` by ${draft.created_by_name}` : ''} · last change{' '}
              {new Date(draft.updated_at).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}. Check the
              data, collect the signature and send: the draft is deleted when the form is sent.
            </span>
          </div>
        ) : null}

        {op && fixedOp ? (
          <div className={'op-banner ' + (op === 'Check-out' ? 'out' : 'in')} role="status">
            <span>
              You are recording a <b>{op === 'Check-out' ? 'DELIVERY' : 'RETURN'}</b> ({op.toLowerCase()}): the {config.kind}{' '}
              {op === 'Check-out' ? 'receives the device from IT' : 'gives the device back to IT'}.
            </span>
            <button type="button" onClick={() => switchOp(op === 'Check-out' ? 'Check-in' : 'Check-out')}>
              Switch to {op === 'Check-out' ? 'return (check-in)' : 'delivery (check-out)'}
            </button>
          </div>
        ) : null}

        <div className="form-wrap">
          {!fixedOp && (
            <div className={'section' + bad('op')} data-req="op">
              <div className="section-title">
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="16" />
                  <line x1="8" y1="12" x2="16" y2="12" />
                </svg>
                Operation type <Req />
              </div>
              <div className="big-selector">
                {OPTIONS.map((o) => (
                  <div
                    key={o.value}
                    className={'big-option' + (op === o.value ? ' selected' : '')}
                    role="button"
                    tabIndex={0}
                    aria-pressed={op === o.value}
                    onClick={() => setOp(o.value)}
                    onKeyDown={onActivate(() => setOp(o.value))}
                  >
                    {o.icon}
                    <span className="opt-label">{OP_TITLE[o.value]}</span>
                    <span className="opt-sub">{o.sub(config.kind)}</span>
                  </div>
                ))}
              </div>
              <Err msg={errors.op} />
            </div>
          )}

          {op && (
            <>
              {config.hasQR && <QrScanner onScan={handleQr} onError={(m) => showToast(m, true)} hint="Point camera at student's QR code" title="Scan student QR (optional)" banner={banner} />}

              {/* Details */}
              <div className="section">
                <div className="section-title">
                  {config.detailsIcon}
                  {config.detailsTitle}
                </div>
                <div className="row2">
                  <div className={'field' + bad('firstName')} data-req="firstName">
                    <label>
                      First name <Req />
                    </label>
                    <input type="text" required placeholder={config.kind === 'student' ? 'e.g. Marco' : 'e.g. Laura'} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                    <Err msg={errors.firstName} />
                  </div>
                  <div className={'field' + bad('lastName')} data-req="lastName">
                    <label>
                      Last name <Req />
                    </label>
                    <input type="text" required placeholder={config.kind === 'student' ? 'e.g. Rossi' : 'e.g. Bianchi'} value={lastName} onChange={(e) => setLastName(e.target.value)} />
                    <Err msg={errors.lastName} />
                  </div>
                </div>
                <div className={'field' + bad('email')} data-req="email">
                  <label>
                    {config.kind === 'student' ? 'Student email' : 'Work email'} <Req />
                  </label>
                  <input type="email" required placeholder={config.kind === 'student' ? 'student@email.com' : 'employee@school.com'} value={email} onChange={(e) => setEmail(e.target.value)} />
                  <Err msg={errors.email} />
                </div>
                <div className={'field' + bad('org')} data-req="org">
                  <label>
                    {config.companyLabel} <Req />
                  </label>
                  <select required value={org} onChange={(e) => setOrg(e.target.value)}>
                    <option value="" disabled>
                      {config.kind === 'student' ? 'Select school…' : 'Select company…'}
                    </option>
                    {orgOptions.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                  <Err msg={errors.org} />
                </div>
              </div>

              {/* Parent emails (student only) */}
              {config.hasParents && (
                <div className="section">
                  <div className="section-title">
                    <svg viewBox="0 0 24 24">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                    Parent emails
                  </div>
                  <div className={'field' + bad('parent1')} data-req="parent1">
                    <label>
                      Parent email 1 <Req />
                    </label>
                    <input type="email" required placeholder="parent1@email.com" value={email1} onChange={(e) => setEmail1(e.target.value)} />
                    <Err msg={errors.parent1} />
                  </div>
                  <div className={'field' + bad('parent2')} data-req="parent2">
                    <label>
                      Parent email 2 <span style={{ fontWeight: 400 }}>(optional)</span>
                    </label>
                    <input type="email" placeholder="parent2@email.com" value={email2} onChange={(e) => setEmail2(e.target.value)} />
                    <Err msg={errors.parent2} />
                  </div>
                </div>
              )}

              {/* Devices */}
              <div className={'section' + bad('devices')} data-req="devices">
                <div className="section-title">
                  <svg viewBox="0 0 24 24">
                    <rect x="5" y="2" width="14" height="20" rx="2" />
                    <line x1="12" y1="18" x2="12.01" y2="18" />
                  </svg>
                  Devices <Req />
                </div>
                <div className="device-grid">
                  {config.devices.map((d) => (
                    <div
                      key={d.name}
                      className={'device-item' + (selected.includes(d.name) ? ' selected' : '')}
                      role="button"
                      tabIndex={0}
                      aria-pressed={selected.includes(d.name)}
                      onClick={() => toggleDevice(d.name)}
                      onKeyDown={onActivate(() => toggleDevice(d.name))}
                    >
                      {d.icon}
                      <span className="dev-name">{d.name}</span>
                    </div>
                  ))}
                </div>
                <Err msg={errors.devices} />
                <div style={{ marginTop: selected.some((s) => config.needsId.includes(s)) ? '.625rem' : 0 }}>
                  {config.needsId
                    .filter((dev) => selected.includes(dev))
                    .map((dev) => {
                      const st = getState(dev);
                      const photos = config.needsPhotos.includes(dev);
                      return (
                        <div className="device-detail" key={dev}>
                          <div className="device-detail-name">{dev}</div>
                          <div className={'device-field' + bad(`id:${dev}`)} data-req={`id:${dev}`}>
                            <label>
                              Asset ID <Req />
                            </label>
                            <AssetIdField
                              value={st.assetId}
                              placeholder="Type the ID or scan the QR"
                              onChange={(v) => setState(dev, { assetId: v })}
                              onError={(m) => showToast(m, true)}
                              onScanned={(id) => showToast(`${dev}: asset ID ${id} ✓`)}
                            />
                            <Err msg={errors[`id:${dev}`]} />
                          </div>
                          {photos && (
                            <>
                              <div className={'f-block' + bad(`photos:${dev}`)} data-req={`photos:${dev}`}>
                                <span className="subsection-label">
                                  Front &amp; Back Images — {dev} <Req />
                                </span>
                                <PhotoGrid photos={st.images} onAdd={(f) => addPhotos(dev, 'images', f)} onDelete={(i) => setState(dev, { images: st.images.filter((_, x) => x !== i) })} />
                                <Err msg={errors[`photos:${dev}`]} />
                              </div>
                              {isStudentCheckin && dev === 'MacBook' ? (
  <>
    {/* Damage presence */}
    <div className={'f-block' + bad(`damageChoice:${dev}`)} data-req={`damageChoice:${dev}`}>
      <span className="subsection-label">
        Any damage? <Req />
      </span>

      <div className="big-selector">
        {[
          { value: false, label: 'No damage' },
          { value: true, label: 'Damage detected' },
        ].map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className={
              'big-option' +
              (st.damageChecked && st.hasDamage === option.value
  ? ' selected'
  : '')
            }
            onClick={() =>
  setState(dev, {
    damageChecked: true,
    hasDamage: option.value,
    damageCategory: null,
    accidentalDamageType: null,
    damageNotes: '',
    damageAmount: 0,
    damagePhotos: option.value ? st.damagePhotos : [],
  })
}
          >
            <span className="opt-label">
              {option.label}
            </span>
          </button>
        ))}
      </div>
      <Err msg={errors[`damageChoice:${dev}`]} />
    </div>

    {st.hasDamage ? (
      <div className="damage-section">
        <span className="subsection-label">
          Damage category <Req />
        </span>

        <div className="big-selector">
          <button
            type="button"
            className={
              'big-option' +
              (st.damageCategory === 'technical' ? ' selected' : '')
            }
            onClick={() =>
              setState(dev, {
                damageCategory: 'technical',
                accidentalDamageType: null,
                damageAmount: 0,
              })
            }
          >
            <span className="opt-label">Technical issue</span>
          </button>

          <button
            type="button"
            className={
              'big-option' +
              (st.damageCategory === 'accidental' ? ' selected' : '')
            }
            onClick={() =>
              setState(dev, {
                damageCategory: 'accidental',
                accidentalDamageType: null,
                damageAmount: 0,
              })
            }
          >
            <span className="opt-label">Accidental damage</span>
          </button>
        </div>

        {st.damageCategory === 'accidental' ? (
          <>
            <span className="subsection-label">
              Type of accidental damage <Req />
            </span>

            <div className="big-selector">
              {[
                { value: 'screen', label: 'Screen' },
                { value: 'keyboard', label: 'Keyboard / Trackpad' },
                { value: 'liquid', label: 'Liquid damage' },
                { value: 'other', label: 'Other' },
              ].map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={
                    'big-option' +
                    (st.accidentalDamageType === item.value
                      ? ' selected'
                      : '')
                  }
                  onClick={() =>
                    setState(dev, {
                      accidentalDamageType:
                        item.value as AccidentalDamageType,
                      damageAmount: calculateDamageAmount(
                        'accidental',
                        item.value as AccidentalDamageType,
                      ),
                    })
                  }
                >
                  <span className="opt-label">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            {st.accidentalDamageType ? (
              <div className="preview">
                <span>Repair contribution</span>
                <b>€{st.damageAmount ?? 0}</b>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="field" style={{ marginTop: 16 }}>
          <label>Damage notes</label>
          <textarea
            rows={3}
            value={st.damageNotes ?? ''}
            onChange={(e) =>
              setState(dev, {
                damageNotes: e.target.value,
              })
            }
            placeholder="Describe the issue or damage..."
          />
        </div>

        <div
          className={'f-block' + bad(`damage:${dev}`)}
          data-req={`damage:${dev}`}
        >
          <span className="subsection-label">
            Damage photos <Req />
          </span>

          <PhotoGrid
            photos={st.damagePhotos}
            onAdd={(files) =>
              addPhotos(dev, 'damagePhotos', files)
            }
            onDelete={(i) =>
              setState(dev, {
                damagePhotos: st.damagePhotos.filter(
                  (_, index) => index !== i,
                ),
              })
            }
          />

          <Err msg={errors[`damage:${dev}`]} />
        </div>
      </div>
    ) : null}
  </>
) : (
  <>
    {/* Original behaviour for other forms */}
    <label className={'damage-toggle' + (st.hasDamage ? ' active' : '')}>
      <input
        type="checkbox"
        checked={st.hasDamage}
        onChange={(e) =>
          setState(dev, { hasDamage: e.target.checked })
        }
      />
      <span>Any damage?</span>
    </label>

    {st.hasDamage && (
      <div
        className={'damage-section' + bad(`damage:${dev}`)}
        data-req={`damage:${dev}`}
      >
        <span className="damage-label">
          Damage photos — {dev} <Req />
        </span>

        <PhotoGrid
          photos={st.damagePhotos}
          onAdd={(files) =>
            addPhotos(dev, 'damagePhotos', files)
          }
          onDelete={(i) =>
            setState(dev, {
              damagePhotos: st.damagePhotos.filter(
                (_, index) => index !== i,
              ),
            })
          }
        />

        <Err msg={errors[`damage:${dev}`]} />
      </div>
    )}
  </>
)}
  </>
)}
</div>
);
})}
</div>
</div>

{/* Signature */}
              <div className="section">
                <div className="section-title">
                  <svg viewBox="0 0 24 24">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  Signature
                </div>
                <div className={'field' + bad('signer')} data-req="signer" style={{ marginBottom: '.875rem' }}>
                  <label style={{ marginBottom: 8 }}>
                    Signed by <Req />
                  </label>
                  <div className={'signer-grid cols-' + config.signerCols}>
                    {config.signers.map((s) => (
                      <div
                        key={s.label}
                        className={'signer-item' + (signer === s.label ? ' selected' : '')}
                        role="button"
                        tabIndex={0}
                        aria-pressed={signer === s.label}
                        onClick={() => setSigner(s.label)}
                        onKeyDown={onActivate(() => setSigner(s.label))}
                      >
                        {s.icon}
                        {s.label}
                      </div>
                    ))}
                  </div>
                  <Err msg={errors.signer} />
                </div>
                <div className={'f-block' + bad('signature')} data-req="signature">
                  <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--f-gray-600)', display: 'block', marginBottom: 6 }}>
                    Sign below <Req />
                  </label>
                  <SignaturePad ref={sigRef} width={640} height={150} onChange={setHasSig} />
                  <Err msg={errors.signature} />
                </div>
                <div className="sig-actions">
                  <button className="btn-ghost" type="button" onClick={() => sigRef.current?.clear()}>
                    <svg viewBox="0 0 24 24">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                    Clear signature
                  </button>
                </div>
              </div>

              {tried && Object.keys(errors).length ? (
                <div className="f-missing" role="alert">
                  {Object.keys(errors).length === 1 ? '1 required field is missing.' : `${Object.keys(errors).length} required fields are missing.`} The form can&apos;t be sent until
                  everything is filled in.
                </div>
              ) : null}
              <button className="submit-btn" onClick={handleSubmit} disabled={busy}>
                <svg viewBox="0 0 24 24">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
                {busy ? 'Sending…' : 'Submit form'}
              </button>
              <button className="draft-btn" type="button" onClick={handleSaveDraft} disabled={busy}>
                <svg viewBox="0 0 24 24">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                  <polyline points="17 21 17 13 7 13 7 21" />
                  <polyline points="7 3 7 8 15 8" />
                </svg>
                {draft ? 'Update draft (sign later)' : 'Save as draft (sign later)'}
              </button>
              <p className="draft-note">A draft keeps everything except the signature. It is deleted when the form is sent, or after 14 days.</p>
            </>
          )}
        </div>

        {toastNode}
      </div>
    </AuthGuard>
  );
}
