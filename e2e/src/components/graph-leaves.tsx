export const component: DraymanComponent = async ({ forceUpdate }) => {
    let shown = true;
    return () => <div>
        <button onClick={async () => { shown = false; await forceUpdate(); }}>Close</button>
        {shown ? <div style={{ height: '240px' }}><drayman-ngx-graph nodes={[{ id: 1, label: 'Orders' }]} links={[]} /></div> : <p>Closed</p>}
    </div>;
};
