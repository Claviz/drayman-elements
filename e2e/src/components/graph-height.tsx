const nodes = [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }];

// Neither the graph nor its parent has a height in the first box.
export const component: DraymanComponent = async () => () => <div>
    <div className="no-height" style={{ width: '50%' }}><drayman-ngx-graph nodes={nodes} links={[]} /></div>
    <div className="low" style={{ width: '300px', height: '120px' }}><drayman-ngx-graph nodes={nodes} links={[]} /></div>
    <div className="own"><drayman-ngx-graph nodes={nodes} links={[]} style={{ height: '200px', padding: '10px' }} /></div>
</div>;
