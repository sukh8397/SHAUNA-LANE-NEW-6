const REPO = "https://api.github.com/repos/sukh8397/SHAUNA-LANE-NEW-6";
const PREVIEW_BRANCH = "shauna-editor-preview";
const SESSION_COOKIE = "__Host-shauna-editor";
const SESSION_SECONDS = 60 * 60 * 4;
const CODE_SECONDS = 10 * 60;
const MAX_ATTEMPTS = 5;
const PAGES = new Set(["index.html", "about.html", "acting.html", "comedy.html", "contact.html", "podcast.html", "tutoring.html"]);
const ADMIN_EMAILS = new Set(["shaunalaneproductions@gmail.com", "sukhhari01@gmail.com"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_REQUEST_BYTES = 24 * 1024 * 1024;

const json = (value, status = 200, headers = {}) => Response.json(value, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers }
});
const fail = (error, status) => json({ success: false, error }, status);
const randomHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (n) => n.toString(16).padStart(2, "0")).join("");
const encode = new TextEncoder();
const digest = async (value) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encode.encode(value))), (n) => n.toString(16).padStart(2, "0")).join("");
const cookie = (value, seconds) => `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`;
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function otpCode() {
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value); while (value[0] >= 4294000000);
  return String(value[0] % 1000000).padStart(6, "0");
}

async function codeDigest(secret, challenge, code) {
  const key = await crypto.subtle.importKey("raw", encode.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const data = await crypto.subtle.sign("HMAC", key, encode.encode(`${challenge}:${code}`));
  return Array.from(new Uint8Array(data), (n) => n.toString(16).padStart(2, "0")).join("");
}

async function bodyAsJson(request) {
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  }
}

async function git(env, path, method = "GET", payload) {
  const response = await fetch(REPO + path, {
    method,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "Shauna-Lane-Editor"
    },
    body: payload && JSON.stringify(payload)
  });
  if (!response.ok) throw Object.assign(new Error("GitHub request failed"), { status: response.status });
  return response.json();
}

function cleanImages(images) {
  if (!Array.isArray(images) || images.length > 4) return null;
  const files = new Map();
  for (const image of images) {
    if (!isObject(image) || typeof image.filename !== "string" ||
      !/^[a-z0-9-]{1,120}\.(?:jpe?g|png|webp|gif)$/.test(image.filename) ||
      typeof image.base64 !== "string" || image.base64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 32) return null;
    const match = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image.base64);
    if (!match || match[2].length % 4 !== 0) return null;
    files.set(image.filename, match[2]);
  }
  return files;
}

async function savePage(body, env, branch) {
  const { path, revision, content } = body;
  const images = cleanImages(body.images);
  if (!PAGES.has(path) || typeof revision !== "string" || !/^[a-f0-9]{40}$/.test(revision) ||
    typeof content !== "string" || content.length > 600000 || !/^<!doctype html>/i.test(content) || !images) {
    return fail("The page or image data could not be saved.", 400);
  }
  try {
    const ref = await git(env, `/git/ref/heads/${branch}`);
    const parent = await git(env, `/git/commits/${ref.object.sha}`);
    const original = await git(env, `/contents/${path}?ref=${parent.sha}`);
    if (original.sha !== revision) return fail("This page changed after you opened it. Copy your edits and reload before publishing.", 409);
    const treeItems = [{ path, mode: "100644", type: "blob", content }];
    for (const [filename, base64] of images) {
      const blob = await git(env, "/git/blobs", "POST", { content: base64, encoding: "base64" });
      treeItems.push({ path: `assets/${filename}`, mode: "100644", type: "blob", sha: blob.sha });
    }
    const tree = await git(env, "/git/trees", "POST", { base_tree: parent.tree.sha, tree: treeItems });
    if (tree.sha === parent.tree.sha) return json({ success: true, revision });
    const commit = await git(env, "/git/commits", "POST", {
      message: `Update ${path} through the website editor`,
      tree: tree.sha,
      parents: [parent.sha]
    });
    const publishedPage = tree.tree.find((item) => item.path === path);
    if (!publishedPage?.sha) throw new Error("GitHub response did not include the saved page");
    await git(env, `/git/refs/heads/${branch}`, "PATCH", { sha: commit.sha, force: false });
    return json({ success: true, commit: commit.sha, revision: publishedPage.sha });
  } catch (error) {
    if (error.status === 409 || error.status === 422) return fail("The repository changed while saving. Reload and try again.", 409);
    return fail("GitHub could not save this page. Your edits are still in the editor.", 502);
  }
}

export class EditorSessions {
  constructor(state, env) {
    this.sql = state.storage.sql;
    this.env = env;
    this.sql.exec("CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, challenge TEXT NOT NULL, digest TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS email_limit (email TEXT PRIMARY KEY, window INTEGER NOT NULL, count INTEGER NOT NULL, last INTEGER NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL)");
  }

  async fetch(request) {
    const action = new URL(request.url).pathname;
    const { email, challenge, code, token } = await request.json();
    const now = Math.floor(Date.now() / 1000);
    if (action === "/send") {
      const id = randomHex(16);
      const value = otpCode();
      const hashed = await codeDigest(this.env.EDITOR_OTP_SECRET, id, value);
      const [rate] = this.sql.exec("SELECT * FROM email_limit WHERE email = ?", email).toArray();
      if (rate && (rate.last + 60 > now || (rate.window + 3600 > now && rate.count >= 5))) {
        return fail("Please wait before requesting another code.", 429);
      }
      const continuing = rate && rate.window + 3600 > now;
      this.sql.exec("INSERT OR REPLACE INTO email_limit VALUES (?, ?, ?, ?)", email, continuing ? rate.window : now, continuing ? rate.count + 1 : 1, now);
      this.sql.exec("INSERT OR REPLACE INTO codes VALUES (?, ?, ?, ?, 0)", email, id, hashed, now + CODE_SECONDS);
      let delivered = false;
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${this.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: this.env.EDITOR_FROM_EMAIL,
            to: [email],
            subject: "Your Shauna Lane website editor login code",
            text: `Your one-time sign-in code is ${value}. It expires in 10 minutes.`
          })
        });
        delivered = response.ok;
      } catch {
        // Keep credentials and delivery details out of HTTP responses.
      }
      if (!delivered) {
        this.sql.exec("DELETE FROM codes WHERE email = ? AND challenge = ?", email, id);
        return fail("The email could not be sent. Please try again in a minute.", 502);
      }
      return json({ success: true, challenge: id });
    }
    if (action === "/verify") {
      const hashed = await codeDigest(this.env.EDITOR_OTP_SECRET, challenge, code);
      const session = randomHex(32);
      const sessionDigest = await digest(session);
      const [record] = this.sql.exec("SELECT * FROM codes WHERE email = ? AND challenge = ?", email, challenge).toArray();
      const verifiedAt = Math.floor(Date.now() / 1000);
      if (!record || record.expires <= verifiedAt || record.attempts >= MAX_ATTEMPTS) {
        return fail("The code expired or was locked. Request a new one.", 401);
      }
      if (record.digest !== hashed) {
        this.sql.exec("UPDATE codes SET attempts = attempts + 1 WHERE email = ? AND challenge = ?", email, challenge);
        return fail("That code did not match.", 401);
      }
      this.sql.exec("DELETE FROM codes WHERE email = ? AND challenge = ?", email, challenge);
      this.sql.exec("DELETE FROM sessions WHERE expires <= ?", verifiedAt);
      this.sql.exec("INSERT INTO sessions VALUES (?, ?, ?)", sessionDigest, email, verifiedAt + SESSION_SECONDS);
      return json({ success: true }, 200, { "Set-Cookie": cookie(session, SESSION_SECONDS) });
    }
    const hash = await digest(token);
    if (action === "/end") {
      this.sql.exec("DELETE FROM sessions WHERE token = ?", hash);
      return json({ success: true }, 200, { "Set-Cookie": cookie("", 0) });
    }
    const [session] = this.sql.exec("SELECT email FROM sessions WHERE token = ? AND expires > ?", hash, now).toArray();
    return session && ADMIN_EMAILS.has(session.email) ? json({ success: true }) : fail("Sign in with a new email code.", 401);
  }
}

export async function editorApi(request, env, url) {
  const action = url.pathname.split("/").at(-1);
  if (!["send-otp", "verify-otp", "session", "page", "logout", "save"].includes(action)) return fail("Unavailable editor action.", 404);
  const preview = env.EDITOR_MODE === "preview";
  const branch = preview ? PREVIEW_BRANCH : env.EDITOR_MODE === "production" ? "main" : null;
  if (!branch || !env.EDITOR_SESSIONS) return fail("The editor is unavailable.", 503);
  const read = action === "session" || action === "page";
  if (request.method !== (read ? "GET" : "POST")) return fail("Method not allowed.", 405);
  if (!read && request.headers.get("Origin") !== url.origin) return fail("Open the website editor to continue.", 403);
  const instance = env.EDITOR_SESSIONS.get(env.EDITOR_SESSIONS.idFromName(branch));
  const call = (path, values) => instance.fetch(`https://editor-session.internal/${path}`, {
    method: "POST",
    body: JSON.stringify(values)
  });
  if (action === "send-otp" || action === "verify-otp") {
    if (!env.RESEND_API_KEY || !env.EDITOR_FROM_EMAIL || (env.EDITOR_OTP_SECRET || "").length < 32) return fail("Email sign-in is not configured.", 503);
    const body = await bodyAsJson(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!ADMIN_EMAILS.has(email) || (preview && email !== env.EDITOR_PREVIEW_EMAIL)) return fail("This account cannot sign in to this editor.", 403);
    if (action === "send-otp") return call("send", { email });
    const { code, challenge } = body;
    if (typeof code !== "string" || !/^\d{6}$/.test(code) || typeof challenge !== "string" || !/^[a-f0-9]{32}$/.test(challenge)) return fail("Enter the six-digit email code.", 400);
    return call("verify", { email, challenge, code });
  }
  const token = request.headers.get("Cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(SESSION_COOKIE + "="))?.slice(SESSION_COOKIE.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return fail("Sign in with an email code.", 401);
  if (action === "logout") return call("end", { token });
  const session = await call("check", { token });
  if (!session.ok) return session;
  if (action === "session") return json({ success: true, preview });
  if (!env.GITHUB_TOKEN) return fail("GitHub publishing is not configured.", 503);
  if (action === "page") {
    const path = url.searchParams.get("path");
    if (!PAGES.has(path)) return fail("This page is unavailable in the editor.", 400);
    try {
      const page = await git(env, `/contents/${path}?ref=${branch}`);
      const raw = atob(page.content.replace(/\s/g, ""));
      const content = new TextDecoder().decode(Uint8Array.from(raw, (letter) => letter.charCodeAt(0)));
      return json({ success: true, preview, revision: page.sha, content });
    } catch {
      return fail("Could not open the current page from GitHub.", 502);
    }
  }
  const body = await bodyAsJson(request);
  if (!isObject(body)) return fail("The edits are missing or too large.", 400);
  return savePage(body, env, branch);
}
