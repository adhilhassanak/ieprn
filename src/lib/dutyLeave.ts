import { jsPDF } from "jspdf";

export const DUTY_LEAVE_DEPARTMENTS = ["CSE", "AI", "ME", "ECS", "EC", "EEE"] as const;
export const DUTY_LEAVE_SEMESTERS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"] as const;
export const ROWS_PER_FORM = 15;

export interface DutyLeaveStudent {
  id: string;
  name: string;
  email: string;
  department: string;
  semester: string;
  division: string;
  rollNo: string;
  rawSource?: string;
  customDateSubjectPeriod?: string;
  included: boolean;
}

export interface DutyLeaveGroup {
  key: string;
  department: string;
  semester: string;
  division: string;
  classLabel: string;
  pdfFilename: string;
  students: DutyLeaveStudent[];
}

export interface DutyLeaveFormConfig {
  eventTitle: string;
  community: string;
  eventDate: string;
  subject: string;
  period: string;
  coordinatorName: string;
}

const DEPT_ALIASES: [RegExp, string][] = [
  [/\b(cs|cse|computer\s*science(?:\s*and\s*engineering)?)\b/i, "CSE"],
  [/\b(ai|aiml|ai\s*&\s*ds|aids|artificial\s*intelligence)\b/i, "AI"],
  [/\b(me|mech|mechanical(?:\s*engineering)?)\b/i, "ME"],
  [/\b(ecs|computer\s*science\s*&\s*systems)\b/i, "ECS"],
  [/\b(ec|ece|electronics\s*(?:and|&)\s*communication)\b/i, "EC"],
  [/\b(eee|electrical(?:\s*(?:and|&)\s*electronics)?)\b/i, "EEE"],
];

export function formatDutyLeaveDate(rawDate: string | null | undefined): string {
  if (!rawDate) return "";
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return String(rawDate);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function normalizeSemester(raw: unknown): string {
  const s = String(raw ?? "").trim().toUpperCase();
  if (!s) return "Unassigned";
  const m = s.match(/S?\s*([1-8])/);
  return m ? `S${m[1]}` : "Unassigned";
}

export function normalizeDepartment(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return "Unassigned";
  for (const [re, code] of DEPT_ALIASES) {
    if (re.test(s)) return code;
  }
  const upper = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (upper.length >= 2 && upper.length <= 6 && !/^S[1-8]$/.test(upper)) {
    return upper;
  }
  return "Unassigned";
}

function extractAnswerValue(answers: Record<string, unknown> | null | undefined, keyPattern: RegExp): string {
  if (!answers || typeof answers !== "object") return "";
  for (const [k, v] of Object.entries(answers)) {
    if (keyPattern.test(k) && v != null) {
      return Array.isArray(v) ? v.join(" ") : String(v);
    }
  }
  return "";
}

export interface RawParticipantRow {
  id: string;
  full_name: string;
  gmail: string;
  semester: string | null;
  answers: Record<string, unknown> | null;
}

export interface ExecomProfileHint {
  gmail: string;
  branch: string | null;
  division: string | null;
  semester: string | null;
}

export function parseStudentFromParticipant(
  row: RawParticipantRow,
  hint?: ExecomProfileHint
): DutyLeaveStudent {
  const answers = row.answers && typeof row.answers === "object" ? row.answers : {};
  const ansValues = Object.values(answers)
    .map((v) => (Array.isArray(v) ? v.join(" ") : String(v ?? "")))
    .join(" · ");

  const deptAnswer =
    extractAnswerValue(answers, /dept|department|branch|stream|class/i) ||
    hint?.branch ||
    ansValues;
  const semAnswer =
    row.semester ||
    extractAnswerValue(answers, /sem|semester|year|class/i) ||
    hint?.semester ||
    ansValues;
  const divAnswer =
    extractAnswerValue(answers, /div|division|batch|section/i) ||
    hint?.division ||
    "";
  const rollAnswer = extractAnswerValue(answers, /roll|reg|ktu|admission/i);

  const department = normalizeDepartment(deptAnswer);
  const semester = normalizeSemester(semAnswer);

  let division = divAnswer.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (division.length > 3) {
    const m = division.match(/\b([A-C])\b/);
    division = m ? m[1] : "";
  }

  return {
    id: row.id,
    name: row.full_name?.trim() || "Unnamed Student",
    email: row.gmail?.trim() || "",
    department,
    semester,
    division,
    rollNo: rollAnswer.trim(),
    rawSource: [row.semester, deptAnswer !== ansValues ? deptAnswer : ""].filter(Boolean).join(" · "),
    included: true,
  };
}

export function groupDutyLeaveStudents(
  students: DutyLeaveStudent[],
  eventTitle: string
): DutyLeaveGroup[] {
  const map = new Map<string, DutyLeaveGroup>();
  const safeEvt = (eventTitle || "Event")
    .replace(/[<>:"/\\|?*]+/g, "")
    .trim()
    .replace(/\s+/g, "_");

  for (const s of students) {
    if (!s.included) continue;
    const dept = s.department || "Unassigned";
    const sem = s.semester || "Unassigned";
    const div = s.division || "";
    const key = `${dept}__${sem}__${div}`;

    if (!map.has(key)) {
      const parts = [sem !== "Unassigned" ? sem : "", dept !== "Unassigned" ? dept : "", div].filter(Boolean);
      const classLabel = parts.length > 0 ? parts.join(" ") : "Unassigned Class";
      const safeLabel = classLabel.replace(/\s+/g, "_");
      map.set(key, {
        key,
        department: dept,
        semester: sem,
        division: div,
        classLabel,
        pdfFilename: `Duty_Leave_${safeLabel}_${safeEvt}.pdf`,
        students: [],
      });
    }
    map.get(key)!.students.push(s);
  }

  const list = Array.from(map.values());
  list.sort((a, b) => {
    const aUn = a.department === "Unassigned" || a.semester === "Unassigned";
    const bUn = b.department === "Unassigned" || b.semester === "Unassigned";
    if (aUn !== bUn) return aUn ? 1 : -1;
    return a.classLabel.localeCompare(b.classLabel);
  });

  for (const g of list) {
    g.students.sort((a, b) => {
      const ra = parseInt(a.rollNo, 10);
      const rb = parseInt(b.rollNo, 10);
      if (!Number.isNaN(ra) && !Number.isNaN(rb) && ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }

  return list;
}

export function buildDateSubjectPeriodText(config: DutyLeaveFormConfig): string {
  return [config.eventDate.trim(), config.subject.trim(), config.period.trim()]
    .filter(Boolean)
    .join(" · ");
}

function escapeHtml(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function chunkStudents(students: DutyLeaveStudent[]): DutyLeaveStudent[][] {
  if (students.length === 0) return [[]];
  const chunks: DutyLeaveStudent[][] = [];
  for (let i = 0; i < students.length; i += ROWS_PER_FORM) {
    chunks.push(students.slice(i, i + ROWS_PER_FORM));
  }
  return chunks;
}

export function buildDutyLeaveHtmlDocument(
  groups: DutyLeaveGroup[],
  config: DutyLeaveFormConfig
): string {
  const defaultDsp = buildDateSubjectPeriodText(config);
  const pagesHtml: string[] = [];

  for (const group of groups) {
    const sheets = chunkStudents(group.students);
    sheets.forEach((sheetStudents, sheetIndex) => {
      const rowsHtml: string[] = [];
      for (let i = 0; i < ROWS_PER_FORM; i++) {
        const student = sheetStudents[i];
        const slNo = sheetIndex * ROWS_PER_FORM + i + 1;
        if (student) {
          const dsp = student.customDateSubjectPeriod?.trim() || defaultDsp;
          rowsHtml.push(`
            <tr>
              <td class="center">${slNo}</td>
              <td class="center mono">${escapeHtml(student.rollNo || "—")}</td>
              <td class="bold">${escapeHtml(student.name)}</td>
              <td>${escapeHtml(dsp)}</td>
            </tr>
          `);
        } else {
          rowsHtml.push(`
            <tr class="vacant-row">
              <td class="center muted">${slNo}</td>
              <td class="strike-cell"></td>
              <td class="strike-cell"></td>
              <td class="strike-cell"></td>
            </tr>
          `);
        }
      }

      const sheetSuffix = sheets.length > 1 ? ` (Sheet ${sheetIndex + 1} of ${sheets.length})` : "";
      pagesHtml.push(`
        <section class="sheet">
          <header class="doc-header">
            <div class="college">COLLEGE OF ENGINEERING PERUMON</div>
            <div class="sub">Kollam, Kerala · IEprn (${escapeHtml(config.community || "I&E Cell")})</div>
            <div class="title">APPLICATION FOR DUTY LEAVE</div>
          </header>

          <div class="meta-grid">
            <div><span class="label">Programme / Nature of Duty:</span> <span class="val">${escapeHtml(config.eventTitle)}</span></div>
            <div><span class="label">Class / Batch:</span> <span class="val">${escapeHtml(group.classLabel)}${escapeHtml(sheetSuffix)}</span></div>
            <div><span class="label">Date:</span> <span class="val">${escapeHtml(config.eventDate || "—")}</span></div>
            <div><span class="label">Period(s) &amp; Subject:</span> <span class="val">${escapeHtml([config.period, config.subject].filter(Boolean).join(" · ") || "—")}</span></div>
          </div>

          <p class="salutation">
            Respected Sir / Madam,<br />
            Kindly grant duty leave to the following student(s) who participated in / coordinated the programme mentioned above.
          </p>

          <table>
            <thead>
              <tr>
                <th style="width: 8%;">Sl.</th>
                <th style="width: 15%;">Roll No.</th>
                <th style="width: 39%;">Name of Student</th>
                <th style="width: 38%;">Date, Subject &amp; Period</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml.join("")}
            </tbody>
          </table>

          <footer class="sig-grid">
            <div class="sig-box">
              <div class="sig-line"></div>
              <div class="sig-label">${escapeHtml(config.coordinatorName || "Event Coordinator")}</div>
              <div class="sig-sub">Event / ExeCom Coordinator</div>
            </div>
            <div class="sig-box">
              <div class="sig-line"></div>
              <div class="sig-label">Faculty Advisor</div>
              <div class="sig-sub">Recommended / Forwarded</div>
            </div>
            <div class="sig-box">
              <div class="sig-line"></div>
              <div class="sig-label">Head of Department</div>
              <div class="sig-sub">Department of ${escapeHtml(group.department === "Unassigned" ? "________" : group.department)}</div>
            </div>
            <div class="sig-box">
              <div class="sig-line"></div>
              <div class="sig-label">Principal / Dean</div>
              <div class="sig-sub">Sanctioned / Approved</div>
            </div>
          </footer>
        </section>
      `);
    });
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Duty Leave — ${escapeHtml(config.eventTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      background: #e2e8f0;
      font-family: "Times New Roman", Times, Georgia, serif;
      color: #0f172a;
    }
    .sheet {
      width: 210mm;
      min-height: 272mm;
      margin: 0 auto 18px auto;
      padding: 14mm 15mm;
      background: #ffffff;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.14);
      display: flex;
      flex-direction: column;
      page-break-after: always;
    }
    .sheet:last-child { page-break-after: auto; }
    .doc-header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }
    .college { font-size: 16px; font-weight: 700; letter-spacing: 0.5px; }
    .sub { font-size: 11px; color: #334155; margin-top: 2px; }
    .title {
      margin-top: 8px;
      display: inline-block;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 1px;
      border: 1px solid #0f172a;
      padding: 3px 14px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 14px;
      font-size: 12px;
      margin-bottom: 10px;
      padding: 8px 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
    }
    .label { font-weight: 700; }
    .val { font-weight: 400; }
    .salutation { font-size: 12px; line-height: 1.45; margin: 4px 0 10px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #334155; padding: 6px 8px; height: 27px; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; }
    td.center, th:first-child, th:nth-child(2) { text-align: center; }
    td.bold { font-weight: 600; }
    td.mono { font-family: "Courier New", monospace; font-size: 11px; }
    td.muted { color: #94a3b8; }
    .strike-cell {
      position: relative;
      background-image: linear-gradient(
        to bottom right,
        transparent calc(50% - 0.6px),
        #94a3b8 calc(50% - 0.6px),
        #94a3b8 calc(50% + 0.6px),
        transparent calc(50% + 0.6px)
      );
    }
    .sig-grid {
      margin-top: auto;
      padding-top: 38px;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      text-align: center;
      font-size: 11px;
    }
    .sig-line { border-top: 1px solid #0f172a; margin-bottom: 5px; }
    .sig-label { font-weight: 700; }
    .sig-sub { font-size: 10px; color: #475569; margin-top: 2px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { box-shadow: none; margin: 0; width: 100%; min-height: auto; }
    }
  </style>
</head>
<body>
  ${pagesHtml.join("")}
</body>
</html>`;
}

function drawDutyLeavePage(
  doc: jsPDF,
  group: DutyLeaveGroup,
  sheetStudents: DutyLeaveStudent[],
  sheetIndex: number,
  totalSheets: number,
  config: DutyLeaveFormConfig
) {
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = 16;

  // Header
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text("COLLEGE OF ENGINEERING PERUMON", pageW / 2, y, { align: "center" });
  y += 5;

  doc.setFont("times", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(60);
  doc.text(`Kollam, Kerala · IEprn (${config.community || "I&E Cell"})`, pageW / 2, y, { align: "center" });
  doc.setTextColor(15);
  y += 5;

  doc.setDrawColor(20);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.rect(pageW / 2 - 38, y - 4.5, 76, 7);
  doc.text("APPLICATION FOR DUTY LEAVE", pageW / 2, y + 0.5, { align: "center" });
  y += 9;

  // Metadata box
  const sheetSuffix = totalSheets > 1 ? ` (Sheet ${sheetIndex + 1}/${totalSheets})` : "";
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(180);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentW, 18, "FD");

  doc.setFontSize(9.5);
  const colMid = margin + contentW * 0.54;
  doc.setFont("times", "bold");
  doc.text("Programme:", margin + 3, y + 6);
  doc.setFont("times", "normal");
  doc.text(doc.splitTextToSize(config.eventTitle, 74)[0] || "", margin + 24, y + 6);

  doc.setFont("times", "bold");
  doc.text("Class / Batch:", colMid, y + 6);
  doc.setFont("times", "normal");
  doc.text(`${group.classLabel}${sheetSuffix}`, colMid + 24, y + 6);

  doc.setFont("times", "bold");
  doc.text("Date:", margin + 3, y + 13);
  doc.setFont("times", "normal");
  doc.text(config.eventDate || "—", margin + 24, y + 13);

  doc.setFont("times", "bold");
  doc.text("Period / Sub:", colMid, y + 13);
  doc.setFont("times", "normal");
  const psText = [config.period, config.subject].filter(Boolean).join(" · ") || "—";
  doc.text(doc.splitTextToSize(psText, 55)[0] || "", colMid + 24, y + 13);
  y += 24;

  // Salutation
  doc.setFont("times", "normal");
  doc.setFontSize(9.5);
  doc.text(
    "Respected Sir / Madam, kindly grant duty leave to the following student(s) for attending / coordinating the above programme:",
    margin,
    y,
    { maxWidth: contentW }
  );
  y += 9;

  // Table
  const colWidths = [12, 26, 74, contentW - 112];
  const rowH = 9.5;
  const headers = ["Sl.", "Roll No.", "Name of Student", "Date, Subject & Period"];

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(50);
  doc.setLineWidth(0.3);
  let x = margin;
  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  headers.forEach((h, idx) => {
    doc.rect(x, y, colWidths[idx], rowH, "FD");
    const align = idx < 2 ? "center" : "left";
    const tx = align === "center" ? x + colWidths[idx] / 2 : x + 2.5;
    doc.text(h, tx, y + 6.2, { align });
    x += colWidths[idx];
  });
  y += rowH;

  const defaultDsp = buildDateSubjectPeriodText(config);
  for (let i = 0; i < ROWS_PER_FORM; i++) {
    const student = sheetStudents[i];
    const slNo = sheetIndex * ROWS_PER_FORM + i + 1;
    x = margin;

    colWidths.forEach((w) => {
      doc.setDrawColor(70);
      doc.rect(x, y, w, rowH);
      x += w;
    });

    x = margin;
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.setTextColor(student ? 15 : 150);
    doc.text(String(slNo), x + colWidths[0] / 2, y + 6.2, { align: "center" });
    x += colWidths[0];

    if (student) {
      doc.setTextColor(15);
      doc.text(student.rollNo || "—", x + colWidths[1] / 2, y + 6.2, { align: "center" });
      x += colWidths[1];

      doc.setFont("times", "bold");
      doc.text(doc.splitTextToSize(student.name, colWidths[2] - 4)[0] || "", x + 2.5, y + 6.2);
      x += colWidths[2];

      doc.setFont("times", "normal");
      const dsp = student.customDateSubjectPeriod?.trim() || defaultDsp;
      doc.text(doc.splitTextToSize(dsp, colWidths[3] - 4)[0] || "", x + 2.5, y + 6.2);
    } else {
      // Strike through vacant cells
      doc.setDrawColor(160);
      doc.setLineWidth(0.25);
      for (let c = 1; c < colWidths.length; c++) {
        doc.line(x + 2, y + 2, x + colWidths[c] - 2, y + rowH - 2);
        x += colWidths[c];
      }
      doc.setLineWidth(0.3);
    }

    y += rowH;
  }

  // Signatures
  const sigY = Math.max(y + 24, 260);
  const sigCols = [
    [config.coordinatorName || "Event Coordinator", "Event / ExeCom Coordinator"],
    ["Faculty Advisor", "Recommended / Forwarded"],
    ["Head of Department", `Dept. of ${group.department === "Unassigned" ? "____" : group.department}`],
    ["Principal / Dean", "Sanctioned / Approved"],
  ];
  const sigW = contentW / 4;
  doc.setDrawColor(20);
  doc.setTextColor(15);
  sigCols.forEach(([title, sub], idx) => {
    const cx = margin + idx * sigW + sigW / 2;
    doc.line(margin + idx * sigW + 4, sigY, margin + (idx + 1) * sigW - 4, sigY);
    doc.setFont("times", "bold");
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(title, sigW - 6)[0] || title, cx, sigY + 4.5, { align: "center" });
    doc.setFont("times", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(80);
    doc.text(sub, cx, sigY + 8.5, { align: "center" });
    doc.setTextColor(15);
  });
}

export function generateDutyLeavePdfBlob(
  groups: DutyLeaveGroup[],
  config: DutyLeaveFormConfig
): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  let first = true;

  for (const group of groups) {
    const sheets = chunkStudents(group.students);
    sheets.forEach((sheetStudents, sheetIdx) => {
      if (!first) doc.addPage();
      first = false;
      drawDutyLeavePage(doc, group, sheetStudents, sheetIdx, sheets.length, config);
    });
  }

  return doc.output("blob");
}

