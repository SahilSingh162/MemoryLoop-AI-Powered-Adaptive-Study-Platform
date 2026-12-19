// PostgreSQL dates may be returned as date-only strings or timestamps.
export function dateInput(value = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function examLabel(value) {
  const date = dateInput(value);
  return date ? new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  }) : "Not set";
}

export function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length > 1
    ? words.slice(0, 4).map(word => word[0]).join("").toUpperCase()
    : (words[0] || "S").slice(0, 4).toUpperCase();
}

export function bookStyle(id) {
  const styles = [
    ["purple_book", "#b29cdb"],
    ["blue_book", "#94b9db"],
    ["green_book", "#a4c696"],
    ["pink_book", "#d3a3ba"],
  ];
  return styles[(Number(id || 1) - 1) % styles.length];
}

export function subjectBody(name, date, description = "", colour = "") {
  const subject_name = name.trim();
  if (!subject_name || subject_name.length > 150) {
    throw new Error("Enter a subject name of 1–150 characters.");
  }
  if (!date || date < dateInput()) {
    throw new Error("Select today or a future examination date.");
  }
  return { subject_name, exam_date: date, description: description.trim(), subject_colour: colour || null };
}
