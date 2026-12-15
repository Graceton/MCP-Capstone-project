
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE
} from "@modelcontextprotocol/ext-apps/server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Student {
  rollNumber: string;
  name: string;
  totalClasses: number;
  attendedClasses: number;
}

async function loadAttendance(): Promise<Student[]> {
  const filePath = path.join(__dirname, "attendance.json");
  const data = await readFile(filePath, "utf-8");
  const students: unknown = JSON.parse(data);

  if (!Array.isArray(students)) {
    throw new Error("Attendance data must be an array.");
  }

  return students as Student[];
}

const server = new McpServer({
  name: "attendai-server",
  version: "1.0.0"
});

// ==========================================
// MCP APP CONFIGURATION
// ==========================================

const dashboardUri = "ui://attendance/dashboard";

// ==========================================
// TOOL 1: GET ATTENDANCE
// ==========================================

server.tool(
  "get_attendance",
  "Retrieve a student's attendance record using their roll number.",
  {
    rollNumber: z.string().regex(
      /^\d+$/,
      "Roll number must contain digits only."
    )
  },
  async ({ rollNumber }) => {
    try {
      const students = await loadAttendance();

      const student = students.find(
        (s) => s.rollNumber === rollNumber
      );

      if (!student) {
        return {
          content: [{
            type: "text",
            text: `No student found with roll number ${rollNumber}.`
          }],
          isError: true
        };
      }

      return {
        content: [{
          type: "text",
          text: JSON.stringify(student, null, 2)
        }]
      };

    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Could not retrieve attendance: ${String(error)}`
        }],
        isError: true
      };
    }
  }
);

// ==========================================
// TOOL 2: CALCULATE ATTENDANCE
// ==========================================

server.tool(
  "calculate_attendance",
  "Calculate a student's attendance percentage using their roll number.",
  {
    rollNumber: z.string().regex(
      /^\d+$/,
      "Roll number must contain digits only."
    )
  },
  async ({ rollNumber }) => {
    try {
      const students = await loadAttendance();

      const student = students.find(
        (s) => s.rollNumber === rollNumber
      );

      if (!student) {
        return {
          content: [{
            type: "text",
            text: `No student found with roll number ${rollNumber}.`
          }],
          isError: true
        };
      }

      if (
        student.totalClasses <= 0 ||
        student.attendedClasses < 0 ||
        student.attendedClasses > student.totalClasses
      ) {
        throw new Error("Invalid attendance values in the dataset.");
      }

      const percentage =
        (student.attendedClasses / student.totalClasses) * 100;

      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            name: student.name,
            rollNumber: student.rollNumber,
            attendedClasses: student.attendedClasses,
            totalClasses: student.totalClasses,
            attendancePercentage: Number(percentage.toFixed(2)),
            eligibility: percentage >= 75 ? "Eligible" : "Below 75%"
          }, null, 2)
        }]
      };

    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Could not calculate attendance: ${String(error)}`
        }],
        isError: true
      };
    }
  }
);

// ==========================================
// TOOL 3: ATTENDANCE DASHBOARD (MCP APP)
// ==========================================

registerAppTool(
  server,
  "attendance_dashboard",
  {
    title: "AttendAI Attendance Dashboard",
    description:
      "Retrieve a student's attendance and display it in the AttendAI dashboard.",

    inputSchema: z.object({
      rollNumber: z.string().regex(
        /^\d+$/,
        "Roll number must contain digits only."
      )
    }),

    _meta: {
      ui: {
        resourceUri: dashboardUri
      }
    }
  },

  async ({ rollNumber }) => {
    try {
      const students = await loadAttendance();

      const student = students.find(
        (s) => s.rollNumber === rollNumber
      );

      if (!student) {
        return {
          content: [{
            type: "text",
            text: `No student found with roll number ${rollNumber}.`
          }],
          isError: true
        };
      }

      if (
        student.totalClasses <= 0 ||
        student.attendedClasses < 0 ||
        student.attendedClasses > student.totalClasses
      ) {
        throw new Error("Invalid attendance values in the dataset.");
      }

      const percentage =
        (student.attendedClasses / student.totalClasses) * 100;

      const dashboardData = {
        ...student,
        attendancePercentage: Number(percentage.toFixed(2)),
        eligibility: percentage >= 75 ? "Eligible" : "Below 75%"
      };

      return {
        content: [{
          type: "text",
          text: JSON.stringify(dashboardData, null, 2)
        }]
      };

    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Dashboard error: ${String(error)}`
        }],
        isError: true
      };
    }
  }
);

// ==========================================
// MCP APP RESOURCE: DASHBOARD HTML
// ==========================================

registerAppResource(
  server,
  "AttendAI Dashboard",
  dashboardUri,
  {
    mimeType: RESOURCE_MIME_TYPE
  },

  async (uri) => {
    const htmlPath = path.join(
      __dirname,
      "dist",
      "mcp-ui",
      "index.html"
    );

    const html = await readFile(htmlPath, "utf-8");

    return {
      contents: [{
        uri: uri.href,
        mimeType: RESOURCE_MIME_TYPE,
        text: html
      }]
    };
  }
);

// ==========================================
// RESOURCE 1: ALL STUDENTS
// ==========================================

server.resource(
  "student-attendance",
  "attendance://students",
  async (uri) => {
    const students = await loadAttendance();

    return {
      contents: [{
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(students, null, 2)
      }]
    };
  }
);

// ==========================================
// RESOURCE 2: ATTENDANCE SUMMARY
// ==========================================

server.resource(
  "attendance-summary",
  "attendance://summary",
  async (uri) => {
    const students = await loadAttendance();

    const summary = {
      totalStudents: students.length,

      totalClasses: students[0]?.totalClasses ?? 0,

      averageAttendance: students.length
        ? Number((
            students.reduce(
              (sum, s) =>
                sum + (s.attendedClasses / s.totalClasses) * 100,
              0
            ) / students.length
          ).toFixed(2))
        : 0
    };

    return {
      contents: [{
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(summary, null, 2)
      }]
    };
  }
);

// ==========================================
// START MCP SERVER
// ==========================================

async function main() {
  const transport = new StdioServerTransport();

  await server.connect(transport);

  console.error("AttendAI MCP Server is running.");
}

main().catch((error) => {
  console.error("MCP Server failed to start:", error);
  process.exit(1);
});
