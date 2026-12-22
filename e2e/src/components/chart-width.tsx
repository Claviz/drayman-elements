import { bars } from '../sales';

export const component: DraymanComponent = async () => () => <div>
    <div class="row" style={{ display: 'flex' }}><drayman-ngx-charts type="verticalBar" results={bars} /></div>
    <div class="centred" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}><drayman-ngx-charts type="verticalBar" results={bars} /></div>
    <div class="inline" style={{ display: 'inline-block' }}><drayman-ngx-charts type="verticalBar" results={bars} /></div>
    <div class="narrow" style={{ display: 'flex', width: '300px' }}><div style={{ flex: 1 }}><drayman-ngx-charts type="verticalBar" results={bars} /></div><div style={{ flex: 1 }}><drayman-ngx-charts type="verticalBar" results={bars} /></div></div>
</div>;
