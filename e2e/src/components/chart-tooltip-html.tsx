const box = { width: '420px', height: '240px' };

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="slices" style={box}>
            <drayman-ngx-charts type="pie" animations={false} results={[{ name: '<b class="injected">Alpha</b>', value: 1 }]} />
        </div>
        <div class="heat" style={box}>
            <drayman-ngx-charts type="heatMap" animations={false} results={[{ name: '<b class="injected">Mon</b>', series: [{ name: 'AM', value: 1 }] }]} />
        </div>
    </div>;
};
