import { createApp } from '../app/server/index.mjs';

let cachedApp;

export default function handler(req, res) {
  if (!cachedApp) {
    cachedApp = createApp().app;
  }
  return cachedApp(req, res);
}
