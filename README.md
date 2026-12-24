<!-- [![Build Status](https://travis-ci.org/Claviz/drayman-elements.svg?branch=master)](https://travis-ci.org/Claviz/drayman-elements)
[![codecov](https://codecov.io/gh/Claviz/drayman-elements/branch/master/graph/badge.svg)](https://codecov.io/gh/Claviz/drayman-elements)
![npm](https://img.shields.io/npm/v/drayman-elements.svg) -->

# @drayman/elements

[Docs](https://drayman-elements.netlify.app/)

Default drayman elements library.

## Available elements

- [drayman-button](interfaces/__global.draymanbuttonprops.html)
- [drayman-menu](interfaces/__global.draymanmenuprops.html)
- [drayman-checkbox](interfaces/__global.draymancheckboxprops.html)
- [drayman-slider](interfaces/__global.draymansliderprops.html)
- [drayman-claviz-charts](interfaces/__global.draymanclavizchartsprops.html)
- [drayman-datepicker](interfaces/__global.draymandatepickerprops.html)
- [drayman-gauge](interfaces/__global.draymangaugeprops.html)
- [drayman-file-uploader](interfaces/__global.draymanfileuploaderprops.html)
- [drayman-ngx-charts](interfaces/__global.draymanngxchartsprops.html)
- [drayman-ngx-graph](interfaces/__global.draymanngxgraphprops.html)
- [drayman-number-field](interfaces/__global.draymannumberfieldprops.html)
- [drayman-pdf-viewer](interfaces/__global.draymanpdfviewerprops.html)
- [drayman-radio-group](interfaces/__global.draymanradiogroupprops.html)
- [drayman-select](interfaces/__global.draymanselectprops.html)
- [drayman-table](interfaces/__global.draymantableprops.html)
- [drayman-text-field](interfaces/__global.draymantextfieldprops.html)
- [drayman-textarea-field](interfaces/__global.draymantextareafieldprops.html)
- [drayman-timepicker](interfaces/__global.draymantimepickerprops.html)
- [drayman-youtube-player](interfaces/__global.draymanyoutubeplayerprops.html)
- [drayman-grid](interfaces/__global.draymangridprops.html)
- [drayman-nebula](interfaces/__global.draymannebulaprops.html)
- [drayman-superset](interfaces/__global.draymansupersetprops.html)
- [drayman-code-editor](interfaces/__global.draymancodeeditorprops.html)
- [drayman-calendar](interfaces/__global.draymancalendarprops.html)
- [drayman-year-calendar](interfaces/__global.draymanyearcalendarprops.html)

## Installing

Add Drayman Elements to your Drayman project:

```bash
npm install @drayman/elements@latest
```

Add required scripts to `public/index.html` header:

```html
<link rel="stylesheet" href="https://unpkg.com/@angular/material@12.2.4/prebuilt-themes/indigo-pink.css" />
<script src="https://unpkg.com/zone.js@0.11.4/dist/zone.min.js"></script>
```

Use Drayman Elements inside component script:

```tsx
export const component: DraymanComponent = async ({ forceUpdate }) => {
  let counter = 0;

  return () => {
    return (
      <div>
        <drayman-button
          label="Click me"
          onClick={async () => {
            counter++;
            await forceUpdate();
          }}
        />
        <p>Button was clicked {counter} times</p>
      </div>
    );
  };
};
```

## Development

### Adding new Drayman Element

1. Run command:

```bash
sudo npm run create-element -- %%element-name-in-kebab-case%% %%ElementNameInPascalCase%%
```

2. Update `package.json` with `scripts` and `drayman`.

3. Add the element's options file to `include` in `tsconfig.types.json`.

### Tests

End-to-end tests in `e2e/`: a small Drayman app with components that use the elements, opened in a real browser. Its server is Drayman Framework, its page is the one under "Installing" with a typeface of its own, so that texts are as wide on every computer, and the elements are built from this checkout, packed and installed as npm publishes them.

Set up once (Node 20):

```bash
npm ci
npm --prefix e2e ci
npm --prefix e2e exec playwright install chromium
```

Then `npm run e2e`. It builds only the elements whose code, or that of an element inside them, changed since the last run.

- `npm run e2e -- tests/table.spec.ts` or `npm run e2e -- -g "sorts numbers"` runs some of them, and `npm --prefix e2e run report` opens the report of the last run, with a trace of each failed test.
- `npm --prefix e2e start` opens the app without tests: `http://localhost:3034/table-sort` shows `e2e/src/components/table-sort.tsx`. A saved component is there after a reload, a changed element after the next `start`. Stop it before running tests: they start their own.
- `npm --prefix e2e run typecheck` checks the test components against the elements' types, which running them doesn't.
- `E2E_ELEMENTS=1.96.0 npm run e2e` tests a published version instead of this checkout, `E2E_ELEMENTS=<file>.tgz` a packed one. In PowerShell: `$env:E2E_ELEMENTS='1.96.0'; npm run e2e`, and `$env:E2E_ELEMENTS=$null` to test this checkout again.

A change to an element comes with a test of what it changes: a component in `e2e/src/components/`, named after the element, and a test in `e2e/tests/<element>.spec.ts` that opens it and does what a person does. The test must fail on the last published version (`E2E_ELEMENTS`), or it doesn't catch what the change fixes. One that guards against a fault the fix itself could bring passes there: take that part of the fix out to see the test fail, and say so in a comment that starts with "Guards the fix". Any `drayman-*` element a component uses is built and tested with no further setup.

An open element changes too: other data, another type, an option added or taken away. `e2e/src/states/` holds groups of option sets for each element, and `e2e/tests/changed-while-open.spec.ts` changes it from each set to the others of its group, and through many sets in a random order, and compares it with a new one, also after changes while it is hidden. It fails for an element without states (button, grid and table have none yet) and for an option that is in none of them; a new type goes into one too.

Data comes odd: a name is missing, a number comes as text. `e2e/src/states/odd.ts` puts such oddities into the data of charts and graphs, and `e2e/tests/odd-data.spec.ts` expects the rest of the data to show all the same. A fault that is known and left for later stands in `e2e/src/states/known.ts`: the test of these has to fail as long as each of them is still there, and the fix takes its line out.

GitHub runs the tests and the type check on every push to any branch and on every pull request, on Linux and Windows (`.github/workflows/e2e.yml`). `npm run e2e:github` runs them there before anything is committed: it pushes the files as they are to a branch of their own and deletes it afterwards. Files that passed there, but for comments and texts, aren't tested again. This repository is public and GitHub keeps the pushed commit, so it stops at new files until `git add -N <file>` says that they belong to the change.

Before a release, a new or changed test has passed 10 times, one that changes an element in a random order 5 times: `npm run e2e -- --repeat-each=10 <file>:<line>`, where every second run is a slow computer at a screen scale of 125%. Each run notes in `e2e/.runs.json` (ignored by Git) what each test has shown on which code.
