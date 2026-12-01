const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const ROOT = __dirname;
const LEVELS = path.join(ROOT, "levels");
const PORT = 8000;

class RequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function sendJson(response, status, data) {
    const body = JSON.stringify(data);
    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body)
    });
    response.end(body);
}

async function readJson(request) {
    const chunks = [];
    let length = 0;
    for await (const chunk of request) {
        length += chunk.length;
        if (length > 1024 * 1024) {
            throw new RequestError(413, "Request body must be 1 MB or smaller.");
        }
        chunks.push(chunk);
    }
    if (length === 0) {
        throw new RequestError(400, "A JSON request body is required.");
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
        throw new RequestError(400, "Request body must contain valid JSON.");
    }
}

function levelPath(filename) {
    if (!filename || path.basename(filename) !== filename || !filename.toLowerCase().endsWith(".json")) {
        throw new RequestError(400, "Invalid level filename.");
    }
    return path.join(LEVELS, filename);
}

function validateLevel(level) {
    if (!level || typeof level !== "object" || Array.isArray(level)) {
        throw new RequestError(400, "The level must be a JSON object.");
    }
    if (typeof level.name !== "string" || !level.name.trim()) {
        throw new RequestError(400, "A non-empty level name is required.");
    }
    if (typeof level.order !== "number" || !Number.isFinite(level.order)) {
        throw new RequestError(400, "Order must be a number.");
    }
    if (typeof level.bpm !== "number" || !Number.isFinite(level.bpm) || level.bpm <= 0) {
        throw new RequestError(400, "BPM must be a positive number.");
    }
    if (typeof level.signature !== "string" || !level.signature.trim()) {
        throw new RequestError(400, "A non-empty signature is required.");
    }
    if (!Array.isArray(level.notes)) {
        throw new RequestError(400, "Notes must be a list.");
    }
    for (const note of level.notes) {
        if (!note || typeof note !== "object" || Array.isArray(note)
            || typeof note.semitone !== "string" || !note.semitone
            || (note.hold !== undefined
                && (typeof note.hold !== "number" || !Number.isFinite(note.hold) || note.hold <= 0))
            || (note.octave !== undefined
                && (typeof note.octave !== "number" || !Number.isInteger(note.octave) || note.octave < 0 || note.octave > 8))
            || (note.includeNext !== undefined && typeof note.includeNext !== "boolean")
            || (note.includenext !== undefined && typeof note.includenext !== "boolean")
            ) {
            throw new RequestError(400, "Each note needs a semitone, an optional positive hold duration in beats, a valid octave, and an optional boolean includeNext value.");
        }
    }
}

async function writeLevel(filename, level) {
    await fs.mkdir(LEVELS, { recursive: true });
    const target = levelPath(filename);
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
        await fs.writeFile(temporary, `${JSON.stringify(level, null, 4)}\n`, "utf8");
        await fs.rename(temporary, target);
    } catch (error) {
        await fs.rm(temporary, { force: true });
        throw error;
    }
}

async function listLevels() {
    let filenames;
    try {
        filenames = await fs.readdir(LEVELS);
    } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
    }
    const levels = [];
    for (const filename of filenames.filter((name) => name.toLowerCase().endsWith(".json"))) {
        const content = await fs.readFile(levelPath(filename), "utf8");
        const level = JSON.parse(content);
        if (!level || typeof level !== "object" || Array.isArray(level)) {
            throw new Error(`${filename} must contain a JSON object.`);
        }
        levels.push({
            filename,
            name: level.name ?? path.basename(filename, ".json"),
            order: level.order ?? 0
        });
    }
    return levels;
}

async function createLevel(request, response) {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)
        || typeof body.name !== "string" || !body.name.trim()) {
        throw new RequestError(400, "A non-empty level name is required.");
    }
    const name = body.name.trim();
    if (name.length > 100) {
        throw new RequestError(400, "Level names must be 100 characters or fewer.");
    }
    const base = name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^[-_]+|[-_]+$/g, "") || "level";
    let filename = `${body.order}-${base}.json`;
    let suffix = 2;
    while (true) {
        try {
            await fs.access(levelPath(filename));
            filename = `${base}-${suffix}.json`;
            suffix += 1;
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
            break;
        }
    }
    const existing = await listLevels();
    const order = existing.reduce((nextOrder, level) =>
        typeof level.order === "number" && Number.isFinite(level.order)
            ? Math.max(nextOrder, Math.floor(level.order) + 1)
            : nextOrder, 0);
    const level = { name, order, bpm: 120, signature: "4/4", notes: [] };
    await writeLevel(filename, level);
    sendJson(response, 201, { filename, ...level });
}

async function handleApi(request, response, url) {
    if (url.pathname === "/api/levels" && request.method === "GET") {
        sendJson(response, 200, await listLevels());
        return;
    }
    if (url.pathname === "/api/levels" && request.method === "POST") {
        await createLevel(request, response);
        return;
    }
    const match = url.pathname.match(/^\/api\/levels\/(.+)$/);
    if (match && (request.method === "GET" || request.method === "PUT")) {
        let filename;
        try {
            filename = decodeURIComponent(match[1]);
        } catch {
            throw new RequestError(400, "Invalid level filename.");
        }
        const target = levelPath(filename);
        if (request.method === "GET") {
            try {
                sendJson(response, 200, JSON.parse(await fs.readFile(target, "utf8")));
            } catch (error) {
                if (error.code === "ENOENT") throw new RequestError(404, "Level not found.");
                throw error;
            }
        } else {
            const level = await readJson(request);
            validateLevel(level);
            try {
                await fs.access(target);
            } catch (error) {
                if (error.code === "ENOENT") throw new RequestError(404, "Level not found.");
                throw error;
            }
            await writeLevel(filename, level);
            sendJson(response, 200, { ok: true });
        }
        return;
    }
    throw new RequestError(404, "Not found.");
}

async function serveStatic(response, url) {
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    } catch {
        throw new RequestError(400, "Invalid path.");
    }
    const relative = pathname === "/" ? "index.html" : pathname.slice(1);
    const target = path.resolve(ROOT, relative);
    if (target !== ROOT && !target.startsWith(`${ROOT}${path.sep}`)) {
        throw new RequestError(404, "Not found.");
    }
    let content;
    try {
        content = await fs.readFile(target);
    } catch (error) {
        if (error.code === "ENOENT" || error.code === "EISDIR") {
            throw new RequestError(404, "Not found.");
        }
        throw error;
    }
    const type = target.endsWith(".js") ? "text/javascript; charset=utf-8"
        : target.endsWith(".css") ? "text/css; charset=utf-8"
            : target.endsWith(".html") ? "text/html; charset=utf-8"
                : "application/octet-stream";
    response.writeHead(200, {
        "Content-Type": type,
        "Content-Length": content.length
    });
    response.end(content);
}

const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, `http://127.0.0.1:${PORT}`);
    try {
        if (url.pathname.startsWith("/api/")) {
            await handleApi(request, response, url);
        } else if (request.method === "GET") {
            await serveStatic(response, url);
        } else {
            throw new RequestError(405, "Method not allowed.");
        }
    } catch (error) {
        if (error instanceof RequestError) {
            sendJson(response, error.status, { error: error.message });
        } else if (error instanceof SyntaxError) {
            sendJson(response, 500, { error: `Invalid level JSON: ${error.message}` });
        } else {
            console.error(error);
            sendJson(response, 500, { error: "The request could not be completed." });
        }
    }
});

server.listen(PORT, "127.0.0.1", () => {
    console.log(`ElfHero Level Editor: http://127.0.0.1:${PORT}`);
});
