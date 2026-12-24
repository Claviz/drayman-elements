// What each test has shown on which code, in .runs.json (ignored by Git): a Playwright reporter for runs on a developer's
// computer. A result says something about a release only while the code and the tests are the ones it ran with.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const e2e = import.meta.dirname;
const root = path.resolve(e2e, '..');
const file = path.join(e2e, '.runs.json');
// Which elements are installed: elements.mjs writes it.
export const installedFile = path.join(e2e, 'node_modules/@drayman/elements/.tested');

// Every file as Git would commit it now, new ones included, by its path. The checkout and its index stay as they are.
export function workingTree() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-'));
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GIT_INDEX_FILE: path.join(folder, 'index') } });
    try {
        fs.copyFileSync(path.resolve(root, execFileSync('git', ['rev-parse', '--git-path', 'index'], { cwd: root, encoding: 'utf8' }).trim()), path.join(folder, 'index'));
        git('add', '--all');
        const tree = git('write-tree').trim();
        const files = new Map(git('ls-tree', '-r', '-z', tree).split('\0').filter(Boolean).map(x => { const [entry, name] = x.split('\t'); return [name, entry]; }));
        const id = keep => createHash('sha256').update([...files].filter(([name]) => keep(name)).join('\n')).digest('hex').slice(0, 16);
        // What a test file runs with: itself, the components, the helpers and the packages.
        const runsWith = spec => x => x === `e2e/tests/${spec}` || /^e2e\/(src|public)\/|^e2e\/[^/]+\.(json|js|ts)$/.test(x) || /^e2e\/tests\//.test(x) && !x.endsWith('.spec.ts');
        return {
            tree,
            // The elements' own code: what a build is made from.
            code: id(x => /^(projects|types)\/|^[^/]+\.json$|^\.npmignore$/.test(x)),
            tests: spec => id(runsWith(spec)),
            filesOf: spec => [...files.keys()].filter(runsWith(spec)),
            // Everything but the texts.
            all: id(x => !x.endsWith('.md')),
        };
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
}

// { tests: [{ test, line, code, tests, passed, slow, failed, fails, error, at }], github: [{ all, tree, run, at }] }
export const read = () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { tests: [], github: [] };
export function write(change) {
    const runs = read();
    change(runs);
    const month = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
    for (const key of ['tests', 'github']) runs[key] = runs[key].filter(x => x.at > month);
    fs.writeFileSync(file, JSON.stringify(runs, null, 1));
}

// The script's words without its comments, but with what TypeScript obeys in them, and the elements they name: elements.mjs
// and a test look for these in the whole text.
function withoutComments(ts, name, text) {
    const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
    const words = [];
    const read = node => {
        if (ts.isJSDoc(node)) return;
        const children = node.getChildren(file);
        if (children.length) return children.forEach(read);
        // In a page's text spaces count too.
        if (ts.isJsxText(node)) return words.push(node.getFullText(file));
        const before = text.slice(node.pos, node.getStart(file));
        // A line break can end a statement.
        const newLine = words.length > 0 && node !== file.endOfFileToken && before.includes('\n');
        words.push([newLine, before.match(/@ts-\w+|\/\/\/ *<.*|<drayman-[\w-]+/g), node.getText(file)]);
    };
    read(file);
    return JSON.stringify(words);
}

// GitHub's run of these files, or (same: false) of files that differ from them only in texts (*.md) and comments in scripts.
export async function passedOnGitHub({ tree, all } = workingTree()) {
    const { github } = read();
    const same = github.find(x => x.all === all);
    if (same) return { run: same.run, same: true };
    if (!github.some(x => x.tree)) return;
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
    const { default: ts } = await import('typescript');
    const alike = github.findLast(x => {
        let changes;
        // Git throws a tree of no commit away after some weeks.
        try { changes = git('diff-tree', '-r', '-z', '--name-status', '--no-renames', x.tree, tree).split('\0').filter(Boolean); } catch { return false; }
        for (let i = 0; i < changes.length; i += 2) {
            const [status, name] = [changes[i], changes[i + 1]];
            if (name.endsWith('.md')) continue;
            if (status !== 'M' || !/\.[cm]?[jt]sx?$/.test(name)) return false;
            const [was, is] = [x.tree, tree].map(y => withoutComments(ts, name, git('show', `${y}:${name}`)));
            if (was !== is) return false;
        }
        return true;
    });
    return alike && { run: alike.run, same: false };
}

// The elements' own code, and what was released before a commit's changes: the version its package.json names.
export const isCode = x => /^(projects|types)\//.test(x);
export const before = commit => JSON.parse(execFileSync('git', ['show', `${commit}:package.json`], { cwd: root, encoding: 'utf8' })).version;

// How often the new or changed test of this name has to pass before a release, how often of that as a slow computer
// (tests/fixtures.ts), and the commands that show it. One that changes an element in a random order does so many times a run.
export const enough = name => / changed in any order /.test(name) ? { passed: 5, slow: 2 } : { passed: 10, slow: 5 };
export const commands = {
    again: (places, times) => `npm run e2e -- --trace off ${times > 1 ? `--repeat-each=${times} ` : ''}${places.join(' ')}`,
    before: (places, version) => `E2E_ELEMENTS=${version} npm run e2e -- --trace off ${places.join(' ')}`,
};

export default class {
    onBegin() {
        this.start = Date.now();
        this.at = workingTree();
        this.code = fs.existsSync(installedFile) ? fs.readFileSync(installedFile, 'utf8') : 'unknown';
        this.results = [];
    }

    onTestEnd(test, result) {
        if (result.status === 'skipped' || result.status === 'interrupted') return;
        this.results.push({ test, result });
    }

    onEnd() {
        const at = new Date().toISOString();
        // Part of a run whose files were saved meanwhile, or put back, ran with other ones: it shows nothing about either.
        const saved = name => { try { return fs.statSync(path.join(root, name)).mtimeMs > this.start; } catch { return true; } };
        if (saved(path.relative(root, installedFile))) return console.log('This run isn\'t noted in .runs.json: other elements were installed while the tests ran.');
        const changed = new Map([...new Set(this.results.map(x => x.test.titlePath()[2]))].map(spec => [spec, this.at.filesOf(spec).find(saved)]));
        for (const [spec, name] of changed) if (name) console.log(`${spec} isn't noted in .runs.json: ${name} was saved while the tests ran.`);
        write(({ tests }) => {
            for (const { test, result } of this.results) {
                const [, , spec, ...title] = test.titlePath();
                if (changed.get(spec)) continue;
                const name = [spec, ...title.filter(Boolean)].join(' › ');
                const run = { test: name, line: test.location.line, code: this.code, tests: this.at.tests(spec) };
                let entry = tests.find(x => x.test === run.test && x.code === run.code && x.tests === run.tests);
                if (!entry) tests.push(entry = { ...run, passed: 0, slow: 0, failed: 0 });
                entry.at = at;
                // A test of a known fault has to fail (test.fail): it shows nothing that works.
                if (test.expectedStatus === 'failed') entry.fails = true;
                if (result.status !== test.expectedStatus) {
                    entry.failed++;
                    entry.error = stripVTControlCharacters(result.error?.message ?? '').split('\n').filter(x => x.trim()).slice(0, 4).join(' ').slice(0, 300);
                } else {
                    entry.passed++;
                    if (test.repeatEachIndex % 2) entry.slow++;
                }
            }
        });
    }
}
