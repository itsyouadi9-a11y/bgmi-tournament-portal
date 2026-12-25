const config = window.SUPABASE_CONFIG;
const authForm = document.getElementById("admin-login-form");
const authStatus = document.getElementById("admin-auth-status");
const tools = document.getElementById("admin-tools");
const actionStatus = document.getElementById("admin-action-status");
const loginCard = authForm.closest(".admin-card");
const configured = config && config.url && config.anonKey &&
    !config.url.includes("YOUR_PROJECT") && !config.anonKey.includes("YOUR_");
const client = configured && window.supabase && typeof window.supabase.createClient === "function"
    ? window.supabase.createClient(config.url, config.anonKey)
    : null;

let adminData = {
    teams: [],
    matches: [],
    results: [],
    announcements: [],
    schedule: []
};

function setAuthStatus(message) {
    authStatus.textContent = message;
}

function setActionStatus(message) {
    actionStatus.textContent = message;
}

function setAdminVisible(isAdmin) {
    tools.hidden = !isAdmin;
    loginCard.hidden = isAdmin;
}

function showError(error) {
    console.error("Admin operation failed:", error);
    setActionStatus(error.message || "The operation failed. Check your connection and permissions.");
}

function setOptions(select, rows, labelFor, emptyLabel) {
    const previous = select.value;
    select.replaceChildren(new Option(emptyLabel, ""));
    rows.forEach((row) => select.add(new Option(labelFor(row), row.id)));
    if (rows.some((row) => row.id === previous)) select.value = previous;
}

function localDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

function isoFromLocal(value) {
    return new Date(value).toISOString();
}

function confirmWrite(message) {
    return window.confirm(`${message}\n\nOnly administrators can save changes. Continue?`);
}

function requireClient() {
    if (!client) throw new Error("Supabase is not configured. Add your project URL and public anon/publishable key to supabase-config.js first.");
}

async function checkAdmin() {
    if (!client) return;
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) {
        setAdminVisible(false);
        setAuthStatus("Sign in with an administrator account created in Supabase.");
        return;
    }

    const { data: isAdmin, error } = await client.rpc("is_tournament_admin");
    if (error) throw error;
    if (isAdmin !== true) {
        await client.auth.signOut();
        setAdminVisible(false);
        setAuthStatus("This account is not on the tournament administrator allowlist.");
        return;
    }

    setAdminVisible(true);
    setAuthStatus("Signed in as an authorized tournament administrator.");
    await loadAdminData();
}

async function loadAdminData() {
    requireClient();
    setActionStatus("Loading tournament data…");
    const responses = await Promise.all([
        client.from("teams").select("id, team_name, team_code, mode").order("team_name"),
        client.from("matches").select("id, match_number, mode"),
        client.from("match_results").select("id, match_id, team_id, placement, kills, is_verified"),
        client.from("announcements").select("id, title, category, body, is_published, updated_at").order("created_at", { ascending: false }),
        client.from("schedule_items").select("id, title, details, starts_at, sort_order, is_published").order("sort_order").order("starts_at")
    ]);
    const failed = responses.find((response) => response.error);
    if (failed) throw failed.error;

    [adminData.teams, adminData.matches, adminData.results, adminData.announcements, adminData.schedule] = responses.map((response) => response.data || []);
    setOptions(document.getElementById("team-picker"), adminData.teams, (row) => `${row.team_name} (${row.team_code})`, "New team");
    setOptions(document.getElementById("result-team"), adminData.teams, (row) => `${row.team_name} (${row.team_code})`, "Choose a team");
    setOptions(document.getElementById("result-picker"), adminData.results, (row) => {
        const team = adminData.teams.find((item) => item.id === row.team_id);
        const match = adminData.matches.find((item) => item.id === row.match_id);
        return `Match ${match ? match.match_number : "?"} · ${team ? team.team_name : "Unknown team"} · ${row.is_verified ? "Verified" : "Pending"}`;
    }, "New result");
    setOptions(document.getElementById("announcement-picker"), adminData.announcements, (row) => `${row.title}${row.is_published ? " · Published" : " · Draft"}`, "New announcement");
    setOptions(document.getElementById("schedule-picker"), adminData.schedule, (row) => `${row.title}${row.is_published ? " · Published" : " · Draft"}`, "New schedule item");

    const [{ data: scoring, error: scoringError }, { data: settings, error: settingsError }] = await Promise.all([
        client.from("scoring_settings").select("kill_points, placement_points").eq("id", 1).maybeSingle(),
        client.from("tournament_settings").select("starts_at, ends_at").eq("id", 1).maybeSingle()
    ]);
    if (scoringError) throw scoringError;
    if (settingsError) throw settingsError;
    if (scoring) {
        document.getElementById("kill-points").value = scoring.kill_points;
        document.getElementById("placement-points").value = JSON.stringify(scoring.placement_points, null, 2);
    }
    if (settings) {
        document.getElementById("tournament-starts-at").value = localDateTime(settings.starts_at);
        document.getElementById("tournament-ends-at").value = localDateTime(settings.ends_at);
    }
    setActionStatus("Data loaded. Saves and deletes ask for confirmation.");
}

function resetTeamForm() {
    document.getElementById("team-form").reset();
    document.getElementById("team-mode").value = "squad";
    document.getElementById("team-delete").hidden = true;
}

function resetResultForm() {
    document.getElementById("result-form").reset();
    document.getElementById("result-kills").value = "0";
    document.getElementById("result-verified").checked = false;
    document.getElementById("result-delete").hidden = true;
}

function resetAnnouncementForm() {
    document.getElementById("announcement-form").reset();
    document.getElementById("announcement-delete").hidden = true;
}

function resetScheduleForm() {
    document.getElementById("schedule-form").reset();
    document.getElementById("schedule-order").value = "0";
    document.getElementById("schedule-delete").hidden = true;
}

if (!configured) {
    setAuthStatus("Supabase is not configured yet. Add the public project URL and anon/publishable key to supabase-config.js.");
} else if (!client) {
    setAuthStatus("The Supabase client could not load. Check your internet connection and reload this page.");
} else {
    checkAdmin().catch((error) => {
        showError(error);
        setAuthStatus("Could not verify the administrator session. Check that the SQL schema has been applied.");
    });

    client.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            setAdminVisible(false);
            setAuthStatus("Signed out.");
        }
    });
}

authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return;
    setAuthStatus("Signing in and checking administrator access…");
    const { error } = await client.auth.signInWithPassword({
        email: document.getElementById("admin-email").value.trim(),
        password: document.getElementById("admin-password").value
    });
    if (error) {
        setAuthStatus(`Sign-in failed: ${error.message}`);
        return;
    }
    try {
        await checkAdmin();
    } catch (checkError) {
        showError(checkError);
        setAuthStatus("Could not verify administrator access. Check the Supabase schema and allowlist entry.");
    }
});

document.getElementById("admin-sign-out").addEventListener("click", async () => {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) showError(error);
    else setActionStatus("Signed out.");
});

document.getElementById("team-picker").addEventListener("change", (event) => {
    const team = adminData.teams.find((row) => row.id === event.target.value);
    if (!team) {
        resetTeamForm();
        return;
    }
    document.getElementById("team-name").value = team.team_name;
    document.getElementById("team-code").value = team.team_code;
    document.getElementById("team-mode").value = team.mode;
    document.getElementById("team-delete").hidden = false;
});

document.getElementById("team-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("team-picker").value;
    const team = {
        team_name: document.getElementById("team-name").value.trim(),
        team_code: document.getElementById("team-code").value.trim(),
        mode: document.getElementById("team-mode").value
    };
    if (!confirmWrite(`${id ? "Update" : "Create"} this team?`)) return;
    try {
        const query = id
            ? client.from("teams").update(team).eq("id", id)
            : client.from("teams").insert(team);
        const { error } = await query;
        if (error) throw error;
        resetTeamForm();
        document.getElementById("team-picker").value = "";
        await loadAdminData();
        setActionStatus("Team saved.");
    } catch (error) { showError(error); }
});

document.getElementById("team-delete").addEventListener("click", async () => {
    const id = document.getElementById("team-picker").value;
    if (!id || !confirmWrite("Delete this team and its stored match results? This cannot be undone.")) return;
    try {
        const { error } = await client.from("teams").delete().eq("id", id);
        if (error) throw error;
        resetTeamForm();
        await loadAdminData();
        setActionStatus("Team and its results deleted.");
    } catch (error) { showError(error); }
});

document.getElementById("result-picker").addEventListener("change", (event) => {
    const result = adminData.results.find((row) => row.id === event.target.value);
    if (!result) {
        resetResultForm();
        return;
    }
    const match = adminData.matches.find((row) => row.id === result.match_id);
    document.getElementById("result-team").value = result.team_id;
    document.getElementById("result-match-number").value = match ? match.match_number : "";
    document.getElementById("result-mode").value = match ? match.mode : "squad";
    document.getElementById("result-placement").value = result.placement;
    document.getElementById("result-kills").value = result.kills;
    document.getElementById("result-verified").checked = result.is_verified;
    document.getElementById("result-delete").hidden = false;
});

document.getElementById("result-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const existingId = document.getElementById("result-picker").value;
    const teamId = document.getElementById("result-team").value;
    const mode = document.getElementById("result-mode").value;
    const matchNumber = Number(document.getElementById("result-match-number").value);
    const result = {
        team_id: teamId,
        placement: Number(document.getElementById("result-placement").value),
        kills: Number(document.getElementById("result-kills").value),
        is_verified: document.getElementById("result-verified").checked
    };
    if (!teamId || !confirmWrite(`${existingId ? "Update" : "Add"} this result${result.is_verified ? " and publish it as verified" : " as unverified"}?`)) return;
    try {
        const { data: match, error: matchError } = await client
            .from("matches")
            .upsert({ match_number: matchNumber, mode }, { onConflict: "match_number,mode" })
            .select("id")
            .single();
        if (matchError) throw matchError;
        const resultPayload = { ...result, match_id: match.id };
        const query = existingId
            ? client.from("match_results").update(resultPayload).eq("id", existingId)
            : client.from("match_results").insert(resultPayload);
        const { error } = await query;
        if (error) throw error;
        resetResultForm();
        document.getElementById("result-picker").value = "";
        await loadAdminData();
        setActionStatus("Match result saved.");
    } catch (error) { showError(error); }
});

document.getElementById("result-delete").addEventListener("click", async () => {
    const id = document.getElementById("result-picker").value;
    if (!id || !confirmWrite("Delete this match result? This cannot be undone.")) return;
    try {
        const { error } = await client.from("match_results").delete().eq("id", id);
        if (error) throw error;
        resetResultForm();
        await loadAdminData();
        setActionStatus("Match result deleted.");
    } catch (error) { showError(error); }
});

document.getElementById("scoring-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    let placementPoints;
    try {
        placementPoints = JSON.parse(document.getElementById("placement-points").value);
    } catch (_error) {
        setActionStatus("Placement points must be valid JSON, such as {\"1\": 15, \"2\": 12}.");
        return;
    }
    if (!placementPoints || Array.isArray(placementPoints) || typeof placementPoints !== "object" ||
        Object.entries(placementPoints).some(([place, points]) => !/^\d+$/.test(place) || Number(place) < 1 || !Number.isInteger(points) || points < 0)) {
        setActionStatus("Use positive finishing-place keys and non-negative whole-number point values.");
        return;
    }
    if (!confirmWrite("Update the scoring rules used to calculate leaderboard totals?")) return;
    try {
        const { error } = await client.from("scoring_settings").update({
            kill_points: Number(document.getElementById("kill-points").value),
            placement_points: placementPoints,
            updated_at: new Date().toISOString()
        }).eq("id", 1);
        if (error) throw error;
        setActionStatus("Scoring configuration saved. Leaderboard totals recalculate automatically.");
    } catch (error) { showError(error); }
});

document.getElementById("announcement-picker").addEventListener("change", (event) => {
    const item = adminData.announcements.find((row) => row.id === event.target.value);
    if (!item) {
        resetAnnouncementForm();
        return;
    }
    document.getElementById("announcement-title").value = item.title;
    document.getElementById("announcement-category").value = item.category;
    document.getElementById("announcement-body").value = item.body;
    document.getElementById("announcement-published").checked = item.is_published;
    document.getElementById("announcement-delete").hidden = false;
});

document.getElementById("announcement-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("announcement-picker").value;
    const row = {
        title: document.getElementById("announcement-title").value.trim(),
        category: document.getElementById("announcement-category").value,
        body: document.getElementById("announcement-body").value.trim(),
        is_published: document.getElementById("announcement-published").checked,
        updated_at: new Date().toISOString()
    };
    if (!confirmWrite(`${id ? "Update" : "Create"} this announcement${row.is_published ? " and publish it" : " as a draft"}?`)) return;
    try {
        const query = id
            ? client.from("announcements").update(row).eq("id", id)
            : client.from("announcements").insert(row);
        const { error } = await query;
        if (error) throw error;
        resetAnnouncementForm();
        await loadAdminData();
        setActionStatus("Announcement saved.");
    } catch (error) { showError(error); }
});

document.getElementById("announcement-delete").addEventListener("click", async () => {
    const id = document.getElementById("announcement-picker").value;
    if (!id || !confirmWrite("Delete this announcement? This cannot be undone.")) return;
    try {
        const { error } = await client.from("announcements").delete().eq("id", id);
        if (error) throw error;
        resetAnnouncementForm();
        await loadAdminData();
        setActionStatus("Announcement deleted.");
    } catch (error) { showError(error); }
});

document.getElementById("schedule-picker").addEventListener("change", (event) => {
    const item = adminData.schedule.find((row) => row.id === event.target.value);
    if (!item) {
        resetScheduleForm();
        return;
    }
    document.getElementById("schedule-title").value = item.title;
    document.getElementById("schedule-starts-at").value = localDateTime(item.starts_at);
    document.getElementById("schedule-order").value = item.sort_order;
    document.getElementById("schedule-details").value = item.details;
    document.getElementById("schedule-published").checked = item.is_published;
    document.getElementById("schedule-delete").hidden = false;
});

document.getElementById("schedule-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("schedule-picker").value;
    const row = {
        title: document.getElementById("schedule-title").value.trim(),
        starts_at: isoFromLocal(document.getElementById("schedule-starts-at").value),
        sort_order: Number(document.getElementById("schedule-order").value),
        details: document.getElementById("schedule-details").value.trim(),
        is_published: document.getElementById("schedule-published").checked,
        updated_at: new Date().toISOString()
    };
    if (!confirmWrite(`${id ? "Update" : "Create"} this schedule item${row.is_published ? " and publish it" : " as a draft"}?`)) return;
    try {
        const query = id
            ? client.from("schedule_items").update(row).eq("id", id)
            : client.from("schedule_items").insert(row);
        const { error } = await query;
        if (error) throw error;
        resetScheduleForm();
        await loadAdminData();
        setActionStatus("Schedule item saved.");
    } catch (error) { showError(error); }
});

document.getElementById("schedule-delete").addEventListener("click", async () => {
    const id = document.getElementById("schedule-picker").value;
    if (!id || !confirmWrite("Delete this schedule item? This cannot be undone.")) return;
    try {
        const { error } = await client.from("schedule_items").delete().eq("id", id);
        if (error) throw error;
        resetScheduleForm();
        await loadAdminData();
        setActionStatus("Schedule item deleted.");
    } catch (error) { showError(error); }
});

document.getElementById("tournament-settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const startsAt = isoFromLocal(document.getElementById("tournament-starts-at").value);
    const endsAt = isoFromLocal(document.getElementById("tournament-ends-at").value);
    if (new Date(endsAt) <= new Date(startsAt)) {
        setActionStatus("The event end time must be after its start time.");
        return;
    }
    if (!confirmWrite("Update the tournament start and end times used by the countdown?")) return;
    try {
        const { error } = await client.from("tournament_settings").update({
            starts_at: startsAt,
            ends_at: endsAt,
            updated_at: new Date().toISOString()
        }).eq("id", 1);
        if (error) throw error;
        setActionStatus("Tournament times saved.");
    } catch (error) { showError(error); }
});
