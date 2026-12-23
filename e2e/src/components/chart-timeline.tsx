// A line with a timeline under it, whose days and whose timeline change while a part of it is picked.
export const component: DraymanComponent = async ({ forceUpdate }) => {
    let days = [Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 17)];
    let timeline = true;
    const show = (from: number, to: number, withTimeline = true) => async () => {
        days = [from, to];
        timeline = withTimeline;
        await forceUpdate();
    };
    return () => <div>
        <button onClick={show(Date.UTC(2026, 10, 1), Date.UTC(2026, 11, 3))}>Until December</button>
        <button onClick={show(Date.UTC(2026, 2, 1), Date.UTC(2026, 2, 17))}>March</button>
        <button onClick={show(Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 17), false)}>No timeline</button>
        <div style={{ width: '700px', height: '300px' }}>
            <drayman-ngx-charts type="line" animations={false} xAxis timeline={timeline} results={[{
                name: 'Visits',
                series: Array.from({ length: (days[1] - days[0]) / 86_400_000 + 1 }, (_, i) => ({ name: new Date(days[0] + i * 86_400_000), value: i % 5 })),
            }]} />
        </div>
    </div>;
};
