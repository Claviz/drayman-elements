import { bars } from '../sales';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let second = true;
    return () => <div>
        <button onClick={async () => { second = false; await forceUpdate(); }}>Remove the second chart</button>
        <div class="first" style={{ width: '420px', height: '240px' }}><drayman-ngx-charts type="verticalBar" results={bars} xAxis yAxis /></div>
        {second ? <div class="second" style={{ width: '420px', height: '240px' }}><drayman-ngx-charts type="verticalBar" results={bars} /></div> : null}
    </div>;
};
