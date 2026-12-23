import { states } from '../states';

// One element per state of a group, changed at each click, beside new ones that never change. The first click gives every element
// the state after its own, the second the one two after that, … so in the end each state has followed every other.
// Hide and Show do that to the changed ones, as a tab that closes and opens.
export const component: DraymanComponent<{ element: string; group: string }> = async ({ props, forceUpdate }) => {
    const all = Object.entries(states[props.element][props.group]);
    const Element = props.element as any;
    const box = { width: '420px', height: '240px' };
    let step = 0;
    let place = 0;
    let shown = true;
    return () => <div>
        <button onClick={async () => { place += ++step; await forceUpdate(); }}>Change</button>
        <button onClick={async () => { shown = !shown; await forceUpdate(); }}>{shown ? 'Hide' : 'Show'}</button>
        <span className="step">{step}</span>
        {all.map(([name, state]) => <div class="new" title={name} style={box}><Element {...state} /></div>)}
        <div class="all-changed" style={{ display: shown ? 'block' : 'none' }}>
            {all.map((_, i) => {
                const [name, state] = all[(i + place) % all.length];
                return <div class="changed" title={name} style={box}><Element {...state} /></div>;
            })}
        </div>
    </div>;
};
