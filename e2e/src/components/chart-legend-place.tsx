import { bars } from '../sales';

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="narrow" style={{ width: '420px', height: '200px' }}><drayman-ngx-charts type="pie" legend results={bars} /></div>
        <div class="wide" style={{ width: '800px', height: '200px' }}><drayman-ngx-charts type="pie" legend results={bars} /></div>
        <div class="told" style={{ width: '420px', height: '200px' }}><drayman-ngx-charts type="pie" legend legendPosition="right" results={bars} /></div>
    </div>;
};
