import type { FinancialEvent, IncomeRecord } from './types';

function escapeIcsText(val: string): string {
  return (val || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let i = 0;
  while (i < line.length) {
    const chunkLen = i === 0 ? 75 : 74;
    parts.push((i === 0 ? '' : ' ') + line.slice(i, i + chunkLen));
    i += chunkLen;
  }
  return parts.join('\r\n');
}

function toIcsDate(dateIso: string): string {
  return dateIso.replace(/-/g, '').slice(0, 8);
}

function toIcsUtcStamp(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return '20260101T000000Z';
  return dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function nextDayIso(dateIso: string): string {
  const dt = new Date(Date.parse(`${dateIso}T00:00:00Z`) + 86400000);
  return dt.toISOString().slice(0, 10);
}

/**
 * Generates an RFC 5545 compliant .ics calendar string compatible with
 * Google Calendar, Apple Calendar, and Outlook. Never includes sensitive
 * account balances or numbers by default.
 */
export function generateIcsCalendar(events: FinancialEvent[], calendarName = 'AXIOM Investment Calendar'): string {
  const nowStamp = toIcsUtcStamp(new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AXIOM Terminal//Investment Calendar v3.9.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const ev of events) {
    const uid = `${ev.eventId.replace(/[^a-zA-Z0-9._-]/g, '-')}@axiom-terminal.local`;
    const isCancelled = ev.status === 'cancelled';
    const seq = ev.revisions?.length || 0;

    lines.push('BEGIN:VEVENT');
    lines.push(foldIcsLine(`UID:${uid}`));
    lines.push(`DTSTAMP:${nowStamp}`);
    if (seq > 0) lines.push(`SEQUENCE:${seq}`);

    if (!ev.allDay && ev.eventTimestamp && ev.eventTimestamp.includes('T')) {
      const start = toIcsUtcStamp(ev.eventTimestamp);
      const endDt = new Date(Date.parse(ev.eventTimestamp) + 3600000);
      lines.push(`DTSTART:${start}`);
      lines.push(`DTEND:${toIcsUtcStamp(endDt.toISOString())}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(ev.eventDate)}`);
      const endDate = ev.endDate && ev.endDate > ev.eventDate ? nextDayIso(ev.endDate) : nextDayIso(ev.eventDate);
      lines.push(`DTEND;VALUE=DATE:${toIcsDate(endDate)}`);
    }

    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(ev.title)}`));
    const descParts = [ev.description, `Source: ${ev.source}`];
    if (ev.symbol) descParts.push(`Symbol: ${ev.symbol}`);
    if (ev.status) descParts.push(`Status: ${ev.status}`);
    if (ev.sourceUrl) descParts.push(`Ref: ${ev.sourceUrl}`);
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`));

    if (ev.sourceUrl) lines.push(foldIcsLine(`URL:${ev.sourceUrl}`));
    lines.push(`STATUS:${isCancelled ? 'CANCELLED' : ev.status === 'estimated' || ev.status === 'pending' ? 'TENTATIVE' : 'CONFIRMED'}`);

    const rec = ev.metadata?.recurrence as string | undefined;
    if (rec && rec !== 'none') {
      const rruleMap: Record<string, string> = {
        daily: 'FREQ=DAILY',
        weekly: 'FREQ=WEEKLY',
        fortnightly: 'FREQ=WEEKLY;INTERVAL=2',
        monthly: 'FREQ=MONTHLY',
        quarterly: 'FREQ=MONTHLY;INTERVAL=3',
        half_yearly: 'FREQ=MONTHLY;INTERVAL=6',
        annual: 'FREQ=YEARLY',
      };
      if (rruleMap[rec]) lines.push(`RRULE:${rruleMap[rec]}`);
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function csvSafeCell(value: unknown): string {
  const s = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function generateEventsCsv(events: FinancialEvent[]): string {
  const header = ['Date', 'Category', 'Symbol', 'Title', 'Status', 'Currency', 'Amount/Unit', 'Ex-Date', 'Record Date', 'Payment Date', 'Source', 'Confidence'];
  const rows = events.map((e) => [
    e.eventDate,
    e.category,
    e.symbol || '',
    e.title,
    e.status,
    e.currency,
    e.amountPerUnit ?? e.totalAmount ?? '',
    e.exDate || '',
    e.recordDate || '',
    e.paymentDate || '',
    e.source,
    e.confidence,
  ]);
  return [header, ...rows].map((r) => r.map(csvSafeCell).join(',')).join('\r\n');
}

export function generateIncomeCsv(records: IncomeRecord[], includeAccountDetails = false): string {
  const header = includeAccountDetails
    ? ['Date', 'Symbol', 'Name', 'Type', 'Asset Class', 'Sector', 'Currency', 'Gross', 'Withholding', 'Net', 'Base Currency', 'Gross (Base)', 'Net (Base)', 'Account', 'Portfolio']
    : ['Date', 'Symbol', 'Name', 'Type', 'Asset Class', 'Sector', 'Currency', 'Gross', 'Withholding', 'Net', 'Base Currency', 'Gross (Base)', 'Net (Base)'];
  const rows = records.map((r) => {
    const baseCols = [
      r.date,
      r.symbol,
      r.name,
      r.incomeType,
      r.assetClass,
      r.sector,
      r.currency,
      r.grossNative,
      r.withholdingNative,
      r.netNative,
      r.baseCurrency,
      r.grossBase,
      r.netBase,
    ];
    return includeAccountDetails ? [...baseCols, r.account, r.portfolioName] : baseCols;
  });
  return [header, ...rows].map((r) => r.map(csvSafeCell).join(',')).join('\r\n');
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
