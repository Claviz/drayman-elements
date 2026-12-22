import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div class="short-box" style={{ height: '400px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(5)} />
    </div>;
};
