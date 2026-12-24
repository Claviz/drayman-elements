/** Text drawn in one way: a label is lines of these. */
export interface Run {
  text: string;
  fill?: string;
  weight?: string;
  style?: string;
}

// A label may hold simple markup, such as <b>…</b>, <br> or an SVG <tspan fill="red">…</tspan>. Anything else in it is
// text, also what only looks like a tag: "a<b and c>d", "List<B>".
const tag = /<(\/?)(tspan|span|b|strong|i|em|br)((?:\s+[\w:-]+\s*=\s*(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>]+))*)\s*\/?>/gi;
const entity = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;

/** The label as HTML that holds only its markup, or nothing when it has none. */
function markupOf(label: string): string | null {
  const tags: { at: number; text: string; closes: boolean; name: string; used: boolean }[] = [];
  label.replace(tag, (text, slash, name, _, at) => {
    tags.push({ at, text, closes: !!slash, name: name.toLowerCase(), used: false });
    return text;
  });
  const open: typeof tags = [];
  for (const found of tags) {
    if (found.name === 'br') {
      found.used = !found.closes;
    } else if (!found.closes) {
      open.push(found);
    } else {
      // Only a pair is markup.
      const at = open.map(({ name }) => name).lastIndexOf(found.name);
      if (at >= 0) {
        open.splice(at)[0].used = found.used = true;
      }
    }
  }
  const used = tags.filter(found => found.used);
  if (!used.length) {
    return null;
  }
  let from = 0;
  return used.map(({ at, text }) => {
    const before = asText(label.slice(from, at));
    from = at + text.length;
    return before + text;
  }).join('') + asText(label.slice(from));
}

/** Text as HTML. A complete entity, such as &amp;, is what it stands for. */
const asText = (value: string) => {
  const entities = value.match(entity) ?? [];
  return value.split(entity).map((part, i) => part.replace(/&/g, '&amp;').replace(/</g, '&lt;') + (entities[i] ?? '')).join('');
};

const parsed = new Map<string, Run[][]>();

/** A label's lines as its script gives them, before they are wrapped. */
function readMarkup(label: string): Run[][] {
  if (!/[<&\n]/.test(label)) {
    return [[{ text: label }]];
  }
  if (parsed.has(label)) {
    return parsed.get(label);
  }
  // A plain text breaks where it has a line break; in markup that is a space, as in HTML.
  const html = markupOf(label) ?? asText(label).replace(/\r?\n/g, '<br>');
  const lines: Run[][] = [[]];
  const read = (parent: Node, look: Omit<Run, 'text'>) => parent.childNodes.forEach(node => {
    if (node instanceof Text) {
      lines[lines.length - 1].push({ ...look, text: node.data });
    } else if (node instanceof HTMLElement) {
      const name = node.localName;
      // SVG text goes to a new line with <tspan x="10" dy="1.2em">.
      if (name === 'br' || parseFloat(node.getAttribute('dy')) && lines[lines.length - 1].length) {
        lines.push([]);
      }
      const { fill, color, fontWeight, fontStyle } = node.style;
      read(node, {
        fill: fill || node.getAttribute('fill') || color || look.fill,
        weight: fontWeight || node.getAttribute('font-weight') || (/^(b|strong)$/.test(name) ? '700' : look.weight),
        style: fontStyle || node.getAttribute('font-style') || (/^(i|em)$/.test(name) ? 'italic' : look.style),
      });
    }
  });
  // A document of its own runs no code and loads nothing.
  read(new DOMParser().parseFromString(html, 'text/html').body, {});
  if (parsed.size > 2000) {
    parsed.clear();
  }
  parsed.set(label, lines);
  return lines;
}

/** Measures text without drawing it, so an element that is hidden has the same sizes as one that is shown. */
export class TextMeasure {
  private readonly context = document.createElement('canvas').getContext('2d');

  constructor(private readonly family: string, private readonly weight: string) { }

  width(text: string, size: number, run: Partial<Run> = {}): number {
    this.context.font = `${run.style || 'normal'} ${run.weight || this.weight} ${size}px ${this.family}`;
    return this.context.measureText(text).width;
  }
}

// A word stays whole up to this width. A longer one, such as an address or a text in a language without spaces, is broken.
const longestWord = 200;

const { Segmenter } = Intl as any;
const closing = new RegExp('^[\\p{Pe}\\p{Pf}\\p{Po}]+$', 'u');

/** The words in a text without spaces, as in Thai or in an address, each with the marks after it. */
const wordsIn = (text: string): string[] => !Segmenter ? Array.from(text)
  : Array.from(new Segmenter(undefined, { granularity: 'word' }).segment(text), (part: any) => part.segment)
    .reduce((words, part) => words.length && closing.test(part) ? [...words.slice(0, -1), words[words.length - 1] + part] : [...words, part], []);

/** The letters of a text as a person sees them: a letter with its accents is one, and so is a joined emoji. */
const lettersIn = (text: string): string[] => !Segmenter ? Array.from(text)
  : Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (part: any) => part.segment);

/** The lines to draw, each no wider than maxWidth unless one word is, and the width of the widest. */
export function wrapLabel(label: any, maxWidth: number, size: number, measure: TextMeasure): { lines: Run[][]; width: number } {
  const lines: Run[][] = [];
  let widest = 0;
  for (const given of readMarkup(String(label ?? ''))) {
    let line: Run[] = [];
    let width = 0;
    // The space before a word is drawn only when the word stays on the line.
    let space: Run | null = null;
    const end = () => {
      lines.push(line);
      widest = Math.max(widest, width);
      [line, width, space] = [[], 0, null];
    };
    const add = (run: Run, itsWidth: number) => {
      const last = line[line.length - 1];
      if (last && last.fill === run.fill && last.weight === run.weight && last.style === run.style) {
        last.text += run.text;
      } else {
        line.push({ ...run });
      }
      width += itsWidth;
    };
    // Words, where a word may be made of several runs: "<b>Job</b>s".
    const pieces = [].concat(...given.map(run => run.text.split(/(\s+)/).filter(Boolean).map(text => ({ ...run, text })))) as Run[];
    for (let i = 0; i < pieces.length;) {
      if (!pieces[i].text.trim()) {
        space = line.length ? { ...pieces[i], text: ' ' } : null;
        i++;
        continue;
      }
      const word: Run[] = [];
      while (i < pieces.length && pieces[i].text.trim()) {
        word.push(pieces[i++]);
      }
      const widths = word.map(run => measure.width(run.text, size, run));
      if (widths.reduce((a, b) => a + b, 0) > Math.max(maxWidth, longestWord)) {
        // On from where the line is, between the words in it, or its letters where one of those is too long as well.
        if (space) {
          add(space, measure.width(' ', size, space));
          space = null;
        }
        for (const run of word) {
          const parts = wordsIn(run.text).map(part => measure.width(part, size, run) > maxWidth ? lettersIn(part) : [part]);
          for (const part of [].concat(...parts) as string[]) {
            const itsWidth = measure.width(part, size, run);
            if (width + itsWidth > maxWidth && line.length) {
              end();
            }
            add({ ...run, text: part }, itsWidth);
          }
        }
        continue;
      }
      const spaceWidth = space ? measure.width(' ', size, space) : 0;
      if (space && width + spaceWidth + widths.reduce((a, b) => a + b, 0) > maxWidth) {
        end();
      } else if (space) {
        add(space, spaceWidth);
      }
      space = null;
      word.forEach((run, k) => add(run, widths[k]));
    }
    end();
  }
  return { lines, width: Math.ceil(widest) };
}
