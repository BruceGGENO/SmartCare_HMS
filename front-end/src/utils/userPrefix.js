const ROLE_PREFIX_MAP = [
  { match: /\b(doctor|physician|md)\b/i, prefix: 'Dr.', label: 'Doctor' },
  { match: /\bnurse\b/i, prefix: 'RN', label: 'Nurse' },
  { match: /\b(pharmacist|pharmacy)\b/i, prefix: 'Pharm.', label: 'Pharmacist' },
  { match: /\b(lab|laboratory)\b/i, prefix: 'Lab Tech.', label: 'Lab Technician' },
  { match: /\breception/i, prefix: 'Rec.', label: 'Receptionist' },
  { match: /\bbilling\b/i, prefix: 'Billing', label: 'Billing Staff' },
  { match: /\bsuper\s*admin\b/i, prefix: 'Super Admin', label: 'Super Admin' },
  { match: /\b(hospital\s*admin|admin)\b/i, prefix: 'Admin', label: 'Hospital Admin' },
  { match: /\bpatient\b/i, prefix: 'Patient', label: 'Patient' },
];

export function getRolePrefixInfo(roleOrTitle) {
  const raw = String(roleOrTitle || '').trim();
  if (!raw) return { prefix: '', label: '' };

  const found = ROLE_PREFIX_MAP.find((entry) => entry.match.test(raw));
  return found
    ? { prefix: found.prefix, label: found.label }
    : { prefix: '', label: raw };
}

export function formatPrefixedName(name, roleOrTitle) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return '—';

  const { prefix } = getRolePrefixInfo(roleOrTitle);
  if (!prefix) return cleanName;

  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`^${escaped}(\\s|$|\\b)`, 'i').test(cleanName)) {
    return cleanName;
  }

  return `${prefix} ${cleanName}`;
}
