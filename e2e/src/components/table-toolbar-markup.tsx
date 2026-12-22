import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '400px' }}>
        <drayman-table style={{ height: '100%' }} title="Orders" columns={columns} data={rows(1)}
            toolbarItems={[{ type: 'text', options: { value: '<b>Shown in bold</b><img src="x" onerror="document.body.dataset.ran = 1">' } }]} />
    </div>;
};
