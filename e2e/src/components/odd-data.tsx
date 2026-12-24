import { oddData } from '../states/odd';

// An element with its data as it should be, one for each odd thing that data can have, and those they are compared with.
// Repair gives all of them the right data. Known faults are shown one at a time (known): a chart that breaks leaves others
// half drawn.
export const component: DraymanComponent<{ element: string; kind: string; known?: string }> = async ({ props, forceUpdate }) => {
    const { options, all } = oddData[props.element][props.kind];
    const odd = Object.entries(all).filter(([name, x]) => props.known ? name === props.known : !x.known);
    const Element = props.element as any;
    const box = { width: '420px', height: '240px' };
    const without = new Map(odd.flatMap(([, x]) => [x.without, x.shapes]).filter(Boolean).map(x => [JSON.stringify(x), x]));
    let repaired = false;
    return () => <div>
        <button onClick={async () => { repaired = true; await forceUpdate(); }}>Repair</button>
        <div class="right" title="right" style={box}><Element {...options} /></div>
        {[...without].map(([name, options]) => <div class="without" title={name} style={box}><Element {...options} /></div>)}
        {odd.map(([name, x]) => <div class={repaired ? 'repaired' : 'oddity'} title={name} style={box}><Element {...(repaired ? options : x.options)} /></div>)}
    </div>;
};
