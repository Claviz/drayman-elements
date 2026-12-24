// Line charts whose axis has numbers of other widths, each with a title beside the axis.
export const component: DraymanComponent = async () => () => <div>
    {[2, 25, 80, 600, 7000, 900000].map(most => <div title={`Up to ${most}`} style={{ width: '420px', height: '240px' }}>
        <drayman-ngx-charts type="line" animations={false} xAxis yAxis showYAxisLabel yAxisLabel="Visits"
            results={[{ name: 'North', series: [{ name: 'May', value: 0 }, { name: 'June', value: most }] }]} />
    </div>)}
</div>;
