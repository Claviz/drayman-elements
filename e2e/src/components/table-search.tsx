import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '500px' }}>
        <drayman-table style={{ height: '100%' }} pagination search columns={columns} data={rows(30)} />
    </div>;
};
