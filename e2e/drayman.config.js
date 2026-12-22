// The server's clock is UTC, as on most servers, whatever the machine that runs the tests.
process.env.TZ = 'UTC';

module.exports = {
    srcDir: 'src',
    outDir: '.drayman',
    publicDir: 'public',
    port: 3034,
};
