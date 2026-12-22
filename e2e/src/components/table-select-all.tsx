import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '600px' }}>
        <drayman-table style={{ height: '100%' }} title="Orders" select pagination columns={columns} data={rows(12)} />
    </div>;
};
