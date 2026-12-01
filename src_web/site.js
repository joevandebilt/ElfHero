const SEMITONES = [
    "C", "C#", "Db", "D", "D#", "Eb", "E", "F",
    "F#", "Gb", "G", "Ab", "A", "A#", "Bb", "B"
];
const SEMITONE_INDEX = new Map([
    ["C", 0], ["C#", 1], ["Db", 1], ["D", 2], ["D#", 3], ["Eb", 3],
    ["E", 4], ["F", 5], ["F#", 6], ["Gb", 6], ["G", 7], ["Ab", 8],
    ["A", 9], ["A#", 10], ["Bb", 10], ["B", 11]
]);
const API = "/api/levels";
const dashboard = document.querySelector("#dashboard");
const editor = document.querySelector("#editor");
const levelList = document.querySelector("#level-list");
const levelForm = document.querySelector("#level-form");
const notesBody = document.querySelector("#notes-body");
const message = document.querySelector("#message");
const createForm = document.querySelector("#create-form");
const playButton = document.querySelector("#play-notes");
const stopButton = document.querySelector("#stop-notes");

let currentFilename = null;
let currentLevel = null;
let audioContext = null;
let playbackNodes = [];
let playbackTimer = null;

function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
    message.hidden = !text;
}

async function request(url, options = {}) {
    const response = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...options
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(result.error || `Request failed (${response.status})`);
    }
    return result;
}

function showDashboard() {
    editor.hidden = true;
    dashboard.hidden = false;
    currentFilename = null;
    currentLevel = null;
    showMessage("");
}

function showEditor() {
    dashboard.hidden = true;
    editor.hidden = false;
    showMessage("");
}

function stopPlayback() {
    window.clearTimeout(playbackTimer);
    playbackTimer = null;
    playbackNodes.forEach((node) => node.stop());
    playbackNodes = [];
    playButton.hidden = false;
    stopButton.hidden = true;
}

function isValidNote(note) {
    const hold = note.hold ?? 1;
    const octave = note.octave ?? 4;
    return SEMITONE_INDEX.has(note.semitone)
        && Number.isFinite(hold) && hold > 0
        && Number.isInteger(octave) && octave >= 0 && octave <= 8
        && (note.includeNext === undefined || typeof note.includeNext === "boolean")
        && (note.includenext === undefined || typeof note.includenext === "boolean");
}

function noteIncludesNext(note) {
    return note.includeNext ?? note.includenext ?? false;
}

function getNoteGroups(notes) {
    const groups = [];
    for (let index = 0; index < notes.length;) {
        const group = [notes[index]];
        while (index < notes.length - 1 && noteIncludesNext(notes[index])) {
            index += 1;
            group.push(notes[index]);
        }
        groups.push(group);
        index += 1;
    }
    return groups;
}

function renderNotes() {
    notesBody.replaceChildren();
    currentLevel.notes.forEach((note, index) => {
        const row = document.createElement("tr");
        const semitoneCell = document.createElement("td");
        const holdCell = document.createElement("td");
        const octaveCell = document.createElement("td");
        const includeNextCell = document.createElement("td");
        const actionCell = document.createElement("td");
        const semitone = document.createElement("select");
        semitone.setAttribute("aria-label", `Note ${index + 1} semitone`);
        SEMITONES.forEach((name) => {
            const option = document.createElement("option");
            option.value = name;
            option.textContent = name;
            semitone.append(option);
        });
        if (!SEMITONES.includes(note.semitone)) {
            const option = document.createElement("option");
            option.value = note.semitone;
            option.textContent = note.semitone;
            semitone.append(option);
        }
        semitone.value = note.semitone;
        semitone.addEventListener("change", () => {
            note.semitone = semitone.value;
        });
        semitoneCell.append(semitone);

        const octave = document.createElement("input");
        octave.type = "number";
        octave.min = "0";
        octave.max = "8";
        octave.required = true;
        octave.value = note.octave ?? 4;
        octave.setAttribute("aria-label", `Note ${index + 1} octave`);
        octave.addEventListener("change", () => {
            note.octave = Number(octave.value);
        });
        octaveCell.append(octave);

        const includeNext = document.createElement("input");
        includeNext.type = "checkbox";
        includeNext.checked = Boolean(note.includeNext ?? note.includenext ?? false);
        includeNext.disabled = index === currentLevel.notes.length - 1;
        includeNext.setAttribute("aria-label", `Play note ${index + 1} together with the next note`);
        includeNext.addEventListener("change", () => {
            note.includeNext = includeNext.checked;
        });
        includeNextCell.append(includeNext);

        const hold = document.createElement("input");
        hold.type = "number";
        hold.min = "0.5";
        hold.step = "0.5";
        hold.required = true;
        hold.value = note.hold ?? 1;
        hold.setAttribute("aria-label", `Note ${index + 1} duration in beats`);
        hold.addEventListener("change", () => {
            note.hold = Number(hold.value);
        });
        holdCell.append(hold);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "secondary";
        remove.textContent = "Delete";
        remove.setAttribute("aria-label", `Delete note ${index + 1}`);
        remove.addEventListener("click", () => {
            currentLevel.notes.splice(index, 1);
            renderNotes();
        });
        actionCell.append(remove);
        row.append(semitoneCell, holdCell, octaveCell, includeNextCell, actionCell);
        notesBody.append(row);
    });
}

function renderLevelList(levels) {
    levelList.replaceChildren();
    levels.sort((a, b) => Number(a.order) - Number(b.order) || a.name.localeCompare(b.name));
    
        if (levels.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No levels yet. Create one to get started.";
        levelList.append(empty);
        return;
    }

    levels.forEach((level) => {
        const row = document.createElement("article");
        row.className = "level-row";
        
        const order = document.createElement("span");
        order.className = "level-order";
        order.textContent = String(level.order);
        
        const details = document.createElement("div");
        details.className = "level-details";
        
        const title = document.createElement("h2");
        title.textContent = level.name;
        
        const filename = document.createElement("p");
        filename.textContent = level.filename;
        details.append(title, filename);
        
        const open = document.createElement("a");
        open.className = "button-link";
        open.href = `#level=${encodeURIComponent(level.filename)}`;
        open.textContent = "Edit";
        open.addEventListener("click", (event) => {
            event.preventDefault();
            openLevel(level.filename);
        });
        
        row.append(order, details, open);
        levelList.append(row);
    });
}

async function loadLevels() {
    try {
        const levels = await request(API);
        renderLevelList(levels);
        showMessage("");
    } catch (error) {
        showMessage(`Could not load levels: ${error.message}`, true);
    }
}

async function openLevel(filename) {
    try {
        currentLevel = await request(`${API}/${encodeURIComponent(filename)}`);
        currentFilename = filename;
        document.querySelector("#level-title").textContent = `Edit ${currentLevel.name}`;
        document.querySelector("#name").value = currentLevel.name;
        document.querySelector("#order").value = currentLevel.order;
        document.querySelector("#bpm").value = currentLevel.bpm ?? 120;
        document.querySelector("#signature").value = currentLevel.signature ?? "4/4";

        currentLevel.notes = Array.isArray(currentLevel.notes) ? currentLevel.notes : [];
        renderNotes();
        showEditor();
    } catch (error) {
        showMessage(`Could not open level: ${error.message}`, true);
    }
}

document.querySelector("#back-button").addEventListener("click", () => {
    stopPlayback();
    showDashboard();
    loadLevels();
});

document.querySelector("#new-level-button").addEventListener("click", () => {
    createForm.hidden = !createForm.hidden;
    if (!createForm.hidden) {
        document.querySelector("#new-level-name").focus();
    }
});

document.querySelector("#cancel-create").addEventListener("click", () => {
    createForm.reset();
    createForm.hidden = true;
});

createForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = document.querySelector("#new-level-name").value.trim();
    const orders = document.querySelectorAll(".level-order");
    const nextOrder = Array.from(orders).reduce((max, el) => {
        const order = Number(el.textContent);
        return Number.isFinite(order) ? Math.max(max, order) : max;
    }, 0) + 1;


    if (!name || !Number.isFinite(nextOrder)) return;
    try {
        const created = await request(API, {
            method: "POST",
            body: JSON.stringify({ name, order: nextOrder })
        });
        createForm.reset();
        createForm.hidden = true;
        await openLevel(created.filename);
    } catch (error) {
        showMessage(`Could not create level: ${error.message}`, true);
    }
});

document.querySelector("#add-note").addEventListener("click", () => {
    currentLevel.notes.push({ semitone: "C", hold: 1, octave: 4, includeNext: false });
    renderNotes();
});

levelForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (currentLevel.notes.some((note) => !isValidNote(note))) {
        showMessage("Each note needs a valid semitone, positive duration, and octave from 0 to 8.", true);
        return;
    }

    const data = {
        ...currentLevel,
        name: document.querySelector("#name").value.trim(),
        order: Number(document.querySelector("#order").value),
        bpm: Number(document.querySelector("#bpm").value),
        signature: document.querySelector("#signature").value.trim(),
        notes: currentLevel.notes.map((note) => {
            const { includenext, ...noteData } = note;
            return {
                ...noteData,
                hold: Number(note.hold ?? 1),
                octave: Number(note.octave ?? 4),
                includeNext: note.includeNext ?? includenext ?? false
            };
        })
    };
    if (!data.name || !Number.isFinite(data.order) || !Number.isFinite(data.bpm) || data.bpm <= 0
        || !data.signature) {
        showMessage("Enter a name, a valid order, a positive BPM, and a time signature.", true);
        return;
    }

    try {
        await request(`${API}/${encodeURIComponent(currentFilename)}`, {
            method: "PUT",
            body: JSON.stringify(data)
        });
        currentLevel = data;
        document.querySelector("#level-title").textContent = `Edit ${data.name}`;
        showMessage("Level saved.");
    } catch (error) {
        showMessage(`Could not save level: ${error.message}`, true);
    }
});

playButton.addEventListener("click", async () => {
    const bpm = Number(document.querySelector("#bpm").value);
    if (!Number.isFinite(bpm) || bpm <= 0) {
        showMessage("Enter a positive BPM before playback.", true);
        return;
    }

    const signature = document.querySelector("#signature").value.trim();
    if (!signature) {
        showMessage("Enter a time signature before playback.", true);
        return;
    }
    let sigParts = signature.split("/");
    if (sigParts.length !== 2 || !sigParts.every((part) => /^\d+$/.test(part))) {
        showMessage("Enter a valid time signature before playback.", true);
        return;
    }
    const measuresToBeat = Number(sigParts[0]);
    const notesToBeat = Number(sigParts[1]);

    const songLength = (60 * measuresToBeat / notesToBeat) * currentLevel.notes.reduce((sum, note) => sum + (Number(note.hold ?? 1)), 0);
    showMessage(`Playing ${currentLevel.notes.length} notes at ${bpm} BPM, ${signature} time signature, for approximately ${songLength.toFixed(2)} seconds.`);

    if (currentLevel.notes.length === 0) {
        showMessage("Add at least one note before playback.", true);
        return;
    }
    if (currentLevel.notes.some((note) => !isValidNote(note))) {
        showMessage("Each note needs a valid semitone, positive duration, and octave from 0 to 8.", true);
        return;
    }

    try {
        if (!audioContext) audioContext = new AudioContext();
        await audioContext.resume();
        stopPlayback();
        let start = audioContext.currentTime + 0.05;
        let playbackDuration = 0;
        getNoteGroups(currentLevel.notes).forEach((group) => {
            const groupDuration = Math.max(...group.map((note) =>
                Number(note.hold ?? 1) * 60 / bpm / notesToBeat));
            group.forEach((note) => {
                const duration = Number(note.hold ?? 1) * 60 / bpm / notesToBeat;
                const midiNote = 12 * (Number(note.octave ?? 4) + 1) + SEMITONE_INDEX.get(note.semitone);
                const frequency = 440 * 2 ** ((midiNote - 69) / 12);
                const oscillator = audioContext.createOscillator();
                const gain = audioContext.createGain();
                const fade = Math.min(0.01, duration / 2);
                oscillator.frequency.value = frequency;
                oscillator.type = "sine";
                gain.gain.setValueAtTime(0, start);
                gain.gain.linearRampToValueAtTime(0.18, start + fade);
                gain.gain.setValueAtTime(0.18, start + duration - fade);
                gain.gain.linearRampToValueAtTime(0, start + duration);
                oscillator.connect(gain);
                gain.connect(audioContext.destination);
                oscillator.start(start);
                oscillator.stop(start + duration);
                playbackNodes.push(oscillator);
            });
            start += groupDuration;
            playbackDuration += groupDuration;
        });
        playButton.hidden = true;
        stopButton.hidden = false;
        playbackTimer = window.setTimeout(stopPlayback, playbackDuration * 1000 + 100);
        showMessage("");
    } catch (error) {
        stopPlayback();
        showMessage(`Could not play notes: ${error.message}`, true);
    }
});

stopButton.addEventListener("click", stopPlayback);

document.querySelector("#cancel-edit").addEventListener("click", () => {
    stopPlayback();
    showDashboard();
    loadLevels();
});

loadLevels();
