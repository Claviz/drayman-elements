// A chart of the type in the address, with a field for Beta's value and one for more names: typing changes the data while
// the pointer rests on the chart, where a click on a button would close the tooltip. Without a value, Beta goes.
export const component: DraymanComponent<{ type: string; height?: string }> = async ({ props, forceUpdate }) => {
    let beta = 20;
    let more = '';
    const single = () => [
        ...(more ? [{ name: more, value: 77 }] : []), { name: 'Alpha', value: 30 }, ...(beta ? [{ name: 'Beta', value: beta }] : []), { name: 'Gamma', value: 40 },
    ];
    const several = () => ['North', 'South'].map((name, i) => ({ name, series: single().map(x => ({ ...x, value: x.value + i })) }));
    const bubbles = () => [{ name: 'North', series: single().map(({ name, value }, i) => ({ name, x: i, y: 5, r: value })) }];
    const results = () => props.type === 'bubble' ? bubbles() : /^(pie|advancedPie|pieGrid|verticalBar|horizontalBar|treeMap|gauge|numberCard)$/.test(props.type) ? single() : several();
    return () => <div>
        <input placeholder="Beta" onInput={async ({ value }) => { beta = Number(value); await forceUpdate(); }} />
        <input placeholder="More" onInput={async ({ value }) => { more = value; await forceUpdate(); }} />
        <div class="chart" style={{ width: '500px', height: props.height ?? '300px', margin: props.height ? '0' : '80px' }}>
            <drayman-ngx-charts type={props.type as any} results={results()} xAxis yAxis />
        </div>
    </div>;
};
