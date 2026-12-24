const box = { width: '420px', height: '240px' };

// As a query can return them, which the types don't allow.
const rows = [{ name: null, value: '20' }, { name: 'Beta', value: '36' }] as any[];
const bubbles = [{ name: 'Nord', series: [{ name: 'One', x: 1, y: 5, r: null }, { name: 'Two', x: 4, y: 9, r: 3 }, { name: 'Three', x: 7, y: 2, r: 6 }] }] as any[];

// Fields of the script's own keep what they hold, and a range without an end is none.
const own = [{ name: 'Nord', series: [{ name: 'Alpha', value: 5, x: '0012', r: 'North', min: 'low' }] }] as any[];
const ranges = [{ name: 'Nord', series: [{ name: 'a', value: 1, min: 0, max: 'n/a' }, { name: 'b', value: 2, min: 1, max: 3 }] }] as any[];

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let clicked: any;
    const onSelect = async (data: any) => { clicked = data; await forceUpdate(); };
    return () => <div>
        <p class="clicked">{JSON.stringify(clicked)}</p>
        <div class="bars" style={box}><drayman-ngx-charts type="verticalBar" animations={false} results={rows} onSelect={onSelect} /></div>
        <div class="shares" style={box}><drayman-ngx-charts type="verticalBarNormalized" animations={false} results={[{ name: 'Nord', series: rows }]} onSelect={onSelect} /></div>
        <div class="cards" style={box}><drayman-ngx-charts type="numberCard" animations={false} results={rows} /></div>
        <div class="own" style={box}><drayman-ngx-charts type="verticalBarStacked" animations={false} results={own} onSelect={onSelect} /></div>
        <div class="ranges" style={box}><drayman-ngx-charts type="line" yAxis animations={false} results={ranges} /></div>
        <div class="bubbles" style={box}><drayman-ngx-charts type="bubble" xAxis yAxis animations={false} results={bubbles} onSelect={onSelect} /></div>
    </div>;
};
