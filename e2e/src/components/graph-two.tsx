// Two graphs whose links have the same ids.
export const component: DraymanComponent = async () => () => <div>
    {['short', 'a much longer name for this node'].map(label => <div className="frame" style={{ width: '600px', height: '150px' }}>
        <drayman-ngx-graph nodes={[{ id: 'a', label }, { id: 'b', label: 'End' }]} links={[{ id: 'x', source: 'a', target: 'b', label: 'then' }]} />
    </div>)}
</div>;
