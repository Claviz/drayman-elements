// The server of the test app. The page (public/index.html) is the one README.md tells people to make, except that the
// theme, zone.js and the typeface come from node_modules instead of a CDN, so a test run needs nothing from the internet.
export const Server = async ({ app }) => {
    app.get('/indigo-pink.css', (_req, res) => res.sendFile(require.resolve('@angular/material/prebuilt-themes/indigo-pink.css')));
    app.get('/zone.min.js', (_req, res) => res.sendFile(require.resolve('zone.js/dist/zone.min.js')));
    app.get('/instrument-sans-:weight.woff2', (req, res) => res.sendFile(require.resolve(`@fontsource/instrument-sans/files/instrument-sans-latin-${req.params.weight}-normal.woff2`)));
    return {};
};
