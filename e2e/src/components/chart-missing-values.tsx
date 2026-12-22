import { bars } from '../sales';

const series = [
    { name: 'North', series: [{ name: 'April', value: null }, { name: 'May', value: 2 }, { name: 'June', value: 3 }] },
    { name: 'South', series: [{ name: 'April', value: 4 }, { name: 'May', value: 5 }, { name: 'June', value: 6 }] },
];

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let data = bars;
    const box = { width: '420px', height: '240px' };
    return () => <div>
        <button onClick={async () => { data = []; await forceUpdate(); }}>Empty</button>
        <div class="map" style={box}><drayman-ngx-charts type="treeMap" results={data} /></div>
        <div class="grid" style={box}><drayman-ngx-charts type="pieGrid" results={[{ name: 'Alpha', value: null }, { name: 'Beta', value: 3 }]} /></div>
        <div class="line" style={box}><drayman-ngx-charts type="line" xAxis yAxis results={series} /></div>
        <div class="area" style={box}><drayman-ngx-charts type="area" xAxis yAxis results={series} /></div>
        <div class="radar" style={box}><drayman-ngx-charts type="polarRadar" xAxis yAxis results={series} /></div>
        <div class="bars" style={box}><drayman-ngx-charts type="verticalBar" xAxis yAxis showDataLabel results={[{ name: 'April', value: null }, { name: 'May', value: 2 }]} /></div>
    </div>;
};
