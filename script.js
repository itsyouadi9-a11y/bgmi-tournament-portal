
console.log("BGMI Showdown website loaded!");

console.log("Welcome to the tournament portal.");

function showMode(mode) {
    const info = document.getElementById("mode-info");

    if (mode === "squad") {
        info.innerHTML =
            "<h3>SQUAD MODE</h3>" +
            "<p>Four players in each team.</p>";
    }

    if (mode === "duo") {
        info.innerHTML =
            "<h3>DUO MODE</h3>" +
            "<p>Two players in each team.</p>";
    }
}

function saveAnnouncement() {
    const announcement =
        document.getElementById("announcement").value.trim();

    if (!announcement) {
        alert("Please enter an announcement.");
        return;
    }

    localStorage.setItem(
        "bgmiAnnouncement",
        announcement
    );

    displayAnnouncement();

    document.getElementById("admin-message")
        .textContent = "Announcement saved on this device!";
}

function displayAnnouncement() {
    const saved = localStorage.getItem("bgmiAnnouncement");

    document.getElementById("announcement-preview")
        .textContent = saved || "No new announcements.";
}

displayAnnouncement();
