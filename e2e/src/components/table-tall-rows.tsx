import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="many" style={{ height: '400px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(10)} />
        </div>
        <div class="tall" style={{ height: '400px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(5)}
                rowStyle={Array.from({ length: 5 }, () => ({ 'height.px': 70 }))} />
        </div>
    </div>;
};
