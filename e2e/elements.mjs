// Puts the @drayman/elements under test into node_modules, as a project that uses Drayman has it. `npm test` and
// `npm start` run it first.
// By default that is this checkout: the elements that src/components use are built and packed as npm publishes them. An
// element is built again only after its code, or that of an element inside it, changed. The build goes to .elements, so dist stays as it is.
// E2E_ELEMENTS names other elements instead: a published version (E2E_ELEMENTS=1.96.0) or a packed file (E2E_ELEMENTS=./x.tgz,
// from the folder the command was given in).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { installedFile, workingTree } from './record.mjs';

const e2e = import.meta.dirname;
const root = path.resolve(e2e, '..');
const work = path.join(e2e, '.elements');
const staged = path.join(work, 'package');
const installed = path.join(e2e, 'node_modules/@drayman/elements');
// What the staged package and the installed one were made from.
const buildsFile = path.join(work, 'builds.json');
const installedFrom = path.join(installed, '.installed-from');

const read = file => fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
// The npm that runs this script, as Node runs it: on Windows npm is a .cmd file, which Node doesn't start by its name.
const npm = (cwd, ...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, stdio: 'inherit' });

function hash(...paths) {
    const sum = createHash('sha256');
    const add = file => {
        if (fs.statSync(file).isDirectory()) for (const name of fs.readdirSync(file).sort()) add(path.join(file, name));
        else sum.update(path.relative(root, file)).update(fs.readFileSync(file));
    };
    paths.forEach(add);
    return sum.digest('hex');
}

// A project and those its code imports: a table is built with the checkbox, button, … in its cells.
function withImports(name, found = new Set()) {
    if (found.has(name) || !fs.existsSync(path.join(root, 'projects', name))) return found;
    found.add(name);
    for (const file of fs.readdirSync(path.join(root, 'projects', name), { recursive: true }).filter(x => x.endsWith('.ts'))) {
        const code = read(path.join(root, 'projects', name, file));
        for (const [, other] of code.matchAll(/from ['"][^'"]*(?:projects|\.\.)\/([\w-]+)\//g)) withImports(other, found);
    }
    return found;
}

function install(spec, from) {
    // A tag such as latest names another version tomorrow.
    if (read(installedFrom) === from && !/^[a-z]+$/.test(from)) return;
    fs.rmSync(installed, { recursive: true, force: true });
    npm(e2e, 'install', '--no-save', '--no-audit', '--no-fund', '--loglevel=error', spec);
    fs.writeFileSync(installedFrom, from);
}

function buildThisCheckout() {
    const inRoot = (...names) => names.map(name => path.join(root, name));
    // What npm installed, not the lockfile: a build before `npm ci` must not count for the new packages.
    const setup = inRoot('angular.json', 'node_modules/.package-lock.json', 'tsconfig.json');
    const { scripts, drayman: { elements } } = JSON.parse(read(path.join(root, 'package.json')));
    const components = path.join(e2e, 'src/components');
    const tags = new Set(fs.readdirSync(components).flatMap(name => read(path.join(components, name)).match(/(?<=<)drayman-[\w-]+/g) ?? []));

    const builds = JSON.parse(read(buildsFile) || '{}');
    const save = () => fs.writeFileSync(buildsFile, JSON.stringify(builds, null, 4));
    const build = (name, files, output) => {
        const from = `${scripts[`build:${name}`]} ${hash(...setup, ...files)}`;
        const folder = path.join(staged, 'dist', name);
        if (builds[name] === from && fs.existsSync(folder)) return;
        console.log(`Building ${name}`);
        // A build that fails halfway leaves nothing that the next run takes for a finished one.
        delete builds[name];
        save();
        fs.rmSync(folder, { recursive: true, force: true });
        npm(root, 'run', `build:${name}`, '--', ...output(folder));
        builds[name] = from;
        save();
    };
    fs.mkdirSync(path.join(staged, 'dist'), { recursive: true });
    for (const tag of tags) {
        if (!elements[tag]) throw new Error(`package.json has no element ${tag}.`);
        // ./dist/table/main.js is what `npm run build:table` makes from projects/table.
        const name = elements[tag].script.split('/')[2];
        build(name, inRoot(...[...withImports(name)].sort().map(x => `projects/${x}`)), folder => [`--output-path=${folder}`]);
    }
    build('types', inRoot('tsconfig.types.json', 'projects'), folder => ['--outDir', folder]);

    fs.rmSync(path.join(staged, 'types'), { recursive: true, force: true });
    for (const name of ['package.json', '.npmignore', 'README.md', 'types']) fs.cpSync(path.join(root, name), path.join(staged, name), { recursive: true });
    const from = hash(staged);
    if (read(installedFrom) === from) return;
    npm(staged, 'pack', '--silent', '--pack-destination', work);
    const { version } = JSON.parse(read(path.join(root, 'package.json')));
    install(path.join(work, `drayman-elements-${version}.tgz`), from);
}

// The tests' own packages: a version raised in e2e/package.json counts once it is installed.
const { packages } = JSON.parse(read(path.join(e2e, 'package-lock.json')));
const { packages: there } = JSON.parse(read(path.join(e2e, 'node_modules/.package-lock.json')) || '{"packages":{}}');
const older = Object.keys(packages).filter(x => x && !packages[x].optional && !packages[x].peer && there[x]?.version !== packages[x].version);
if (older.length) {
    console.error(`${older[0].replace(/.*node_modules\//, '')} isn't installed as e2e/package-lock.json has it: run npm --prefix e2e ci.`);
    process.exit(1);
}
const other = process.env.E2E_ELEMENTS;
// Before the build: what is saved while it runs may not be in it.
const { code } = workingTree();
if (!other) buildThisCheckout();
else if (other.endsWith('.tgz')) {
    // npm runs this script in e2e/, wherever it was called.
    const file = path.resolve(process.env.INIT_CWD ?? '', other);
    install(file, hash(file));
} else install(`@drayman/elements@${other}`, other);
const { version } = JSON.parse(read(path.join(installed, 'package.json')));
// A packed file can hold anything under a published version's number.
const tested = !other ? code : other.endsWith('.tgz') ? `${version} from a file` : version;
// Not when it's the same: a run during which this file is saved isn't noted (record.mjs).
if (read(installedFile) !== tested) fs.writeFileSync(installedFile, tested);
console.log(`Testing @drayman/elements ${version} (${other ?? 'this checkout'})`);
