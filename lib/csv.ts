import { formatEthiopianDate, ethiopianToIsoGregorian } from './ethiopian-calendar';
import { stripUnsafeControls } from './reference-data';
import type { MemberRecord } from './types';

/**
 * Escapes standard text cells for CSV while guarding against spreadsheet formula injection.
 * Preserves ALL Amharic/Ge'ez letters, numerals, and punctuation verbatim.
 */
export function escapeTextCell(raw: string | number | boolean | null | undefined): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const cleaned = stripUnsafeControls(str).replace(/\r?\n/g, ' | ');
  const neutralized = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Formats phone numbers strictly as Excel text formulas (e.g. ="0900000001" or ="+251900000001")
 * so Microsoft Excel never drops the leading 0 or reinterprets +251 numbers.
 * Strictly strips every character except digits and an optional leading '+' so crafted input
 * can never break out into an executable spreadsheet formula.
 */
export function escapePhoneAsExcelText(raw: string | null | undefined): string {
  const trimmed = stripUnsafeControls(raw ?? '').trim();
  if (!trimmed) return '""';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '').slice(0, 15);
  if (!digitsOnly) return '""';
  const safePhone = hasLeadingPlus ? `+${digitsOnly}` : digitsOnly;
  return `"=""${safePhone}"""`;
}

function formatGubaeAttendance(val: MemberRecord['gubae']['willAttend']): string {
  if (val === 'yes') return 'አዎ (Yes)';
  if (val === 'no') return 'አይ (No)';
  if (val === 'not_sure') return 'እርግጠኛ አይደለሁም (Not sure)';
  return '';
}

export function buildMembersCsv(members: MemberRecord[]): string {
  const headers = [
    'Reference Code / የምዝገባ ኮድ',
    'Document Number / የዶክመንት ቁጥር',
    'Status / ሁኔታ',
    'Membership Type / የአባልነት አይነት',
    'Registration Type / የምዝገባ አይነት',
    'Title / ማዕረግ',
    'Name / ስም',
    'Father Name / የአባት ስም',
    'Grandfather Name / የአያት ስም',
    'Mother Full Name / የእናት ሙሉ ስም',
    'Gender / ፆታ',
    'Marital Status / የጋብቻ ሁኔታ',
    'Birth Date (E.C.) / የትውልድ ቀን (ዓ.ም.)',
    'Birth Date (ISO)',
    'Registration Date (E.C.) / የምዝገባ ቀን (ዓ.ም.)',
    'Registration Date (ISO)',
    'Baptism Name / የክርስትና ስም',
    'Baptism Church / ክርስትና የተነሱበት ቤተክርስቲያን',
    'Phone / ስልክ ቁጥር',
    'Secondary Phone / ተጨማሪ ስልክ',
    'Email / ኢሜይል',
    'Confessor Father / የንስሐ አባት ስም',
    'Confessor Phone / የንስሐ አባት ስልክ',
    'Emergency Name / የአደጋ ጊዜ ተጠሪ',
    'Emergency Relationship / ግንኙነት',
    'Emergency Phone / የአደጋ ጊዜ ተጠሪ ስልክ',
    'Country / ሀገር',
    'City / ከተማ',
    'Sub City / ክፍለ ከተማ',
    'Woreda / ወረዳ',
    'Sefer / ሰፈር',
    'House Number / የቤት ቁጥር',
    'Education Records / ትምህርት',
    'Spiritual Education / መንፈሳዊ ትምህርት',
    'Professional Records / ሥራ',
    'Gubae Will Attend / ጉባኤ ይሳተፋሉ',
    'Gubae Family Count / የቤተሰብ አባላት ብዛት',
    'Former Contacts / የቀድሞ አባላት ስምና ስልክ',
    'Unverified Options Count / ያልተረጋገጡ አማራጮች',
    'Submitted At / የገባበት ቀን',
  ];

  const rows = members.map((m) => {
    const eduSummary = m.education
      .map((e) =>
        [
          e.level,
          e.field + (e.fieldUnverified ? ' [unverified]' : ''),
          e.institution + (e.institutionUnverified ? ' [unverified]' : ''),
          e.tillPresent ? 'Present' : formatEthiopianDate(e.endDate),
        ]
          .filter(Boolean)
          .join(' — ')
      )
      .join(' ; ');

    const spirSummary = m.spiritual
      .map((s) =>
        [
          s.spiritualEducation + (s.spiritualEducationUnverified ? ' [unverified]' : ''),
          s.place + (s.placeUnverified ? ' [unverified]' : ''),
          s.grantedBy + (s.grantedByUnverified ? ' [unverified]' : ''),
        ]
          .filter(Boolean)
          .join(' — ')
      )
      .join(' ; ');

    const proSummary = m.professional
      .map((p) =>
        [p.occupation, p.role, p.employer, p.workLocation].filter(Boolean).join(' — ')
      )
      .join(' ; ');

    const contactsSummary = m.gubae.formerContacts
      .map((c) => `${c.name}: ${c.phone}`)
      .join(' ; ');

    const pendingUnverifiedCount = m.customOptions.filter((o) => o.status === 'unverified').length;

    return [
      escapeTextCell(m.referenceCode),
      escapeTextCell(m.documentNumber),
      escapeTextCell(m.status),
      escapeTextCell(m.membershipType),
      escapeTextCell(m.personal.registrationType),
      escapeTextCell(m.personal.rank),
      escapeTextCell(m.account.name),
      escapeTextCell(m.account.fatherName),
      escapeTextCell(m.personal.grandfatherName),
      escapeTextCell(m.personal.motherFullName),
      escapeTextCell(m.personal.gender),
      escapeTextCell(m.personal.maritalStatus),
      escapeTextCell(formatEthiopianDate(m.personal.birthDate)),
      escapeTextCell(ethiopianToIsoGregorian(m.personal.birthDate)),
      escapeTextCell(formatEthiopianDate(m.personal.registrationDate)),
      escapeTextCell(ethiopianToIsoGregorian(m.personal.registrationDate)),
      escapeTextCell(m.personal.baptismName),
      escapeTextCell(m.personal.baptismChurch),
      escapePhoneAsExcelText(m.account.phone),
      escapePhoneAsExcelText(m.address.secondaryPhone),
      escapeTextCell(m.account.email),
      escapeTextCell(m.personal.confessorName),
      escapePhoneAsExcelText(m.personal.confessorPhone),
      escapeTextCell(m.personal.emergencyName),
      escapeTextCell(m.personal.emergencyRelationship),
      escapePhoneAsExcelText(m.personal.emergencyPhone),
      escapeTextCell(m.address.country),
      escapeTextCell(m.address.city + (m.address.cityUnverified ? ' [unverified]' : '')),
      escapeTextCell(m.address.subCity + (m.address.subCityUnverified ? ' [unverified]' : '')),
      escapeTextCell(m.address.woreda),
      escapeTextCell(m.address.sefer),
      escapeTextCell(m.address.houseNumber),
      escapeTextCell(eduSummary),
      escapeTextCell(spirSummary),
      escapeTextCell(proSummary),
      escapeTextCell(formatGubaeAttendance(m.gubae.willAttend)),
      escapeTextCell(m.gubae.familyMembersCount),
      escapeTextCell(contactsSummary),
      escapeTextCell(pendingUnverifiedCount),
      escapeTextCell(m.submittedAt),
    ].join(',');
  });

  // Prefix UTF-8 BOM so Microsoft Excel detects Amharic/Ethiopic script automatically.
  return '\uFEFF' + [headers.map(escapeTextCell).join(','), ...rows].join('\r\n');
}

export function downloadCsvFile(csvContent: string, fileName: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
