import { rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let version = 1;
    return () => <div>
        <drayman-button label="Update" onClick={async () => { version++; await forceUpdate(); }} />
        <div style={{ height: '700px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize
                columns={[{ field: 'name', label: 'Name' }, { field: 'action', label: 'Action' }]}
                data={Array.from({ length: 30 }, (_, i) => ({
                    // Row 11 is taller than the rest: a page of twelve rows doesn't fit, so pages have eleven.
                    name: i === 11
                        ? { type: 'text', value: 'Row 11 v' + version, style: { height: '90px' } }
                        : { type: 'text', value: 'Row ' + i },
                    action: { type: 'button', value: 'Open' },
                }))} />
        </div>
    </div>;
};
