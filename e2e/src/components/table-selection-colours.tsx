import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '400px' }}>
        <drayman-table style={{ height: '100%' }} title="Orders" select columns={columns} data={rows(3)} />
    </div>;
};
