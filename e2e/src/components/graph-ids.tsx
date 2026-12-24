// Ids as scripts have them: numbers from a database, 0 among them, and texts with any character.
export const component: DraymanComponent = async ({ forceUpdate }) => {
    let clicked: any;
    const show = async (what: any) => { clicked = what; await forceUpdate(); };
    return () => <div>
        <div className="frame" style={{ width: '600px', height: '300px' }}>
            <drayman-ngx-graph
                nodes={[{ id: 0, label: 'Zero' }, { id: 1, label: 'The first of the orders' }, { id: 'a:b c"#1', label: 'Any text' }, { id: 'none' }, { id: '1', label: 'The second with this id' }, null, { label: 'No id' }]}
                links={[
                    { source: 0, target: 1, label: 'plain' },
                    { id: 'x 1', source: 0, target: 'a:b c"#1', label: 'spaced' },
                    { id: 7, source: 1, target: 'none' },
                    { source: 0, target: 'gone', label: 'to nothing' },
                    { source: 'a:b c"#1', target: 1, label: 'without an id' },
                ]}
                onNodeClick={show}
                onLinkClick={show}
            />
        </div>
        <pre className="clicked">{JSON.stringify(clicked)}</pre>
    </div>;
};
