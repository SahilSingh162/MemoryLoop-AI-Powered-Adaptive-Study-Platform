const popupButtons = document.querySelectorAll("[data-popup]");

popupButtons.forEach((button) => {
  button.addEventListener("click", function () {
    const popup = document.getElementById(button.dataset.popup);

    if (!popup) {
      return;
    }

    if (popup.id === "MemoryLoop_editsubject_popup") {
      document.getElementById("MemoryLoop_editsubject_input1").value =
        button.dataset.name;

      document.getElementById("MemoryLoop_editsubject_input2").value =
        button.dataset.date;

      document.getElementById("MemoryLoop_editsubject_textarea1").value =
        button.dataset.description || "";

      document
        .querySelectorAll("#MemoryLoop_editsubject_colours input")
        .forEach((colour) => {
          colour.checked = colour.value === button.dataset.colour;
        });

      document.getElementById(
        "MemoryLoop_editsubject_book",
      ).style.backgroundColor = button.dataset.colour;

      updateBook();
    }

    if (popup.id === "MemoryLoop_completesession_popup") {
      document.getElementById("MemoryLoop_completesession_form").reset();

      document.getElementById("MemoryLoop_completesession_topic").textContent =
        button.dataset.topic;

      document.getElementById(
        "MemoryLoop_completesession_subject",
      ).textContent = button.dataset.subject + " · " + button.dataset.type;

      document.getElementById(
        "MemoryLoop_completesession_duration",
      ).textContent =
        "Planned Duration: " + button.dataset.duration + " Minutes";
    }

    if (popup.id === "MemoryLoop_delete_popup") {
      document.getElementById("MemoryLoop_delete_name").textContent =
        button.dataset.name;

      document.getElementById("MemoryLoop_delete_heading1").textContent =
        "Delete " + button.dataset.type + "?";

      document.getElementById("MemoryLoop_delete_btn3").textContent =
        "Delete " + button.dataset.type;
    }

    popup.showModal();
  });
});

const closeButtons = document.querySelectorAll(`
    #MemoryLoop_editsubject_btn1,
    #MemoryLoop_editsubject_btn2,
    #MemoryLoop_studysettings_btn1,
    #MemoryLoop_studysettings_btn2,
    #MemoryLoop_completesession_btn1,
    #MemoryLoop_completesession_btn2,
    #MemoryLoop_delete_btn1,
    #MemoryLoop_delete_btn2
`);

closeButtons.forEach((button) => {
  button.addEventListener("click", function () {
    button.closest("dialog").close();
  });
});

const subjectName = document.getElementById("MemoryLoop_editsubject_input1");

function updateBook() {
  const name = subjectName.value.trim();

  document.getElementById("MemoryLoop_editsubject_bookname").textContent =
    name || "Subject Name";

  const initials = name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .join("")
    .substring(0, 2)
    .toUpperCase();

  document.getElementById("MemoryLoop_editsubject_initial").textContent =
    initials || "?";
}

if (subjectName) {
  subjectName.addEventListener("input", updateBook);
}

const colours = document.querySelectorAll(
  "#MemoryLoop_editsubject_colours input",
);

colours.forEach((colour) => {
  colour.addEventListener("change", function () {
    document.getElementById(
      "MemoryLoop_editsubject_book",
    ).style.backgroundColor = colour.value;
  });
});

const popupForms = document.querySelectorAll("dialog form");

popupForms.forEach((form) => {
  form.addEventListener("submit", function (event) {
    event.preventDefault();
  });
});
