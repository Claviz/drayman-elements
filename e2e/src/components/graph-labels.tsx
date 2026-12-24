// A label is text from data: it may look like code.
export const component: DraymanComponent = async () => () => <div style={{ width: '900px', height: '400px' }}>
    <drayman-ngx-graph
        nodes={[
            { id: 'a', label: 'List<C> & <img src=x onerror="document.title=1234"><animate onbegin="document.title=1234" dur="1s"/>' },
            { id: 'b', label: '<tspan fill="red">Failed</tspan> <b>twice</b><br>R&amp;D' },
            { id: 'c', label: 'First\nsecond' },
            { id: 'd', label: 'Load the orders of every shop into the warehouse and check them' },
            { id: 'f', label: 'when a<b and c>d' },
            { id: 'g', label: 'List<B> of rows' },
            { id: 'h', label: 'x&copy=1 & <b>y</b>' },
            { id: 'e', label: 404, dimension: { width: 80, height: 50 } },
            { id: 'i', label: '<b>Bold</b> and <i>slanted</i>' },
        ]}
        links={['b', 'c', 'd', 'e'].map(target => ({ source: 'a', target, label: `to <b>${target}</b>` }))}
    />
</div>;
