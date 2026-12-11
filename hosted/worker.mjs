import { api } from "./api.mjs";
import js from "./assets/board.js";
import css from "./assets/board.css";

const html = `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#15121b"><title>Relay — Client workspace</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/board.css"></head><body><div id="root"></div><script defer src="/board.js"></script></body></html>`;
const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="10" fill="#bba0ff"/><path d="m10 26 8-15h6l-8 15zm10 0 8-15h4l-8 15z" fill="#21162f"/></svg>';
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (/^\/(api|auth|invite)\//.test(path)) return api(request, env.DB);
    const assets = {
      "/": [html, "text/html; charset=utf-8"],
      "/board.js": [js, "text/javascript"],
      "/board.css": [css, "text/css"],
      "/favicon.svg": [icon, "image/svg+xml"],
    };
    const asset = Object.hasOwn(assets, path) && assets[path];
    if (!asset) return new Response("Not found", { status: 404 });
    return new Response(asset[0], {
      headers: {
        "Content-Type": asset[1],
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
      },
    });
  },
};
