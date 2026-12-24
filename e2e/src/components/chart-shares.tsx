const box = { width: '420px', height: '240px' };

const money = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } as const;
const sales = [{ name: 'Alpha', value: 12500 }, { name: 'Beta', value: 30000 }];
const regions = [{ name: 'Nord', series: sales }, { name: 'Süd', series: [{ name: 'Alpha', value: 3000 }, { name: 'Beta', value: 9000 }] }];

export const component: DraymanComponent = async () => {
    const german = { locale: 'de-DE', valueFormat: money, animations: false };
    return () => <div>
        <div class="pies" style={box}><drayman-ngx-charts type="pieGrid" label="Verkauf" locale="de-DE" valueFormat={money} results={sales} /></div>
        <div class="still" style={box}><drayman-ngx-charts type="pieGrid" animations={false} results={sales} /></div>
        <div class="map" style={box}><drayman-ngx-charts type="heatMap" legend {...german} results={regions} /></div>
        <div class="bars" style={box}><drayman-ngx-charts type="verticalBar" legend schemeType="linear" {...german} results={sales} /></div>
        <div class="upright" style={box}><drayman-ngx-charts type="verticalBarNormalized" legend schemeType="linear" {...german} results={regions} /></div>
        <div class="flat" style={box}><drayman-ngx-charts type="horizontalBarNormalized" {...german} results={regions} /></div>
        <div class="english" style={box}><drayman-ngx-charts type="verticalBarNormalized" animations={false} results={regions} /></div>
        <div class="areas" style={box}><drayman-ngx-charts type="areaNormalized" {...german} results={regions} /></div>
    </div>;
};
