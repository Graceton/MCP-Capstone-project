
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { useApp } from "@modelcontextprotocol/ext-apps/react";
import "./App.css";

type Student = {
  rollNumber: string;
  name: string;
  totalClasses: number;
  attendedClasses: number;
  attendancePercentage: number;
  eligibility: string;
};

function Dashboard() {
  const [student, setStudent] = useState<Student | null>(null);
  const [rollNumber, setRollNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const { app, error } = useApp({
    appInfo: {
      name: "AttendAI Dashboard",
      version: "1.0.0"
    },
    capabilities: {},
    onAppCreated: (app) => {
      app.ontoolresult = (result) => {
        try {
          const textItem = result.content?.find(
            (item) => item.type === "text"
          );

          if (!textItem || !("text" in textItem)) {
            setErrorMessage("No attendance data received.");
            return;
          }

          setStudent(JSON.parse(textItem.text) as Student);
          setErrorMessage("");
        } catch {
          setErrorMessage("Could not read attendance data.");
        }
      };
    }
  });

  async function loadAttendance() {
    const roll = rollNumber.trim();

    if (!/^\d+$/.test(roll)) {
      setErrorMessage("Please enter a valid numeric roll number.");
      return;
    }

    if (!app) {
      setErrorMessage("MCP connection is not ready.");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    setStudent(null);

    try {
      const result = await app.callServerTool({
        name: "attendance_dashboard",
        arguments: {
          rollNumber: roll
        }
      });

      if (result.isError) {
        const message = result.content?.find(
          (item) => item.type === "text"
        );

        throw new Error(
          message && "text" in message
            ? message.text
            : "Student not found."
        );
      }

      const textItem = result.content?.find(
        (item) => item.type === "text"
      );

      if (!textItem || !("text" in textItem)) {
        throw new Error("No attendance data received.");
      }

      const data = JSON.parse(textItem.text) as Student;
      setStudent(data);

    } catch (err) {
      setStudent(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to retrieve attendance."
      );
    } finally {
      setLoading(false);
    }
  }

  if (error) {
    return (
      <main className="container">
        <p className="error">Connection error: {error.message}</p>
      </main>
    );
  }

  if (!app) {
    return (
      <main className="container">
        <p>Connecting to AttendAI...</p>
      </main>
    );
  }

  return (
    <main className="container">
      <header className="header">
        <div className="logo">A</div>

        <div>
          <h1>AttendAI</h1>
          <p>AI-Powered Student Attendance Assistant</p>
        </div>
      </header>

      <section className="panel">
        <h2>Attendance Lookup</h2>

        <p className="description">
          Search for a student using their roll number.
        </p>

        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            loadAttendance();
          }}
        >
          <input
            type="text"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="Enter student roll number"
            aria-label="Student roll number"
          />

          <button type="submit" disabled={loading}>
            {loading ? "Searching..." : "Search"}
          </button>
        </form>

        {errorMessage && (
          <p className="error">{errorMessage}</p>
        )}

        {loading && (
          <p className="loading">Fetching attendance records...</p>
        )}
      </section>

      {student && (
        <section className="panel results">
          <div className="student-heading">
            <div>
              <p className="muted">Student name</p>
              <h2>{student.name}</h2>
              <p>Roll Number: {student.rollNumber}</p>
            </div>

            <span
              className={
                student.eligibility === "Eligible"
                  ? "status eligible"
                  : "status below"
              }
            >
              {student.eligibility}
            </span>
          </div>

          <div className="percentage">
            <p className="muted">Attendance Percentage</p>

            <h2>
              {Number(student.attendancePercentage).toFixed(2)}%
            </h2>

            <div className="progress">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, student.attendancePercentage)
                  )}%`
                }}
              />
            </div>

            <p className="muted">
              Required attendance: 75%
            </p>
          </div>

          <div className="stats">
            <div className="stat">
              <p>Classes Attended</p>
              <h2>{student.attendedClasses}</h2>
            </div>

            <div className="stat">
              <p>Total Classes</p>
              <h2>{student.totalClasses}</h2>
            </div>
          </div>

          <button
            className="ask-button"
            onClick={() =>
              app.sendMessage({
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `Explain the attendance result for ${student.name}, roll number ${student.rollNumber}. Their attendance is ${student.attendancePercentage}%.`
                  }
                ]
              })
            }
          >
            Ask AI to Explain
          </button>
        </section>
      )}

      <footer>
        AttendAI · Powered by MCP and Gemini
      </footer>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Dashboard />);
