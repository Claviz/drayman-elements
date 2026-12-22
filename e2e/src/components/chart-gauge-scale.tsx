export const component: DraymanComponent = async ({ forceUpdate }) => {
    let value = 150;
    return () => <div>
        <button onClick={async () => { value = 50; await forceUpdate(); }}>Fifty</button>
        <div class="linear" style={{ width: '420px', height: '200px' }}><drayman-ngx-charts type="linearGauge" value={value} animations={false} /></div>
        <div class="round" style={{ width: '420px', height: '240px' }}><drayman-ngx-charts type="gauge" results={[{ name: 'Load', value }]} /></div>
    </div>;
};
