import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const data = rows(12);
    let chosen = 'none';
    return () => <div style={{ height: '600px' }}>
        <div>Chosen: {chosen}</div>
        <drayman-table style={{ height: '100%' }} title="Orders" select pagination columns={columns} data={data}
            toolbarItems={[{ type: 'button', options: { label: 'Delete selected', selectionButton: true } }]}
            onToolbarButtonClick={async ({ selectedRows }) => {
                chosen = selectedRows.map(x => data[x.rowIndex]?.name.value ?? 'no row').sort().join(', ');
                await forceUpdate();
            }} />
    </div>;
};
