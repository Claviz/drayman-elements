const chain = (length: number) => ({
    nodes: Array.from({ length }, (_, i) => ({ id: `s${i}`, label: `Step ${i + 1}`, data: { tooltip: `Step ${i + 1} is waiting` } })),
    links: Array.from({ length: length - 1 }, (_, i) => ({ id: `l${i}`, source: `s${i}`, target: `s${i + 1}` })),
});

// A graph whose page is drawn again (Again), gets another node (Add), a highlight (Highlight), a wider place (Wider) or autoZoom on and off (Fit).
export const component: DraymanComponent<{ length?: string; options?: string }> = async ({ props, forceUpdate }) => {
    let length = Number(props.length ?? 3);
    let times = 0;
    let highlight: any;
    let width = 600;
    let fit = false;
    const { nodes, links } = chain(20);
    const options = JSON.parse(props.options ?? '{}');
    const onNodeClick = async () => { times += 100; await forceUpdate(); };
    const again = async () => { times++; await forceUpdate(); };
    return () => <div>
        <button onClick={again} onKeyDown={again}>Again</button>
        <button onClick={async () => { length++; await forceUpdate(); }}>Add</button>
        <button onClick={async () => { highlight = highlight ? undefined : { nodes: [`s${length - 2}`, `s${length - 1}`] }; await forceUpdate(); }}>Highlight</button>
        <button onClick={async () => { width += 200; await forceUpdate(); }}>Wider</button>
        <button onClick={async () => { fit = !fit; await forceUpdate(); }}>Fit</button>
        <span className="times">{times}</span>
        <div className="frame" style={{ width: `${width}px`, height: '300px' }}>
            <drayman-ngx-graph
                nodes={nodes.slice(0, length).map(x => ({ ...x, data: { tooltip: `${x.data.tooltip}, ${times}`, color: times % 2 ? 'orange' : undefined } }))}
                links={links.slice(0, length - 1)}
                highlight={highlight}
                {...options}
                autoZoom={fit || options.autoZoom}
                {...(options.clicks ? { onNodeClick } : {})}
            />
        </div>
    </div>;
};
