import { jsPDF } from "jspdf";

export const DUTY_LEAVE_DEPARTMENTS = ["CSE", "AI", "ME", "ECS", "EC", "EEE"] as const;
export const DUTY_LEAVE_SEMESTERS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"] as const;
export const ROWS_PER_FORM = 20;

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
      const classLabel = parts.length > 0 ? parts.join(" ") : "Unassigned";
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
    .join(", ");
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
              <td class="serial">${slNo}</td>
              <td>${escapeHtml(student.name)}</td>
              <td class="class-cell">${escapeHtml(group.classLabel)}</td>
              <td class="roll-cell">${escapeHtml(student.rollNo || "")}</td>
              <td>${escapeHtml(dsp)}</td>
              <td></td>
            </tr>
          `);
        } else {
          rowsHtml.push(`
            <tr class="vacant-row">
              <td class="serial">${slNo}</td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
            </tr>
          `);
        }
      }

      const vacantCount = Math.max(0, ROWS_PER_FORM - sheetStudents.length);
      const strikeTopPx = 37 + sheetStudents.length * 23;
      const strikeHeightPx = vacantCount * 23;
      const strikeOverlayHtml =
        vacantCount > 0
          ? `<div class="vacant-strike-overlay" data-filled="${sheetStudents.length}" style="top:${strikeTopPx}px;height:${strikeHeightPx}px;">
               <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                 <line x1="0" y1="0" x2="100" y2="100" stroke="#334155" stroke-width="1.4" vector-effect="non-scaling-stroke" />
               </svg>
             </div>`
          : "";

      pagesHtml.push(`
        <div class="page">
          <!-- HEADER -->
          <div class="top-line">
            <span>DIGITALLY GENERATED BY IEPRN</span>
            <strong>College of Engineering Perumon</strong>
          </div>

          <!-- VISION AND MISSION -->
          <div class="vision-box">
            <div>
              <h3>VISION</h3>
              <p>
                A premier provider of global talent to excel in
                Technical education, Research and Development
                for moulding Engineers to lead competitive
                professional environs in the nation.
              </p>

              <h3>MISSION</h3>
              <p>
                • To mould quality Engineers by providing them
                with the fundamental knowledge, analytical skills,
                creativity.
              </p>
            </div>

            <div>
              <p>
                Innovation, integrity and ethics to suit the needs
                of the society.
              </p>
              <p>
                • To prepare Engineers globally competent in
                Technical and Leadership skills to solve
                increasingly challenging Technological problems
                for the betterment of the community.
              </p>
            </div>
          </div>

          <!-- TITLE -->
          <div class="heading">
            Request for Duty Leave
          </div>

          <!-- ADDRESS -->
          <div class="address">
            To<br>
            The Principal<br>
            College of Engineering Perumon, Kollam
          </div>

          <!-- NATURE OF DUTY -->
          <div class="nature">
            Nature of duty/programme attended:
            <span>${escapeHtml(config.eventTitle)}</span>
          </div>

          <!-- STUDENT DETAILS TABLE -->
          <div class="table-wrap">
            <table>
              <colgroup>
                <col class="serial">
                <col class="student">
                <col class="class">
                <col class="roll">
                <col class="details">
                <col class="signature">
              </colgroup>

              <thead>
                <tr>
                  <th>Sl.<br>No.</th>
                  <th>Name of student (s)</th>
                  <th>Class</th>
                  <th>Roll<br>No.</th>
                  <th>Date, Subject and Period</th>
                  <th>Signature</th>
                </tr>
              </thead>

              <tbody>
                ${rowsHtml.join("")}
              </tbody>
            </table>
            ${strikeOverlayHtml}
          </div>

          <!-- NOTE -->
          <div class="note">
            All the above students have obtained prior permission
            from me in order to attend the duty / programme
            specified above and duty leave may be granted to them.
          </div>

          <!-- ELIGIBLE STUDENTS -->
          <div class="eligible">
            No. of students Eligible for Duty Leave in this form:
            <span class="eligible-line">${sheetStudents.length}</span>
            (strike out vacant rows)
          </div>

          <!-- DATE AND SIGNATURE -->
          <div class="date-sign">
            Date, Name &amp; Signature of:
          </div>

          <!-- AUTHORITIES -->
          <div class="signatures">
            <span>Class Tutor</span>
            <span>H.O.D.</span>
            <span>Staff In charge</span>
          </div>

          <!-- PRINCIPAL -->
          <div class="principal">
            PRINCIPAL
          </div>
        </div>
      `);
    });
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Request for Duty Leave — ${escapeHtml(config.eventTitle)}</title>
<style>
@page {
    size: A4 portrait;
    margin: 15mm;
}

* {
    box-sizing: border-box;
}

html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    font-family: "Times New Roman", serif;
    font-size: 12px;
    color: #000;
    background: #e2e8f0;
}

.page {
    width: 210mm;
    min-height: 297mm;
    margin: 12px auto;
    padding: 15mm;
    background: #fff;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
    page-break-after: always;
}

.page:last-child {
    page-break-after: auto;
}

/* TOP HEADER */
.top-line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9px;
    margin-bottom: 5px;
}

/* VISION AND MISSION */
.vision-box {
    border: 2px solid black;
    padding: 8px 12px;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 15px;
    text-align: justify;
    font-size: 12px;
    line-height: 1.2;
}

.vision-box h3 {
    text-align: center;
    text-decoration: underline;
    margin: 0 0 5px;
    font-size: 15px;
}

.vision-box p {
    margin: 4px 0;
}

/* MAIN HEADING */
.heading {
    text-align: center;
    font-size: 19px;
    font-weight: bold;
    text-decoration: underline;
    margin: 12px 0 16px;
}

/* ADDRESS */
.address {
    font-weight: bold;
    line-height: 1.4;
}

/* NATURE OF DUTY */
.nature {
    margin: 10px 0;
    font-weight: bold;
}

.nature span {
    display: inline-block;
    border-bottom: 1px solid black;
    width: 63%;
    padding: 0 4px 1px;
    font-weight: normal;
}

/* STUDENT TABLE */
.table-wrap {
    position: relative;
    width: 100%;
}

.vacant-strike-overlay {
    position: absolute;
    left: 7%;
    width: 93%;
    pointer-events: none;
    z-index: 2;
}

.vacant-strike-overlay svg {
    display: block;
    width: 100%;
    height: 100%;
}

table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 11px;
}

th, td {
    border: 1px solid black;
    padding: 3px 4px;
    height: 23px;
    overflow: hidden;
}

th {
    text-align: center;
    font-weight: bold;
    height: 37px;
}

.serial {
    width: 7%;
    text-align: center;
}

.student {
    width: 29%;
}

.class, .class-cell {
    width: 11%;
    text-align: center;
}

.roll, .roll-cell {
    width: 9%;
    text-align: center;
}

.details {
    width: 31%;
}

.signature {
    width: 13%;
}

/* NOTE */
.note {
    font-weight: bold;
    margin-top: 6px;
    line-height: 1.25;
    text-align: justify;
}

/* ELIGIBLE STUDENTS */
.eligible {
    margin-top: 15px;
    font-weight: bold;
}

.eligible-line {
    display: inline-block;
    width: 20%;
    border-bottom: 1px solid black;
    height: 14px;
    text-align: center;
}

/* DATE AND SIGNATURE */
.date-sign {
    margin-top: 18px;
    font-weight: bold;
}

.signatures {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 32px;
    font-weight: bold;
}

.principal {
    text-align: right;
    margin-top: 18px;
    font-weight: bold;
    padding-right: 10px;
}

/* PRINT SETTINGS */
@media print {
    html, body {
        width: 100%;
        margin: 0;
        padding: 0;
        background: #fff;
    }

    .page {
        width: 100%;
        min-height: auto;
        margin: 0;
        padding: 0;
        box-shadow: none;
    }

    * {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
    }
}
</style>
</head>
<body>
${pagesHtml.join("")}
<script>
(function () {
  function alignVacantStrikes() {
    var wraps = document.querySelectorAll(".table-wrap");
    for (var i = 0; i < wraps.length; i++) {
      var wrap = wraps[i];
      var overlay = wrap.querySelector(".vacant-strike-overlay");
      if (!overlay) continue;
      var tbody = wrap.querySelector("tbody");
      if (!tbody) continue;
      var filled = parseInt(overlay.getAttribute("data-filled") || "0", 10);
      var rows = tbody.querySelectorAll("tr");
      var firstVacant = rows[filled];
      if (!firstVacant) continue;
      var top = firstVacant.offsetTop;
      var bottom = tbody.offsetTop + tbody.offsetHeight;
      var h = bottom - top;
      if (h > 0) {
        overlay.style.top = top + "px";
        overlay.style.height = h + "px";
      }
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", alignVacantStrikes);
  } else {
    alignVacantStrikes();
  }
})();
</script>
</body>
</html>`;
}

function drawDutyLeavePage(
  doc: jsPDF,
  group: DutyLeaveGroup,
  sheetStudents: DutyLeaveStudent[],
  sheetIndex: number,
  config: DutyLeaveFormConfig
) {
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const margin = 15;
  const contentW = pageW - margin * 2; // 180mm
  let y = 13;

  // TOP HEADER
  doc.setFont("times", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(0);
  doc.text("DIGITALLY GENERATED BY IEPRN", margin, y);
  doc.setFont("times", "bold");
  doc.text("College of Engineering Perumon", pageW - margin, y, { align: "right" });
  y += 2.5;

  // VISION & MISSION BOX
  const boxH = 44;
  const colGap = 6;
  const colW = (contentW - 8 - colGap) / 2;
  doc.setDrawColor(0);
  doc.setLineWidth(0.6);
  doc.rect(margin, y, contentW, boxH);

  const leftX = margin + 4;
  const rightX = margin + 4 + colW + colGap;

  // Left column: VISION + MISSION
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  const vTitle = "VISION";
  doc.text(vTitle, leftX + colW / 2, y + 5, { align: "center" });
  const vW = doc.getTextWidth(vTitle);
  doc.setLineWidth(0.3);
  doc.line(leftX + colW / 2 - vW / 2, y + 5.7, leftX + colW / 2 + vW / 2, y + 5.7);

  doc.setFont("times", "normal");
  doc.setFontSize(8.5);
  const visionLines = doc.splitTextToSize(
    "A premier provider of global talent to excel in Technical education, Research and Development for moulding Engineers to lead competitive professional environs in the nation.",
    colW
  );
  doc.text(visionLines, leftX, y + 9.5, { lineHeightFactor: 1.15 });

  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  const mTitle = "MISSION";
  doc.text(mTitle, leftX + colW / 2, y + 27, { align: "center" });
  const mW = doc.getTextWidth(mTitle);
  doc.line(leftX + colW / 2 - mW / 2, y + 27.7, leftX + colW / 2 + mW / 2, y + 27.7);

  doc.setFont("times", "normal");
  doc.setFontSize(8.5);
  const missionLeftLines = doc.splitTextToSize(
    "• To mould quality Engineers by providing them with the fundamental knowledge, analytical skills, creativity.",
    colW
  );
  doc.text(missionLeftLines, leftX, y + 31.5, { lineHeightFactor: 1.15 });

  // Right column
  const missionRight1 = doc.splitTextToSize(
    "Innovation, integrity and ethics to suit the needs of the society.",
    colW
  );
  doc.text(missionRight1, rightX, y + 7, { lineHeightFactor: 1.15 });

  const missionRight2 = doc.splitTextToSize(
    "• To prepare Engineers globally competent in Technical and Leadership skills to solve increasingly challenging Technological problems for the betterment of the community.",
    colW
  );
  doc.text(missionRight2, rightX, y + 18, { lineHeightFactor: 1.15 });

  y += boxH + 6.5;

  // MAIN HEADING
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  const heading = "Request for Duty Leave";
  doc.text(heading, pageW / 2, y, { align: "center" });
  const headW = doc.getTextWidth(heading);
  doc.setLineWidth(0.35);
  doc.line(pageW / 2 - headW / 2, y + 0.9, pageW / 2 + headW / 2, y + 0.9);
  y += 7;

  // ADDRESS
  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.text("To", margin, y);
  doc.text("The Principal", margin, y + 4.2);
  doc.text("College of Engineering Perumon, Kollam", margin, y + 8.4);
  y += 14;

  // NATURE OF DUTY
  const naturePrefix = "Nature of duty/programme attended: ";
  doc.setFont("times", "bold");
  doc.text(naturePrefix, margin, y);
  const prefixW = doc.getTextWidth(naturePrefix);
  doc.setLineWidth(0.25);
  doc.line(margin + prefixW, y + 0.8, pageW - margin, y + 0.8);
  doc.setFont("times", "normal");
  doc.text(
    doc.splitTextToSize(config.eventTitle || "", contentW - prefixW - 2)[0] || "",
    margin + prefixW + 1.5,
    y
  );
  y += 4.5;

  // 20-ROW STUDENT DETAILS TABLE (7%, 29%, 11%, 9%, 31%, 13%)
  const colWidths = [
    contentW * 0.07,
    contentW * 0.29,
    contentW * 0.11,
    contentW * 0.09,
    contentW * 0.31,
    contentW * 0.13,
  ];
  const headerH = 9.5;
  const rowH = 6.0;

  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.setFont("times", "bold");
  doc.setFontSize(8.5);

  const headerSpecs: { lines: string[]; yOff: number }[] = [
    { lines: ["Sl.", "No."], yOff: 3.6 },
    { lines: ["Name of student (s)"], yOff: 5.8 },
    { lines: ["Class"], yOff: 5.8 },
    { lines: ["Roll", "No."], yOff: 3.6 },
    { lines: ["Date, Subject and Period"], yOff: 5.8 },
    { lines: ["Signature"], yOff: 5.8 },
  ];

  let x = margin;
  headerSpecs.forEach((h, idx) => {
    doc.rect(x, y, colWidths[idx], headerH);
    h.lines.forEach((ln, li) => {
      doc.text(ln, x + colWidths[idx] / 2, y + h.yOff + li * 3.4, { align: "center" });
    });
    x += colWidths[idx];
  });
  y += headerH;

  const defaultDsp = buildDateSubjectPeriodText(config);
  doc.setFontSize(8.2);
  const bodyStartY = y;

  for (let i = 0; i < ROWS_PER_FORM; i++) {
    const student = sheetStudents[i];
    const slNo = sheetIndex * ROWS_PER_FORM + i + 1;
    x = margin;

    colWidths.forEach((w) => {
      doc.setDrawColor(0);
      doc.rect(x, y, w, rowH);
      x += w;
    });

    x = margin;
    doc.setFont("times", "normal");
    doc.setTextColor(0);
    doc.text(String(slNo), x + colWidths[0] / 2, y + 4.1, { align: "center" });
    x += colWidths[0];

    if (student) {
      doc.text(doc.splitTextToSize(student.name, colWidths[1] - 2)[0] || "", x + 1.2, y + 4.1);
      x += colWidths[1];

      doc.text(group.classLabel, x + colWidths[2] / 2, y + 4.1, { align: "center" });
      x += colWidths[2];

      doc.text(student.rollNo || "", x + colWidths[3] / 2, y + 4.1, { align: "center" });
      x += colWidths[3];

      const dsp = student.customDateSubjectPeriod?.trim() || defaultDsp;
      doc.text(doc.splitTextToSize(dsp, colWidths[4] - 2)[0] || "", x + 1.2, y + 4.1);
    }

    y += rowH;
  }

  // Single diagonal strike-out across all vacant rows from top-left to bottom-right
  if (sheetStudents.length < ROWS_PER_FORM) {
    const vacantStartX = margin + colWidths[0];
    const vacantStartY = bodyStartY + sheetStudents.length * rowH;
    const vacantEndX = margin + contentW;
    const vacantEndY = bodyStartY + ROWS_PER_FORM * rowH;
    doc.setDrawColor(80);
    doc.setLineWidth(0.35);
    doc.line(vacantStartX, vacantStartY, vacantEndX, vacantEndY);
    doc.setDrawColor(0);
    doc.setLineWidth(0.25);
  }

  y += 4.5;

  // NOTE
  doc.setFont("times", "bold");
  doc.setFontSize(8.8);
  const noteLines = doc.splitTextToSize(
    "All the above students have obtained prior permission from me in order to attend the duty / programme specified above and duty leave may be granted to them.",
    contentW
  );
  doc.text(noteLines, margin, y, { lineHeightFactor: 1.2 });
  y += noteLines.length * 4 + 3.5;

  // ELIGIBLE COUNT
  const eligPrefix = "No. of students Eligible for Duty Leave in this form: ";
  doc.text(eligPrefix, margin, y);
  const epW = doc.getTextWidth(eligPrefix);
  const lineW = 36;
  doc.line(margin + epW, y + 0.8, margin + epW + lineW, y + 0.8);
  doc.text(String(sheetStudents.length), margin + epW + lineW / 2, y, { align: "center" });
  doc.text(" (strike out vacant rows)", margin + epW + lineW + 1, y);
  y += 7;

  // DATE & SIGNATURES
  doc.text("Date, Name & Signature of:", margin, y);
  y += 11;

  doc.text("Class Tutor", margin, y);
  doc.text("H.O.D.", pageW / 2, y, { align: "center" });
  doc.text("Staff In charge", pageW - margin, y, { align: "right" });
  y += 9;

  doc.text("PRINCIPAL", pageW - margin - 3, y, { align: "right" });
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
      drawDutyLeavePage(doc, group, sheetStudents, sheetIdx, config);
    });
  }

  return doc.output("blob");
}
