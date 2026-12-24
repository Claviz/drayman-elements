import { anyOrder } from '../states';

// Elements that get options picked at random at each click, beside new ones made with the same options at that click. The
// same seed picks the same options. With still, charts are without their animations, which take a second at each click.
export const component: DraymanComponent<{ element: string; seed: string; still?: string }> = async ({ props, forceUpdate }) => {
    const sets = anyOrder(props.element).map(x => props.still && x.results ? { ...x, animations: false } : x);
    const Element = props.element as any;
    const box = { width: '420px', height: '240px' };

    // mulberry32: Math.random takes no seed.
    let a = Number(props.seed);
    const random = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T, >(all: T[]) => all[Math.floor(random() * all.length)];
    // Data an element can't do without.
    const needed = ['type', 'results', 'value', 'nodes', 'links'];
    const times = (data: any[], by: number) => data.map((x: any) => ({ ...x, ...(x.series ? { series: times(x.series, by) } : {}), ...(typeof x.value === 'number' ? { value: x.value * by } : {}) }));

    const change = (now: any) => {
        if (random() < 0.3) return pick(sets);
        // One to three options become those of another set of the same type, or go when it has none.
        const other = pick(sets.filter(x => x.type === now.type));
        const next = { ...now };
        for (let i = 0; i <= random() * 3; i++) {
            const option = pick([...new Set([...Object.keys(now), ...Object.keys(other)])]);
            if (option in other) next[option] = other[option];
            else if (!needed.includes(option)) delete next[option];
        }
        // Numbers of another width.
        if (next.results && random() < 0.4) next.results = times(next.results, pick([0.1, 10, 1000]));
        return next;
    };

    let step = 0;
    let options = Array.from({ length: 8 }, () => pick(sets));
    const changeAll = async () => { step++; options = options.map(change); await forceUpdate(); };
    return () => {
        // Another tag makes the page put a new element in the place of the last one, also after two clicks at once.
        const New = ['div', 'section', 'article'][step % 3] as any;
        // The page scrolled by itself when a new one it kept in place was replaced, and the pointer was then on the box above.
        return <div style={{ overflowAnchor: 'none' }}>
            <button onClick={changeAll} onKeyDown={changeAll}>Change</button>
            <span className="step">{step}</span>
            <script type="application/json">{JSON.stringify(options)}</script>
            {options.map((x, i) => <New className="new" title={`${i}`} style={box}><Element {...x} /></New>)}
            {options.map((x, i) => <div className="changed" title={`${i}`} style={box}><Element {...x} /></div>)}
        </div>;
    };
};
