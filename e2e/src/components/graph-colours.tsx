const nodes = [{ id: 'a', label: 'Default' }, { id: 'b', label: 'Light', data: { color: '#82AD94' } }, { id: 'c', label: 'Own', data: { customColor: 'navy', textColor: 'yellow' } }, { id: 'd', label: 'Clear', data: { color: 'transparent' } }];
const clusters = [{ id: 'g', label: 'In the colour of the text', childNodeIds: ['a', 'b'], data: { color: '#E7E3D9' } }];
const links = [{ source: 'a', target: 'b', label: 'then' }, { source: 'b', target: 'c' }];

// A card that turns dark while it is open, and one that does in a closed tab.
export const component: DraymanComponent = async ({ forceUpdate }) => {
    let step = 0;
    const card = (dark: boolean) => ({ width: '500px', height: '150px', ...(dark ? { background: '#193232', color: '#E7E3D9' } : { color: '#193232' }) });
    return () => <div>
        <button onClick={async () => { step++; await forceUpdate(); }}>Next</button>
        <div className="open" style={card(step > 0)}><drayman-ngx-graph nodes={nodes} links={links} clusters={clusters} /></div>
        <div style={{ display: step === 1 ? 'none' : 'block' }}>
            <div className="tab" style={card(step > 0)}><drayman-ngx-graph nodes={nodes} links={links} clusters={clusters} /></div>
        </div>
    </div>;
};
