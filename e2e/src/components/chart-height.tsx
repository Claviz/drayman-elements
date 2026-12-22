import { bars } from '../sales';

export const component: DraymanComponent = async () => {
    return () => <div style={{ width: '50vw' }}><drayman-ngx-charts type="verticalBar" results={bars} xAxis yAxis /></div>;
};
