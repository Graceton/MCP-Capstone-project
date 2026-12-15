
import { App } from "@modelcontextprotocol/ext-apps";
import "./style.css";
const statusElement = document.getElementById("status")!;
const dashboardElement = document.getElementById("dashboard")!;

const app = new App({
  name: "AttendAI Dashboard",
  version: "1.0.0"
});

function showError(message: string) {
  statusElement.textContent = message;
  dashboardElement.hidden = true;
}

app.ontoolresult = (result) => {
  try {
    const textItem = result.content?.find(
      (item) => item.type === "text"
    );

    if (!textItem || !("text" in textItem)) {
      showError("No attendance data was returned.");
      return;
    }

    const student = JSON.parse(textItem.text);

    if (student.attendancePercentage === undefined) {
      showError("The returned data is not a valid attendance record.");
      return;
    }

    document.getElementById("studentName")!.textContent =
      student.name;

    document.getElementById("rollNumber")!.textContent =
      `Roll number: ${student.rollNumber}`;

    document.getElementById("percentage")!.textContent =
      `${student.attendancePercentage}%`;

    document.getElementById("attended")!.textContent =
      student.attendedClasses;

    document.getElementById("total")!.textContent =
      student.totalClasses;

    document.getElementById("eligibility")!.textContent =
      student.eligibility;

    const progress = Math.min(
      100,
      Math.max(0, student.attendancePercentage)
    );

    (document.getElementById("progressBar") as HTMLElement)
      .style.width = `${progress}%`;

    statusElement.textContent = "Attendance data loaded.";
    dashboardElement.hidden = false;

  } catch (error) {
    showError(`Unable to display attendance: ${String(error)}`);
  }
};

app.onerror = (error) => {
  showError(`Application error: ${error.message}`);
};

app.connect();
