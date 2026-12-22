import { bars } from '../sales';

const box = { width: '420px', height: '240px' };

const money = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } as const;
const sales = [{ name: 'Alpha', value: 12500 }, { name: 'Beta', value: 30000 }];

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="plain" style={box}>
            <drayman-ngx-charts type="verticalBar" xAxis yAxis results={bars} />
        </div>
        <div class="money" style={box}>
            <drayman-ngx-charts type="verticalBar" xAxis yAxis showDataLabel locale="en-US" valueFormat={money} results={sales} />
        </div>
        <div class="german" style={box}>
            <drayman-ngx-charts type="horizontalBar" xAxis yAxis locale="de-DE" valueFormat={money} results={sales} />
        </div>
        <div class="map" style={box}>
            <drayman-ngx-charts type="treeMap" locale="en-US" valueFormat={money} results={sales} />
        </div>
        <div class="gauge" style={box}>
            <drayman-ngx-charts type="gauge" max={40000} locale="en-US" valueFormat={money} results={sales} />
        </div>
        <div class="thirds" style={box}>
            <drayman-ngx-charts type="gauge" bigSegments={6} results={[{ name: 'Load', value: 20 }]} />
        </div>
        <div class="frost" style={box}>
            <drayman-ngx-charts type="gauge" min={-20} max={40} bigSegments={6} results={[{ name: 'Outside', value: 5 }]} />
        </div>
        <div class="rate" style={box}>
            <drayman-ngx-charts type="gauge" max={0.005} results={[{ name: 'Errors', value: 0.002 }]} />
        </div>
        <div class="months" style={box}>
            <drayman-ngx-charts type="line" xAxis locale="lv-LV" results={[{ name: 'Visits', series: ['2026-01-15', '2026-02-15', '2026-03-15'].map((day, i) => ({ name: new Date(day), value: i })) }]} />
        </div>
        <div class="cards" style={box}>
            <drayman-ngx-charts type="numberCard" animations={false} locale="en-US" valueFormat={money} results={sales} />
        </div>
        <div class="total" style={box}>
            <drayman-ngx-charts type="advancedPie" locale="en-US" valueFormat={money} results={sales} />
        </div>
        <div class="years" style={box}>
            <drayman-ngx-charts type="line" xAxis yAxis results={[{ name: 'S', series: [2024, 2025, 2026].map(name => ({ name, value: 1 })) }]} />
        </div>
    </div>;
};
