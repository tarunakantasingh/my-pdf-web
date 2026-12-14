import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

/**
 * Generates a realistic 3-page corporate Financial Statement PDF right in the browser
 * so users can immediately test automatic font detection, text editing ("STATEMENT OF ACCOUNTS"),
 * shaded headers, tables, merging, and splitting.
 */
export async function createSampleFinancialPdf(): Promise<{ bytes: Uint8Array; fileName: string }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('Quarterly Statement of Accounts');
  pdfDoc.setAuthor('Meridian Financial Services');

  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const courier = await pdfDoc.embedFont(StandardFonts.Courier);

  // Page 1: Statement of Accounts
  const p1 = pdfDoc.addPage([612, 792]);
  // Top shaded banner
  p1.drawRectangle({ x: 40, y: 694, width: 532, height: 58, color: rgb(0.95, 0.96, 0.98) });
  p1.drawLine({ start: { x: 40, y: 694 }, end: { x: 572, y: 694 }, thickness: 1.5, color: rgb(0.78, 0.14, 0.14) });

  p1.drawText('STATEMENT OF ACCOUNTS', {
    x: 56,
    y: 726,
    size: 16,
    font: helvBold,
    color: rgb(0.06, 0.09, 0.16),
  });
  p1.drawText('Meridian Commercial Banking  |  Fiscal Quarter Q4 2026', {
    x: 56,
    y: 706,
    size: 10,
    font: helv,
    color: rgb(0.35, 0.4, 0.48),
  });

  // Account Metadata
  p1.drawText('Account Holder:', { x: 48, y: 660, size: 10, font: helvBold, color: rgb(0.2, 0.24, 0.31) });
  p1.drawText('Northstar Precision Manufacturing Ltd.', { x: 148, y: 660, size: 10, font: helv, color: rgb(0.08, 0.1, 0.14) });
  p1.drawText('Account Number:', { x: 48, y: 642, size: 10, font: helvBold, color: rgb(0.2, 0.24, 0.31) });
  p1.drawText('ACC-4092-8817-04', { x: 148, y: 642, size: 10, font: courier, color: rgb(0.08, 0.1, 0.14) });
  p1.drawText('Statement Date:', { x: 380, y: 660, size: 10, font: helvBold, color: rgb(0.2, 0.24, 0.31) });
  p1.drawText('December 09, 2026', { x: 472, y: 660, size: 10, font: helv, color: rgb(0.08, 0.1, 0.14) });
  p1.drawText('Currency:', { x: 380, y: 642, size: 10, font: helvBold, color: rgb(0.2, 0.24, 0.31) });
  p1.drawText('USD ($)', { x: 472, y: 642, size: 10, font: helv, color: rgb(0.08, 0.1, 0.14) });

  // Executive Summary Paragraph (Times Roman to showcase serif font detection!)
  p1.drawText('Executive Summary', { x: 48, y: 604, size: 12, font: helvBold, color: rgb(0.08, 0.1, 0.16) });
  p1.drawText(
    'This statement summarizes all cleared commercial disbursements, treasury settlements, and',
    { x: 48, y: 584, size: 10.5, font: times, color: rgb(0.15, 0.18, 0.22) }
  );
  p1.drawText(
    'recurring operating credits recorded during the fourth quarter reporting period.',
    { x: 48, y: 568, size: 10.5, font: times, color: rgb(0.15, 0.18, 0.22) }
  );

  // Table header
  p1.drawRectangle({ x: 48, y: 516, width: 516, height: 26, color: rgb(0.1, 0.14, 0.22) });
  p1.drawText('Date', { x: 58, y: 525, size: 9.5, font: helvBold, color: rgb(1, 1, 1) });
  p1.drawText('Description', { x: 138, y: 525, size: 9.5, font: helvBold, color: rgb(1, 1, 1) });
  p1.drawText('Reference', { x: 372, y: 525, size: 9.5, font: helvBold, color: rgb(1, 1, 1) });
  p1.drawText('Amount', { x: 492, y: 525, size: 9.5, font: helvBold, color: rgb(1, 1, 1) });

  const rows = [
    ['2026-10-04', 'Industrial CNC Tooling Supply', 'INV-88210', '$18,450.00'],
    ['2026-10-19', 'Cloud Infrastructure Settlement', 'INV-88342', '$4,920.00'],
    ['2026-11-02', 'Quarterly Freight & Logistics', 'INV-88501', '$11,280.50'],
    ['2026-11-18', 'Client Retainer Milestone Credit', 'CRD-20419', '+$64,000.00'],
    ['2026-12-01', 'Annual Compliance & Audit Fee', 'INV-88790', '$7,600.00'],
  ];

  rows.forEach((row, idx) => {
    const rowY = 488 - idx * 28;
    if (idx % 2 === 1) {
      p1.drawRectangle({ x: 48, y: rowY - 8, width: 516, height: 26, color: rgb(0.97, 0.98, 0.99) });
    }
    p1.drawLine({ start: { x: 48, y: rowY - 8 }, end: { x: 564, y: rowY - 8 }, thickness: 0.5, color: rgb(0.86, 0.88, 0.91) });
    p1.drawText(row[0], { x: 58, y: rowY, size: 9.5, font: courier, color: rgb(0.2, 0.24, 0.3) });
    p1.drawText(row[1], { x: 138, y: rowY, size: 9.5, font: helv, color: rgb(0.1, 0.12, 0.16) });
    p1.drawText(row[2], { x: 372, y: rowY, size: 9, font: courier, color: rgb(0.35, 0.4, 0.48) });
    p1.drawText(row[3], {
      x: 488,
      y: rowY,
      size: 9.5,
      font: helvBold,
      color: row[3].startsWith('+') ? rgb(0.08, 0.52, 0.26) : rgb(0.1, 0.12, 0.16),
    });
  });

  // Closing Balance Summary Box
  p1.drawRectangle({ x: 332, y: 300, width: 232, height: 52, color: rgb(0.95, 0.96, 0.98), borderColor: rgb(0.82, 0.85, 0.9), borderWidth: 1 });
  p1.drawText('Closing Balance:', { x: 348, y: 332, size: 10, font: helvBold, color: rgb(0.25, 0.3, 0.38) });
  p1.drawText('$142,890.50 USD', { x: 348, y: 312, size: 14, font: helvBold, color: rgb(0.06, 0.09, 0.16) });

  p1.drawText('Notice: Click any text line in Edit PDF to inspect its detected font, size, color, and edit in place.', {
    x: 48,
    y: 112,
    size: 9.5,
    font: timesItalic,
    color: rgb(0.42, 0.46, 0.54),
  });

  // Page 2: Cash Flow & Notes
  const p2 = pdfDoc.addPage([612, 792]);
  p2.drawText('QUARTERLY CASH FLOW NOTES', { x: 48, y: 726, size: 15, font: helvBold, color: rgb(0.08, 0.1, 0.16) });
  p2.drawLine({ start: { x: 48, y: 714 }, end: { x: 564, y: 714 }, thickness: 1, color: rgb(0.82, 0.85, 0.9) });

  p2.drawText('1. Operating Liquidity Reserve', { x: 48, y: 676, size: 12, font: helvBold, color: rgb(0.12, 0.16, 0.22) });
  p2.drawText(
    'Operating reserves remained 18.4% above the policy threshold throughout Q4 2026.',
    { x: 48, y: 656, size: 10.5, font: helv, color: rgb(0.2, 0.24, 0.3) }
  );
  p2.drawText(
    'All vendor invoices cleared within Net-15 discount windows with zero late fees.',
    { x: 48, y: 638, size: 10.5, font: helv, color: rgb(0.2, 0.24, 0.3) }
  );

  p2.drawText('2. Foreign Exchange & Settlement Schedule', { x: 48, y: 590, size: 12, font: helvBold, color: rgb(0.12, 0.16, 0.22) });
  p2.drawText(
    'Cross-border EUR and GBP disbursements were hedged via forward contracts maturing Jan 2027.',
    { x: 48, y: 570, size: 10.5, font: times, color: rgb(0.2, 0.24, 0.3) }
  );

  p2.drawRectangle({ x: 48, y: 460, width: 516, height: 76, color: rgb(0.99, 0.96, 0.96), borderColor: rgb(0.86, 0.2, 0.2), borderWidth: 1 });
  p2.drawText('Confidential Document Handling', { x: 64, y: 512, size: 11, font: helvBold, color: rgb(0.72, 0.12, 0.12) });
  p2.drawText('All edits, merges, and splits in FolioCraft are processed locally inside your browser.', {
    x: 64,
    y: 492,
    size: 10,
    font: helv,
    color: rgb(0.24, 0.28, 0.35),
  });
  p2.drawText('Your financial statements are never uploaded to external servers.', {
    x: 64,
    y: 476,
    size: 10,
    font: helv,
    color: rgb(0.24, 0.28, 0.35),
  });

  // Page 3: Authorization & Sign-Off
  const p3 = pdfDoc.addPage([612, 792]);
  p3.drawText('AUTHORIZED SIGN-OFF & VERIFICATION', { x: 48, y: 726, size: 15, font: helvBold, color: rgb(0.08, 0.1, 0.16) });
  p3.drawLine({ start: { x: 48, y: 714 }, end: { x: 564, y: 714 }, thickness: 1, color: rgb(0.82, 0.85, 0.9) });
  p3.drawText('Please review all figures on Pages 1-2 and place your visual signature below.', {
    x: 48,
    y: 678,
    size: 10.5,
    font: helv,
    color: rgb(0.2, 0.24, 0.3),
  });

  p3.drawLine({ start: { x: 48, y: 540 }, end: { x: 268, y: 540 }, thickness: 1, color: rgb(0.35, 0.4, 0.48) });
  p3.drawText('Prepared By (Finance Director)', { x: 48, y: 524, size: 9.5, font: helvBold, color: rgb(0.3, 0.34, 0.42) });

  p3.drawLine({ start: { x: 332, y: 540 }, end: { x: 552, y: 540 }, thickness: 1, color: rgb(0.35, 0.4, 0.48) });
  p3.drawText('Approved By (Managing Partner)', { x: 332, y: 524, size: 9.5, font: helvBold, color: rgb(0.3, 0.34, 0.42) });

  const bytes = await pdfDoc.save();
  return { bytes, fileName: 'Statement_of_Accounts_Q4_2026.pdf' };
}

export async function createSampleAppendixPdf(): Promise<{ bytes: Uint8Array; fileName: string }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('Appendix A — Audit Schedule');
  const helv = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  for (let i = 1; i <= 2; i++) {
    const page = pdfDoc.addPage([612, 792]);
    page.drawRectangle({ x: 40, y: 706, width: 532, height: 46, color: rgb(0.95, 0.96, 0.98) });
    page.drawText(`APPENDIX A — AUDIT SCHEDULE (PAGE ${i})`, {
      x: 56,
      y: 724,
      size: 14,
      font: helvBold,
      color: rgb(0.08, 0.1, 0.16),
    });
    page.drawText(
      `Supplementary audit verification worksheet section ${i}. Suitable for testing Merge PDF and Split PDF workflows.`,
      { x: 48, y: 668, size: 10.5, font: helv, color: rgb(0.22, 0.26, 0.34) }
    );
  }

  const bytes = await pdfDoc.save();
  return { bytes, fileName: 'Appendix_A_Audit_Schedule.pdf' };
}
