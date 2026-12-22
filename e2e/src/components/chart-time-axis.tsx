const box = { width: '420px', height: '240px' };

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="dates" style={box}>
            <drayman-ngx-charts type="line" xAxis yAxis animations={false} results={[{ name: 'Visits', series:
            [0, 1, 2, 10].map(day => ({ name: new Date(2026, 11, 1 + day), value: day })) }]} />
        </div>
    </div>;
};
