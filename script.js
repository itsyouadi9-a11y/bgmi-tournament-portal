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

function setLeaderboardMessage(message, state) {
    const status = document.getElementById("leaderboard-status");
    const retry = document.getElementById("leaderboard-retry");
    if (status) {
        status.textContent = message;
        status.dataset.state = state;
    }
    if (retry) retry.hidden = state !== "error";
}

function renderLeaderboard(rows) {
    const body = document.getElementById("leaderboard-body");
    if (!body) return;

    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.textContent = "No verified match results have been published yet.";
        row.append(cell);
        body.replaceChildren(row);
        setLeaderboardMessage("No verified results yet.", "empty");
        return;
    }

    const tableRows = rows.map((team, index) => {
        const row = document.createElement("tr");
        [
            String(index + 1).padStart(2, "0"),
            team.team_name,
            team.matches_played,
            team.placement_points,
            team.kill_points,
            team.total_points
        ].forEach((value) => {
            const cell = document.createElement("td");
            cell.textContent = String(value);
            row.append(cell);
        });
        return row;
    });

    body.replaceChildren(...tableRows);
    setLeaderboardMessage("Showing verified results from Supabase.", "loaded");
}

async function loadLeaderboard() {
    const body = document.getElementById("leaderboard-body");
    if (!body) return;
    body.replaceChildren();
    setLeaderboardMessage("Loading live standings…", "loading");

    const config = window.SUPABASE_CONFIG;
    if (!config || !config.url || !config.anonKey || config.url.includes("YOUR_PROJECT") || config.anonKey.includes("YOUR_")) {
        setLeaderboardMessage("Supabase is not configured yet. Follow the setup steps to connect your project; no sample scores are shown.", "unconfigured");
        return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
        setLeaderboardMessage("The Supabase client could not load. Check your internet connection and retry.", "error");
        return;
    }

    try {
        const client = window.supabase.createClient(config.url, config.anonKey);
        const { data, error } = await client
            .from("leaderboard")
            .select("team_name, matches_played, placement_points, kill_points, total_points")
            .order("total_points", { ascending: false })
            .order("team_name", { ascending: true });

        if (error) throw error;
        renderLeaderboard(data || []);
    } catch (error) {
        console.error("Leaderboard request failed:", error);
        setLeaderboardMessage("Unable to load online standings. Check your Supabase setup or connection, then retry.", "error");
    }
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
loadLeaderboard();
