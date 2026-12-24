// A graph that takes the next of the given options at each press of Next. place: the style of its place.
// chain: the number of steps in a row to draw, instead of nodes and links.
const chained = (length: number) => ({
    nodes: Array.from({ length }, (_, i) => ({ id: `s${i}`, label: `Step ${i + 1}` })),
    links: Array.from({ length: length - 1 }, (_, i) => ({ id: `l${i}`, source: `s${i}`, target: `s${i + 1}` })),
});
export const component: DraymanComponent<{ steps: string }> = async ({ props, forceUpdate }) => {
    const steps = JSON.parse(props.steps);
    let at = 0;
    const next = async () => { at++; await forceUpdate(); };
    return () => {
        const { place, chain, ...options } = steps[at];
        return <div>
            <input className="field" />
            <button onClick={next} onKeyDown={next}>Next</button>
            <div className="frame" style={{ width: '600px', height: '300px', ...place }}><drayman-ngx-graph {...(chain ? chained(chain) : {})} {...options} /></div>
        </div>;
    };
};
