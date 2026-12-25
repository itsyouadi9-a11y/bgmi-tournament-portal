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

function configuredSupabaseClient() {
    const config = window.SUPABASE_CONFIG;
    if (!config || !config.url || !config.anonKey || config.url.includes("YOUR_PROJECT") || config.anonKey.includes("YOUR_")) return null;
    if (!window.supabase || typeof window.supabase.createClient !== "function") return null;
    if (!window.tournamentSupabaseClient) {
        window.tournamentSupabaseClient = window.supabase.createClient(config.url, config.anonKey);
    }
    return window.tournamentSupabaseClient;
}

function setStatus(statusId, retryId, message, state) {
    const status = document.getElementById(statusId);
    const retry = document.getElementById(retryId);
    if (status) {
        status.textContent = message;
        status.dataset.state = state;
    }
    if (retry) retry.hidden = state !== "error";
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

function setTournamentTimes(settings) {
    TOURNAMENT.startsAt = settings.starts_at;
    TOURNAMENT.endsAt = settings.ends_at;
    updateCountdown();

    const start = new Date(settings.starts_at);
    const end = new Date(settings.ends_at);
    const dateOptions = { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" };
    const timeOptions = { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" };
    const date = new Intl.DateTimeFormat("en-IN", dateOptions).format(start);
    const timeRange = `${new Intl.DateTimeFormat("en-IN", timeOptions).format(start)} – ${new Intl.DateTimeFormat("en-IN", timeOptions).format(end)} IST`;
    const dateLabel = document.getElementById("event-date-label");
    const stripDate = document.getElementById("tournament-date");
    const stripTime = document.getElementById("tournament-hours");
    if (dateLabel) dateLabel.textContent = `${date} · ${timeRange}`;
    if (stripDate) stripDate.textContent = date.toUpperCase();
    if (stripTime) stripTime.textContent = timeRange;
}

async function loadTournamentTimes() {
    const status = document.getElementById("event-config-status");
    const client = configuredSupabaseClient();
    if (!client) {
        if (status) status.textContent = "Showing the default event time; connect Supabase to manage it online.";
        return;
    }
    try {
        const { data, error } = await client.from("tournament_settings").select("starts_at, ends_at").eq("id", 1).maybeSingle();
        if (error) throw error;
        if (data) {
            setTournamentTimes(data);
            if (status) status.textContent = "Event time set by tournament administrators.";
        }
    } catch (error) {
        console.error("Could not load tournament times:", error);
        if (status) status.textContent = "Showing the default event time; online settings could not be loaded.";
    }
}

function renderLeaderboard(rows, histories) {
    const body = document.getElementById("leaderboard-body");
    if (!body) return;
    if (!rows.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 8;
        cell.textContent = "No verified match results have been published yet.";
        row.append(cell);
        body.replaceChildren(row);
        setStatus("leaderboard-status", "leaderboard-retry", "No verified results yet.", "empty");
        return;
    }

    const tableRows = rows.map((team, index) => {
        const row = document.createElement("tr");
        [
            String(index + 1).padStart(2, "0"),
            team.team_code,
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

        const historyCell = document.createElement("td");
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "View";
        details.append(summary);
        const historyList = document.createElement("ul");
        const teamHistory = histories.get(team.team_id) || [];
        teamHistory.forEach((match) => {
            const item = document.createElement("li");
            const matchData = Array.isArray(match.matches) ? match.matches[0] : match.matches;
            item.textContent = `Match ${matchData ? matchData.match_number : "?"} (${matchData ? matchData.mode : ""}) · place ${match.placement} · ${match.kills} kills`;
            historyList.append(item);
        });
        details.append(historyList);
        historyCell.append(details);
        row.append(historyCell);
        return row;
    });

    body.replaceChildren(...tableRows);
    setStatus("leaderboard-status", "leaderboard-retry", "Showing verified results from Supabase.", "loaded");
}

async function loadLeaderboard() {
    const body = document.getElementById("leaderboard-body");
    if (!body) return;
    body.replaceChildren();
    setStatus("leaderboard-status", "leaderboard-retry", "Loading live standings…", "loading");

    const client = configuredSupabaseClient();
    if (!client) {
        const config = window.SUPABASE_CONFIG;
        const sdkLoaded = window.supabase && typeof window.supabase.createClient === "function";
        setStatus("leaderboard-status", "leaderboard-retry", config && config.url && config.anonKey && sdkLoaded
            ? "Supabase is not configured yet. Add your project values; no sample scores are shown."
            : "Supabase is not configured or its client could not load. No sample scores are shown.", "unconfigured");
        return;
    }

    try {
        const [{ data: rows, error: leaderboardError }, { data: results, error: historyError }] = await Promise.all([
            client.from("leaderboard")
                .select("team_id, team_code, team_name, matches_played, placement_points, kill_points, total_points")
                .order("total_points", { ascending: false })
                .order("team_name", { ascending: true }),
            client.from("match_results")
                .select("team_id, placement, kills, matches(match_number, mode)")
                .eq("is_verified", true)
        ]);
        if (leaderboardError) throw leaderboardError;
        if (historyError) throw historyError;
        const histories = new Map();
        (results || []).forEach((result) => {
            if (!histories.has(result.team_id)) histories.set(result.team_id, []);
            histories.get(result.team_id).push(result);
        });
        renderLeaderboard(rows || [], histories);
    } catch (error) {
        console.error("Leaderboard request failed:", error);
        setStatus("leaderboard-status", "leaderboard-retry", "Unable to load online standings. Check Supabase setup or connection, then retry.", "error");
    }
}

function renderSchedule(items) {
    const list = document.getElementById("schedule-list");
    if (!list) return;
    if (!items.length) {
        setStatus("schedule-status", "schedule-retry", "No published schedule items yet.", "empty");
        return;
    }

    const formatter = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
    const nodes = items.map((item, index) => {
        const article = document.createElement("article");
        article.className = "schedule-item";
        const time = document.createElement("time");
        time.dateTime = item.starts_at;
        time.textContent = formatter.format(new Date(item.starts_at));
        const copy = document.createElement("div");
        const title = document.createElement("h3");
        title.textContent = item.title;
        const description = document.createElement("p");
        description.textContent = item.details || "Tournament schedule update.";
        copy.append(title, description);
        const step = document.createElement("span");
        step.className = "schedule-step";
        step.textContent = String(index + 1).padStart(2, "0");
        article.append(time, copy, step);
        return article;
    });
    list.replaceChildren(...nodes);
    setStatus("schedule-status", "schedule-retry", "Showing the schedule published by tournament administrators.", "loaded");
}

async function loadSchedule() {
    const list = document.getElementById("schedule-list");
    if (!list) return;
    list.replaceChildren();
    setStatus("schedule-status", "schedule-retry", "Loading schedule…", "loading");
    const client = configuredSupabaseClient();
    if (!client) {
        setStatus("schedule-status", "schedule-retry", "Supabase is not configured; published schedule items will appear here after setup.", "unconfigured");
        return;
    }
    try {
        const { data, error } = await client.from("schedule_items")
            .select("title, details, starts_at, sort_order")
            .eq("is_published", true)
            .order("sort_order")
            .order("starts_at");
        if (error) throw error;
        renderSchedule(data || []);
    } catch (error) {
        console.error("Schedule request failed:", error);
        setStatus("schedule-status", "schedule-retry", "Unable to load the schedule. Check Supabase setup or connection, then retry.", "error");
    }
}

function renderAnnouncements(items) {
    const list = document.getElementById("announcements-list");
    if (!list) return;
    if (!items.length) {
        setStatus("announcements-status", "announcements-retry", "No announcements have been published yet.", "empty");
        return;
    }

    const nodes = items.map((item) => {
        const article = document.createElement("article");
        article.className = "update-card";
        const icon = document.createElement("span");
        icon.className = "update-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = "!";
        const content = document.createElement("div");
        const title = document.createElement("h3");
        title.textContent = item.title;
        const body = document.createElement("p");
        body.textContent = item.body;
        const category = document.createElement("small");
        category.textContent = `${item.category} · ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(item.updated_at))}`;
        content.append(title, body, category);
        article.append(icon, content);
        return article;
    });
    list.replaceChildren(...nodes);
    setStatus("announcements-status", "announcements-retry", "Showing announcements published by tournament administrators.", "loaded");
}

async function loadAnnouncements() {
    const list = document.getElementById("announcements-list");
    if (!list) return;
    list.replaceChildren();
    setStatus("announcements-status", "announcements-retry", "Loading announcements…", "loading");
    const client = configuredSupabaseClient();
    if (!client) {
        setStatus("announcements-status", "announcements-retry", "Supabase is not configured; published announcements will appear here after setup.", "unconfigured");
        return;
    }
    try {
        const { data, error } = await client.from("announcements")
            .select("title, category, body, updated_at")
            .eq("is_published", true)
            .order("updated_at", { ascending: false });
        if (error) throw error;
        renderAnnouncements(data || []);
    } catch (error) {
        console.error("Announcements request failed:", error);
        setStatus("announcements-status", "announcements-retry", "Unable to load announcements. Check Supabase setup or connection, then retry.", "error");
    }
}

updateCountdown();
window.setInterval(updateCountdown, 1000);
loadTournamentTimes();
loadLeaderboard();
loadSchedule();
loadAnnouncements();
