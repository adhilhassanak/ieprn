import { describe, it, expect } from "vitest";
import {
  ROWS_PER_FORM,
  buildDutyLeaveHtmlDocument,
  groupDutyLeaveStudents,
  normalizeDepartment,
  normalizeSemester,
  parseStudentFromParticipant,
} from "@/lib/dutyLeave";

describe("dutyLeave utility", () => {
  it("normalizes department and semester strings", () => {
    expect(normalizeDepartment("Computer Science and Engineering")).toBe("CSE");
    expect(normalizeDepartment("AIML")).toBe("AI");
    expect(normalizeDepartment("eee")).toBe("EEE");
    expect(normalizeSemester("4")).toBe("S4");
    expect(normalizeSemester("s6")).toBe("S6");
    expect(normalizeSemester("")).toBe("Unassigned");
  });

  it("parses participant answers and enriches from execom profile hint", () => {
    const student = parseStudentFromParticipant(
      {
        id: "p1",
        full_name: "Asha Nair",
        gmail: "asha@example.com",
        semester: "5",
        answers: { Department: "CSE", Roll: "12" },
      },
      { gmail: "asha@example.com", branch: "CSE", division: "B", semester: "5" },
    );

    expect(student.department).toBe("CSE");
    expect(student.semester).toBe("S5");
    expect(student.division).toBe("B");
    expect(student.rollNo).toBe("12");
    expect(student.included).toBe(true);
  });

  it("groups included students by class and builds CEP Request for Duty Leave HTML with 20 rows", () => {
    expect(ROWS_PER_FORM).toBe(20);

    const students = [
      {
        id: "1",
        name: "Student One",
        email: "one@example.com",
        department: "CSE",
        semester: "S5",
        division: "A",
        rollNo: "10",
        included: true,
      },
      {
        id: "2",
        name: "Excluded Student",
        email: "two@example.com",
        department: "CSE",
        semester: "S5",
        division: "A",
        rollNo: "11",
        included: false,
      },
    ];

    const groups = groupDutyLeaveStudents(students, "Ideathon 2026");
    expect(groups).toHaveLength(1);
    expect(groups[0].classLabel).toBe("S5 CSE A");
    expect(groups[0].students).toHaveLength(1);

    const html = buildDutyLeaveHtmlDocument(groups, {
      eventTitle: "Ideathon 2026",
      community: "IIC",
      eventDate: "19/12/2026",
      subject: "",
      period: "Period 1–4",
      coordinatorName: "Lead Name",
    });

    expect(html).toContain("Request for Duty Leave");
    expect(html).toContain("VISION");
    expect(html).toContain("MISSION");
    expect(html).toContain("Class Tutor");
    expect(html).toContain("Staff In charge");
    expect(html).toContain("Student One");
    expect(html).not.toContain("Excluded Student");
    expect(html).toContain("vacant-row");
    expect(html).toContain("vacant-strike-overlay");
    expect(html).not.toContain('class="strike-cell"');
    expect(html).toContain('<td class="serial">20</td>');
  });
});
