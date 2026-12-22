import { bars } from '../sales';

export const component: DraymanComponent = async () => {
    const box = { width: '420px', height: '240px' };
    return () => <div>
        <div class="one" style={box}><drayman-ngx-charts type="verticalBar" xAxis yAxis results={bars} /></div>
        <div class="several" style={box}><drayman-ngx-charts type="pie" legend results={bars} /></div>
        <div class="told" style={box}><drayman-ngx-charts type="verticalBar" legend results={bars} /></div>
        <div class="scale" style={box}><drayman-ngx-charts type="heatMap" results={[{ name: 'Mon', series: [{ name: 'AM', value: 90 }, { name: 'PM', value: 100 }] }]} /></div>
        <div class="close" style={box}><drayman-ngx-charts type="heatMap" min={90} results={[{ name: 'Mon', series: [{ name: 'AM', value: 90 }, { name: 'PM', value: 100 }] }]} /></div>
        <div class="own" style={box}><drayman-ngx-charts type="verticalBar" scheme={{ domain: ['#123456'] }} results={bars} /></div>
        <div class="dark" style={{ ...box, background: '#193232', color: 'rgb(231, 227, 217)' }}>
            <drayman-ngx-charts type="pie" legend labels results={[{ name: 'Alpha', value: 1 }]} />
            <drayman-ngx-charts type="verticalBar" xAxis yAxis results={bars} />
        </div>
        <div class="darkSeveral" style={{ ...box, background: '#193232', color: 'rgb(231, 227, 217)' }}><drayman-ngx-charts type="pie" results={bars} /></div>
    </div>;
};
