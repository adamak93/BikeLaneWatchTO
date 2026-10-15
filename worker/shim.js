// site/config.js assigns window.SITE_CONFIG; give it a `window` before it runs in the Worker.
globalThis.window = globalThis;
