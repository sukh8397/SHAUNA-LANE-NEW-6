import { editorApi } from "./admin.js";
export { EditorSessions } from "./admin.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();

    if (url.pathname === "/admin" || url.pathname === "/admin/") {
      return Response.redirect(new URL("/?edit=1", url), 302);
    }
    if (url.pathname.startsWith("/api/admin/")) {
      try {
        return await editorApi(request, env, url);
      } catch {
        return Response.json({ success: false, error: "The editor service could not complete this request." }, {
          status: 503, headers: { "Cache-Control": "no-store" }
        });
      }
    }

    const isTutoringDomain =
      host === "terracottatutoring.com" ||
      host === "www.terracottatutoring.com";

    const isShaunaLaneDomain =
      host === "shaunalane.com" ||
      host === "www.shaunalane.com";

    // 1. Terra Cotta Tutoring Domain
    if (isTutoringDomain) {
      // Map root "/" to "tutoring.html"
      if (url.pathname === "/") {
        const rewritten = new URL(request.url);
        rewritten.pathname = "/tutoring.html";
        return env.ASSETS.fetch(new Request(rewritten, request));
      }

      // Canonical redirect: /tutoring.html -> /
      if (url.pathname === "/tutoring.html") {
        return Response.redirect(`${url.protocol}//${host}/`, 301);
      }

      // If /index.html is accessed on tutoring domain, redirect to shaunalane.com
      if (url.pathname === "/index.html") {
        return Response.redirect("https://shaunalane.com/", 301);
      }

      // If entertainment pages are accessed on tutoring domain, redirect to shaunalane.com
      const entertainmentPages = [
        "/about.html",
        "/acting.html",
        "/comedy.html",
        "/podcast.html",
        "/contact.html"
      ];
      if (entertainmentPages.includes(url.pathname)) {
        return Response.redirect(`https://shaunalane.com${url.pathname}`, 301);
      }
    }

    // 2. Shauna Lane Entertainment Domain
    if (isShaunaLaneDomain) {
      // If tutoring page is accessed directly on shaunalane.com, redirect to terracottatutoring.com
      if (url.pathname === "/tutoring.html") {
        return Response.redirect("https://terracottatutoring.com/", 301);
      }
    }

    // 3. Fallback / Preview (*.workers.dev) / Static Assets
    return env.ASSETS.fetch(request);
  }
};
