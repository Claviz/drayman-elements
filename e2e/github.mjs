// `npm run e2e:github` tests this checkout on GitHub, on Linux and Windows, before anything is committed: it pushes the
// files as they are now to a branch of their own, waits for the tests there and deletes the branch. The repository is
// public, and GitHub keeps the commit: anyone with its address still sees it. So new files go along only once Git knows them
// (git add -N <file>). Files that passed aren't tested again; texts (*.md) and comments in scripts don't count. Needs the
// GitHub CLI (gh), signed in.
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { passedOnGitHub, workingTree, write } from './record.mjs';

const root = path.resolve(import.meta.dirname, '..');
const run = (command, ...args) => execFileSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const wait = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
// Nothing when GitHub or the network doesn't answer this time.
const ask = (...args) => { try { return JSON.parse(run('gh', ...args)); } catch { return null; } };

const unknown = run('git', 'ls-files', '--others', '--exclude-standard');
if (unknown) {
    console.error(`These files are new, and GitHub shows what is pushed to everyone. Add those that belong to the change with git add -N, and remove the others:\n${unknown.replace(/^/gm, '  ')}`);
    process.exit(1);
}
const { tree, all } = workingTree();
const before = await passedOnGitHub({ tree, all });
if (before) {
    console.log(`These files passed on GitHub${before.same ? '' : ', but for comments and texts'}: ${before.run}`);
    process.exit();
}
// As it is asked below: without gh, or signed out, it ends here and nothing is pushed.
run('gh', 'run', 'list', '--limit', '1', '--json', 'url');
const branch = `check/${tree.slice(0, 12)}`;
const commit = run('git', 'commit-tree', tree, '-p', 'HEAD', '-m', 'Test the files before they are committed.');
run('git', 'push', '--quiet', 'origin', `${commit}:refs/heads/${branch}`);
const remove = () => spawnSync('git', ['push', '--quiet', 'origin', '--delete', branch], { cwd: root, stdio: 'inherit' });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { remove(); process.exit(1); });
try {
    let found;
    for (let i = 0; i < 24 && !found; i++) {
        await wait(5);
        found = ask('run', 'list', '--branch', branch, '--workflow', 'e2e.yml', '--json', 'databaseId,url,headSha')?.find(x => x.headSha === commit);
    }
    if (!found) throw new Error(`GitHub started no tests for ${branch}.`);
    console.log(`Testing on GitHub: ${found.url}`);
    let state;
    for (let silent = 0; state?.status !== 'completed';) {
        await wait(20);
        state = ask('run', 'view', String(found.databaseId), '--json', 'status,conclusion,jobs');
        silent = state ? 0 : silent + 1;
        if (silent > 15) throw new Error(`GitHub hasn't answered for five minutes: ${found.url}`);
    }
    for (const x of state.jobs) console.log(`${x.conclusion === 'success' ? '✓' : '×'} ${x.name}: ${Math.round((new Date(x.completedAt) - new Date(x.startedAt)) / 1000)} s`);
    if (state.conclusion === 'success') write(({ github }) => github.push({ all, tree, run: found.url, at: new Date().toISOString() }));
    else {
        console.log(`The failed steps: gh run view ${found.databaseId} --log-failed`);
        process.exitCode = 1;
    }
} finally {
    remove();
}
