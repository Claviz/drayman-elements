// The server of the test app. The page (public/index.html) is the one README.md tells people to make, except that the
// theme and zone.js come from node_modules instead of a CDN, so a test run needs nothing from the internet.
export const Server = async ({ app }) => {
    app.get('/indigo-pink.css', (_req, res) => res.sendFile(require.resolve('@angular/material/prebuilt-themes/indigo-pink.css')));
    app.get('/zone.min.js', (_req, res) => res.sendFile(require.resolve('zone.js/dist/zone.min.js')));
    return {};
};
