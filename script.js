console.log("BGMI Showdown 2027 portal loaded.");

const TOURNAMENT = {
    startsAt: "2027-01-10T14:00:00+05:30",
    endsAt: "2027-01-10T18:00:00+05:30"
};

function showMode(mode) {
    const info = document.getElementById("mode-info");
    const details = {
        squad: ["SQUAD MODE", "Four players per team. Final match format, eligibility details, and scoring rules will be announced before the tournament."],
        duo: ["DUO MODE", "Two players per team. Final match format, eligibility details, and scoring rules will be announced before the tournament."]
    };

    if (!info || !details[mode]) return;

    const heading = document.createElement("h3");
    heading.textContent = details[mode][0];
    const description = document.createElement("p");
    description.textContent = details[mode][1];
    info.replaceChildren(heading, description);
}

function updateCountdown() {
    const countdown = document.getElementById("countdown");
    if (!countdown) return;

    const now = Date.now();
    const start = new Date(TOURNAMENT.startsAt).getTime();
    const end = new Date(TOURNAMENT.endsAt).getTime();
    const fields = ["days", "hours", "minutes", "seconds"];

    if (now >= end) {
        countdown.textContent = "TOURNAMENT COMPLETED";
        return;
    }
    if (now >= start) {
        countdown.textContent = "TOURNAMENT LIVE";
        return;
    }

    const remaining = Math.floor((start - now) / 1000);
    const values = [
        Math.floor(remaining / 86400),
        Math.floor((remaining % 86400) / 3600),
        Math.floor((remaining % 3600) / 60),
        remaining % 60
    ];

    fields.forEach((field, index) => {
        const element = document.getElementById(`countdown-${field}`);
        if (element) element.textContent = String(values[index]).padStart(2, "0");
    });
}

function saveAnnouncement() {
    const input = document.getElementById("announcement");
    const message = document.getElementById("admin-message");
    if (!input || !message) return;

    const announcement = input.value.trim();
    if (!announcement) {
        message.textContent = "Enter a message to save a local preview.";
        return;
    }

    localStorage.setItem("bgmiAnnouncement", announcement);
    displayAnnouncement();
    message.textContent = "Local preview saved on this device only; it is not published.";
}

function displayAnnouncement() {
    const preview = document.getElementById("announcement-preview");
    if (!preview) return;

    const saved = localStorage.getItem("bgmiAnnouncement");
    preview.textContent = saved || "No local preview announcement.";
}

updateCountdown();
window.setInterval(updateCountdown, 1000);
displayAnnouncement();
