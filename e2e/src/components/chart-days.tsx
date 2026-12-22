import { bars } from '../sales';

const days = [1, 2, 3].map(day => ({ name: new Date(Date.UTC(2026, 11, day)), value: day }));
const several = ['North', 'South'].map(name => ({ name, series: days }));
const box = { width: '420px', height: '240px' };

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let last = '';
    const onSelect = async (x: any) => { last = JSON.stringify(x); await forceUpdate(); };
    return () => <div>
        <div class="bars" style={box}><drayman-ngx-charts type="verticalBar" xAxis results={days} customColors={[{ name: new Date(Date.UTC(2026, 11, 2)), value: '#FF4800' }]} onSelect={onSelect} /></div>
        <div class="stacked" style={box}><drayman-ngx-charts type="verticalBarStacked" xAxis results={days.map(x => ({ name: x.name, series: bars }))} /></div>
        <div class="heat" style={box}><drayman-ngx-charts type="heatMap" yAxis results={several} /></div>
        <div class="radar" style={box}><drayman-ngx-charts type="polarRadar" xAxis results={several} /></div>
        <div class="trend" style={box}><drayman-ngx-charts type="line" xAxis results={several} onSelect={onSelect} /></div>
        <div class="shares" style={box}><drayman-ngx-charts type="areaNormalized" xAxis animations={false} results={['North', 'South'].map(name => ({ name, series: [13, 14, 15].map(hour => ({ name: new Date(Date.UTC(2026, 11, 1, hour)), value: hour })) }))} /></div>
        <div class="departments" style={box}><drayman-ngx-charts type="heatMap" xAxis yAxis results={[13, 14].map(hour => ({ name: new Date(Date.UTC(2026, 11, 1, hour)), series: [{ name: 'Customer support, Northern region', value: hour }] }))} /></div>
        <div class="night" style={box}><drayman-ngx-charts type="verticalBar" xAxis results={[0, 30, 180].map(minutes => ({ name: new Date(Date.UTC(2027, 0, 1, 3, minutes)), value: 1 }))} /></div>
        <div class="hours" style={box}><drayman-ngx-charts type="verticalBar" xAxis results={[13, 14, 15].map(hour => ({ name: new Date(Date.UTC(2026, 11, 1, hour)), value: hour }))} /></div>
        <pre class="log">{last}</pre>
    </div>;
};
