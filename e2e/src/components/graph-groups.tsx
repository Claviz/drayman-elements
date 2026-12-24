// Three groups that depend on each other, in every direction and with each kind of line.
export const component: DraymanComponent<{ orientation: any; lines: any }> = async ({ props }) => () => <div style={{ width: '1100px', height: '700px' }}>
    <drayman-ngx-graph
        orientation={props.orientation}
        lines={props.lines}
        nodes={['orders', 'customers', 'shops', 'clean', 'join', 'report', 'mail', 'alone'].map(id => ({ id, label: `The ${id}` }))}
        links={[
            ['orders', 'clean', 'daily'], ['customers', 'clean'], ['shops', 'join', 'when a shop opens'], ['clean', 'join'], ['join', 'report'], ['join', 'mail', 'weekly'], ['orders', 'report'],
        ].map(([source, target, label]) => ({ source, target, label }))}
        clusters={[
            { id: 'sources', label: 'Where it comes from, every day of the week', childNodeIds: ['orders', 'customers', 'shops'] },
            { id: 'work', label: 'Work', childNodeIds: ['clean', 'join'], data: { color: '#E7E3D9' } },
            { id: 'out', label: 'Results', childNodeIds: ['report', 'mail', 'gone'] },
            { id: 'empty', label: 'Nothing in it', childNodeIds: ['gone'] },
        ]}
    />
</div>;
