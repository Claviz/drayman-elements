import { bars } from '../sales';

const box = { width: '420px', height: '240px' };

const stacked = ['Q1', 'Q2'].map(name => ({ name, series: Array.from({ length: 40 }, (_, i) => ({ name: 'Product ' + i, value: i + 1 })) }));

const millions = ['Q1', 'Q2'].map((name, i) => ({ name, series: bars.map(x => ({ ...x, value: 1250000 - i * 400000 })) }));
const scale = { type: 'heatMap', legend: true, xAxis: true, yAxis: true, locale: 'de-DE', valueFormat: { style: 'currency', currency: 'EUR' }, results: millions } as const;

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="slices" style={box}>
            <drayman-ngx-charts type="pie" legend legendPosition="below" results={bars} />
        </div>
        <div class="bars" style={box}>
            <drayman-ngx-charts type="verticalBar" legend legendPosition="below" xAxis yAxis results={bars} />
        </div>
        <div class="heat" style={box}>
            <drayman-ngx-charts type="heatMap" legend legendPosition="below" xAxis yAxis results={[{ name: 'Q1', series: bars }, { name: 'Q2', series: bars }]} />
        </div>
        <div class="scale" style={{ ...box, width: '640px' }}>
            <drayman-ngx-charts {...scale} />
        </div>
        <div class="scale-sized" style={{ ...box, width: '640px' }}>
            <drayman-ngx-charts {...scale} view={[640, 240]} />
        </div>
        <div class="advanced" style={box}>
            <drayman-ngx-charts type="advancedPie" results={bars} />
        </div>
        <div class="many" style={box}>
            <drayman-ngx-charts type="verticalBarStacked" legend legendPosition="below" xAxis yAxis results={stacked} />
        </div>
    </div>;
};
