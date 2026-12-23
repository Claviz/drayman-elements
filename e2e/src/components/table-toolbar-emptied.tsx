import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let archived = false;
    return () => <div style={{ height: '300px' }}>
        <div>{archived ? 'Archived' : 'Open'}</div>
        <drayman-table title="Orders" columns={columns} data={rows(2)}
            toolbarItems={archived ? [] : [{ type: 'button', options: { label: 'Archive all' } }]}
            onToolbarButtonClick={async () => { archived = true; await forceUpdate(); }} />
        <drayman-table title="Bills" select columns={columns} data={rows(2)}
            toolbarButtons={archived ? [] : [{ label: 'Pay all' }]}
            toolbarItems={archived ? [{ type: 'button', options: { label: 'Pay selected', selectionButton: true } }] : []}
            onToolbarButtonClick={async () => { }} />
    </div>;
};
