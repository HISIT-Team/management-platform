/* ═══════════════════════════════════════════════════════════════════
   IT → Accessori smarriti (migration 0023).
   A report goes to the Power Automate flow through the submit-form
   Edge Function (form_type "lost_accessories", secret
   WEBHOOK_LOST_ACCESSORIES) WITH names and parent emails, and is kept in
   lost_accessories_log WITHOUT them: only email, student/employee,
   accessories and notes.
   ═══════════════════════════════════════════════════════════════════ */
import { getSupabase } from './supabase';
import { submitForm } from './auth';

export type PersonType = 'student' | 'employee';
export type AccessoryCode =
  | 'mac_charger'
  | 'ipad_charger'
  | 'mac_magsafe_cable'
  | 'ipad_usbc_cable'
  | 'ipad_usbc_cable_2m';

export const ACCESSORIES: {
  code: AccessoryCode;
  label: string;
  en: string;
  price: number;
}[] = [
  {
    code: 'mac_charger',
    label: 'Air Charger',
    en: 'MacBook Air power adapter',
    price: 45,
  },
  {
    code: 'ipad_charger',
    label: 'Neo/iPad Charger',
    en: 'Neo/iPad power adapter',
    price: 25,
  },
  {
    code: 'mac_magsafe_cable',
    label: 'MagSafe Cable',
    en: 'MagSafe cable',
    price: 55,
  },
  {
    code: 'ipad_usbc_cable',
    label: 'USB-C Cable 1 m',
    en: 'USB-C cable 1 m',
    price: 19,
  },
  {
    code: 'ipad_usbc_cable_2m',
    label: 'USB-C Cable 2 m',
    en: 'USB-C cable 2 m',
    price: 35,
  },
];

export const accessoryLabel = (c: string) => ACCESSORIES.find((a) => a.code === c)?.label ?? c;

export type AccessoryCharge = {
  label: string;
  price: number;
};

export function calculateAccessoryCharges(
  selected: AccessoryCode[]
): {
  items: AccessoryCharge[];
  total: number;
} {
  const remaining = new Set(selected);
  const items: AccessoryCharge[] = [];

  function take(
    codes: AccessoryCode[],
    label: string,
    price: number
  ) {
    if (!codes.every((code) => remaining.has(code))) {
      return false;
    }

    codes.forEach((code) => remaining.delete(code));

    items.push({ label, price });

    return true;
  }

  // Kit Air Charger + MagSafe
  take(
    ['mac_charger', 'mac_magsafe_cable'],
    'Air Charger + MagSafe',
    100
  );

  // Kit Air Charger + USB-C 2 m
  take(
    ['mac_charger', 'ipad_usbc_cable_2m'],
    'Air Charger + USB-C 2 m',
    80
  );

  // Kit Neo/iPad Charger + USB-C 2 m
  take(
    ['ipad_charger', 'ipad_usbc_cable_2m'],
    'Neo/iPad Charger + USB-C 2 m',
    60
  );

  // Kit Neo/iPad Charger + USB-C 1 m
  take(
    ['ipad_charger', 'ipad_usbc_cable'],
    'Neo/iPad Charger + USB-C 1 m',
    44
  );

  // Accessori rimasti senza kit
  for (const accessory of ACCESSORIES) {
    if (remaining.has(accessory.code)) {
      items.push({
        label: accessory.label,
        price: accessory.price,
      });
    }
  }

  return {
    items,
    total: items.reduce(
      (sum, item) => sum + item.price,
      0
    ),
  };
}

export interface LostAccessoryRow {
  id: string;
  created_at: string;
  person_type: PersonType;
  email: string;
  accessories: AccessoryCode[];
  notes: string | null;
  created_by_name: string | null;
}

export interface LostAccessoryReport {
  personType: PersonType;
  firstName: string;
  lastName: string;
  email: string;
  parentEmail1: string;
  parentEmail2: string;
  school: string;
  accessories: AccessoryCode[];
  notes: string;

  replacementAssigned: boolean;
  replacementPhoto: string;

  signature: string;
}

/** History, newest first (pages through Supabase's 1000-row cap). */
export async function listLostAccessories(): Promise<LostAccessoryRow[]> {
  const sb = getSupabase();
  const out: LostAccessoryRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('lost_accessories_log')
      .select('id, created_at, person_type, email, accessories, notes, created_by_name')
      .order('created_at', { ascending: false })
      .range(from, from + 999);
    if (error) {
      if (/lost_accessories_log/.test(error.message)) throw new Error('Storico non disponibile: esegui la migrazione 0023 in Supabase.');
      throw new Error(error.message);
    }
    out.push(...((data ?? []) as LostAccessoryRow[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Sends the report to the flow, then records it in the history.
    Returns `logged: false` when the flow got it but the history didn't. */
export async function submitLostAccessories(r: LostAccessoryReport): Promise<{ logged: boolean; error?: string }> {
  const items = ACCESSORIES.filter((a) => r.accessories.includes(a.code));
  const charges = calculateAccessoryCharges(r.accessories);
  await submitForm('lost_accessories', {
    timestamp: new Date().toISOString(),
    type: r.personType,
    type_label: r.personType === 'student' ? 'Studente' : 'Dipendente',
    first_name: r.firstName.trim(),
    last_name: r.lastName.trim(),
    email: r.email.trim(),
    school_or_company: r.school,
    parent_email_1: r.personType === 'student' ? r.parentEmail1.trim() : '',
    parent_email_2: r.personType === 'student' ? r.parentEmail2.trim() : '',
    accessories: items.map((a) => a.code),
    accessories_labels: items.map((a) => a.label),
    accessories_text: items.map((a) => a.label).join(', '),
    accessories_count: items.length,
    accessories_charges: charges.items,
accessories_total: charges.total,
currency: 'EUR',
    notes: r.notes.trim(),
    replacement_assigned:
    r.replacementAssigned,

    replacement_assigned_label:
      r.replacementAssigned
        ? 'Yes'
        : 'No',

    replacement_photo:
      r.replacementAssigned
        ? r.replacementPhoto
        : '',
    signature: r.signature,
  });
  const { error } = await getSupabase()
    .from('lost_accessories_log')
    .insert({ person_type: r.personType, email: r.email.trim(), accessories: items.map((a) => a.code), notes: r.notes.trim() || null });
  return error ? { logged: false, error: error.message } : { logged: true };
}

/** Deletes one report (checked: without permission Supabase silently deletes nothing). */
export async function deleteLostAccessory(id: string): Promise<void> {
  const { data, error } = await getSupabase().from('lost_accessories_log').delete().eq('id', id).select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('Segnalazione non eliminata: permesso mancante.');
}
