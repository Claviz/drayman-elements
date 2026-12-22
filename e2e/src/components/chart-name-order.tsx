const box = { width: '420px', height: '240px' };

const series = (...all: any[][]) => all.map((names, i) => ({ name: 'S' + i, series: names.map(name => ({ name, value: 1 })) }));

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="later" style={box}>
            <drayman-ngx-charts type="line" xAxis results={series(['Jan', 'Feb'], ['Jan', 'Mar'])} />
        </div>
        <div class="area" style={box}>
            <drayman-ngx-charts type="areaStacked" xAxis yAxis results={series(['May', 'Jun'], ['Apr', 'May'])} />
        </div>
        <div class="years" style={box}>
            <drayman-ngx-charts type="verticalBarStacked" legend results={series([2025, 2026], [2024, 2025])} />
        </div>
        <div class="apart" style={box}>
            <drayman-ngx-charts type="verticalBarStacked" legend results={series([2025, 2026], [2023, 2024])} />
        </div>
        {/* The script's own order, newest first, stays. */}
        <div class="newest" style={box}>
            <drayman-ngx-charts type="verticalBarStacked" legend results={series([2026, 2024], [2025, 2024])} />
        </div>
        <div class="days" style={box}>
            <drayman-ngx-charts type="heatMap" yAxis locale="en-US" results={[[1, 3], [1, 2]].map((days, i) => ({ name: 'R' + i, series: days.map(day => ({ name: new Date(Date.UTC(2026, 11, day)), value: day })) }))} />
        </div>
    </div>;
};
